//! Discord Rich Presence integration for desktop Flux.
//!
//! Stores a persistent `DiscordIpcClient` inside Tauri managed state (`DiscordRpc`),
//! validates the Discord handshake response (catching invalid Client IDs instead of silently
//! dropping them), uses `ActivityType::Listening`, and reports live connection status to Settings.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use discord_rich_presence::{activity, DiscordIpc, DiscordIpcClient};
use hum_core::engine::Update;
use hum_core::{Engine, Track};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

/// Built-in Flux Discord Application ID (public client ID, safe to ship for zero-setup RPC).
pub const DEFAULT_DISCORD_CLIENT_ID: &str = "1578291427882831994";

const RECONNECT_COOLDOWN: Duration = Duration::from_secs(10);

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct DiscordStatus {
    /// "connected" | "disconnected" | "disabled" | "needs_id" | "error"
    pub state: String,
    pub message: String,
}

impl DiscordStatus {
    fn new(state: &str, message: impl Into<String>) -> Self {
        Self {
            state: state.to_string(),
            message: message.into(),
        }
    }
}

struct ClientHolder {
    client: Option<DiscordIpcClient>,
    connected: bool,
    connected_id: String,
    last_attempt: Option<Instant>,
}

pub struct DiscordRpc {
    enabled: Arc<AtomicBool>,
    client_id: Mutex<String>,
    holder: Mutex<ClientHolder>,
    status: Mutex<DiscordStatus>,
    notify: tokio::sync::Notify,
    app: AppHandle,
}

impl DiscordRpc {
    pub fn spawn(app: AppHandle, engine: Engine) -> Arc<Self> {
        let initial_id = std::env::var("FLUX_DISCORD_CLIENT_ID")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| DEFAULT_DISCORD_CLIENT_ID.to_string());

        let initial_status = if initial_id.is_empty() {
            DiscordStatus::new("needs_id", "Client ID required (add in Settings)")
        } else {
            DiscordStatus::new("disconnected", "Waiting for Discord")
        };

        let rpc = Arc::new(Self {
            enabled: Arc::new(AtomicBool::new(true)),
            client_id: Mutex::new(initial_id),
            holder: Mutex::new(ClientHolder {
                client: None,
                connected: false,
                connected_id: String::new(),
                last_attempt: None,
            }),
            status: Mutex::new(initial_status),
            notify: tokio::sync::Notify::new(),
            app,
        });
        let worker = rpc.clone();
        std::thread::Builder::new()
            .name("discord-rpc".into())
            .spawn(move || run(engine, worker))
            .ok();
        rpc
    }

    pub fn set_enabled(&self, on: bool) {
        self.enabled.store(on, Ordering::Relaxed);
        if on {
            self.holder.lock().unwrap().last_attempt = None;
        }
        self.notify.notify_one();
    }

    pub fn set_client_id(&self, id: String) {
        let trimmed = id.trim();
        let cleaned = if trimmed.is_empty() {
            DEFAULT_DISCORD_CLIENT_ID.to_string()
        } else {
            trimmed.to_string()
        };
        {
            let mut cur = self.client_id.lock().unwrap();
            if *cur == cleaned {
                return;
            }
            *cur = cleaned;
        }
        // Reset connection so the worker reconnects immediately with the new Application ID.
        {
            let mut h = self.holder.lock().unwrap();
            if let Some(mut c) = h.client.take() {
                let _ = c.close();
            }
            h.connected = false;
            h.connected_id.clear();
            h.last_attempt = None;
        }
        self.notify.notify_one();
    }

    pub fn status(&self) -> DiscordStatus {
        self.status.lock().unwrap().clone()
    }

    fn set_status(&self, next: DiscordStatus) {
        let changed = {
            let mut cur = self.status.lock().unwrap();
            if *cur == next {
                false
            } else {
                *cur = next.clone();
                true
            }
        };
        if changed {
            let _ = self.app.emit("hum://discord-status", next);
        }
    }
}

/// Discord rejects strings shorter than 2 bytes or longer than 128 bytes.
fn clamp_discord_field(s: &str) -> String {
    let trimmed = s.trim();
    if trimmed.is_empty() {
        return "Flux".into();
    }
    let truncated: String = trimmed.chars().take(124).collect();
    if truncated.len() < 2 {
        format!("{truncated} ")
    } else {
        truncated
    }
}

fn now_unix_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

/// Connect and validate the Discord IPC handshake reply (discord-rich-presence 0.2.5's
/// `connect()` ignores Discord's ERROR/CLOSE handshake frame, so we inspect `recv()` explicitly).
fn connect_and_handshake(client: &mut DiscordIpcClient, id: &str) -> Result<(), String> {
    client
        .connect_ipc()
        .map_err(|_| "Discord not detected".to_string())?;
    client
        .send(serde_json::json!({ "v": 1, "client_id": id }), 0)
        .map_err(|e| format!("Handshake send failed: {e}"))?;
    let (opcode, reply) = client
        .recv()
        .map_err(|_| "Discord rejected handshake (check Client ID)".to_string())?;
    if opcode == 2 {
        let msg = reply
            .get("message")
            .and_then(|v| v.as_str())
            .unwrap_or("Invalid Client ID");
        let _ = client.close();
        return Err(msg.to_string());
    }
    if reply.get("evt").and_then(|v| v.as_str()) == Some("ERROR") {
        let msg = reply
            .get("data")
            .and_then(|d| d.get("message"))
            .and_then(|v| v.as_str())
            .unwrap_or("Discord IPC error");
        let _ = client.close();
        return Err(msg.to_string());
    }
    Ok(())
}

fn run(engine: Engine, rpc: Arc<DiscordRpc>) {
    let rt = match tokio::runtime::Builder::new_current_thread()
        .enable_time()
        .build()
    {
        Ok(r) => r,
        Err(_) => return,
    };

    rt.block_on(async move {
        let mut updates = engine.subscribe();
        let mut retry_tick = tokio::time::interval(Duration::from_secs(12));
        retry_tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);

        let mut track: Option<Track> = engine.current();
        let mut paused = true;
        let mut position = engine.position();
        let mut duration = track.as_ref().and_then(|t| t.duration).unwrap_or(0) as f64;

        let disconnect = |rpc: &DiscordRpc| {
            let mut h = rpc.holder.lock().unwrap();
            if let Some(mut c) = h.client.take() {
                if h.connected {
                    let _ = c.clear_activity();
                }
                let _ = c.close();
            }
            h.connected = false;
            h.connected_id.clear();
        };

        let clear_presence = |rpc: &DiscordRpc| {
            let mut h = rpc.holder.lock().unwrap();
            if !h.connected {
                return;
            }
            if let Some(c) = h.client.as_mut() {
                if c.clear_activity().is_err() {
                    let _ = c.close();
                    h.connected = false;
                    h.client = None;
                }
            }
        };

        let ensure_connected = |rpc: &DiscordRpc, id: &str| -> bool {
            let mut h = rpc.holder.lock().unwrap();
            if h.connected && h.connected_id == id {
                return true;
            }
            if h.last_attempt.is_some_and(|t| t.elapsed() < RECONNECT_COOLDOWN) {
                return false;
            }
            h.last_attempt = Some(Instant::now());

            if h.connected_id != id {
                if let Some(mut old) = h.client.take() {
                    let _ = old.close();
                }
                h.connected = false;
                h.connected_id.clear();
            }

            if h.client.is_none() {
                match DiscordIpcClient::new(id) {
                    Ok(c) => h.client = Some(c),
                    Err(e) => {
                        drop(h);
                        rpc.set_status(DiscordStatus::new("error", format!("Client error: {e}")));
                        return false;
                    }
                }
            }

            if let Some(c) = h.client.as_mut() {
                match connect_and_handshake(c, id) {
                    Ok(()) => {
                        h.connected = true;
                        h.connected_id = id.to_string();
                        drop(h);
                        rpc.set_status(DiscordStatus::new("connected", "Connected to Discord"));
                        return true;
                    }
                    Err(msg) => {
                        h.connected = false;
                        h.client = None;
                        let st = if msg == "Discord not detected" { "disconnected" } else { "error" };
                        drop(h);
                        rpc.set_status(DiscordStatus::new(st, msg));
                        return false;
                    }
                }
            }
            false
        };

        let push_presence = |rpc: &DiscordRpc,
                             track: &Option<Track>,
                             paused: bool,
                             position: f64,
                             duration: f64| {
            if !rpc.enabled.load(Ordering::Relaxed) {
                disconnect(rpc);
                rpc.set_status(DiscordStatus::new("disabled", "Disabled"));
                return;
            }

            let id = rpc.client_id.lock().unwrap().clone();
            if id.is_empty() || !id.chars().all(|c| c.is_ascii_digit()) || id.len() < 16 {
                disconnect(rpc);
                rpc.set_status(DiscordStatus::new(
                    "needs_id",
                    "Client ID required (paste Discord App ID below)",
                ));
                return;
            }

            if !ensure_connected(rpc, &id) {
                return;
            }

            let Some(t) = track.as_ref() else {
                clear_presence(rpc);
                rpc.set_status(DiscordStatus::new("connected", "Connected (idle)"));
                return;
            };

            let title = clamp_discord_field(&t.title);
            let artist_joined = if t.artists.is_empty() {
                "Unknown artist".to_string()
            } else {
                t.artists.join(", ")
            };
            let state_text = if paused {
                clamp_discord_field(&format!("Paused · {artist_joined}"))
            } else {
                clamp_discord_field(&artist_joined)
            };
            let large_text = clamp_discord_field(t.album.as_deref().unwrap_or("Flux"));

            // Discord requires external artwork URLs to be valid https:// and under 256 characters.
            let image_url = t
                .cover
                .as_deref()
                .or(t.thumb.as_deref())
                .filter(|u| u.starts_with("https://") && u.len() < 256);

            let mut assets = activity::Assets::new().large_text(&large_text);
            if let Some(url) = image_url {
                assets = assets.large_image(url);
            }

            let mut act = activity::Activity::new()
                .activity_type(activity::ActivityType::Listening)
                .details(&title)
                .state(&state_text)
                .assets(assets);

            if !paused {
                let now = now_unix_secs();
                let start = now - position.max(0.0).floor() as i64;
                let effective_dur = if duration > 0.0 {
                    duration
                } else {
                    t.duration.unwrap_or(0) as f64
                };
                let mut ts = activity::Timestamps::new().start(start);
                if effective_dur > 0.0 {
                    ts = ts.end(start + effective_dur.ceil() as i64);
                }
                act = act.timestamps(ts);
            }

            let mut h = rpc.holder.lock().unwrap();
            if let Some(c) = h.client.as_mut() {
                match c.set_activity(act) {
                    Ok(()) => {
                        drop(h);
                        rpc.set_status(DiscordStatus::new(
                            "connected",
                            if paused { "Connected (paused)" } else { "Connected" },
                        ));
                    }
                    Err(_) => {
                        // Discord may have restarted; drop handle so next tick/update reconnects cleanly.
                        let _ = c.close();
                        h.connected = false;
                        h.client = None;
                        h.last_attempt = None;
                        drop(h);
                        rpc.set_status(DiscordStatus::new("disconnected", "Discord disconnected"));
                    }
                }
            }
        };

        // Initial check on startup
        push_presence(&rpc, &track, paused, position, duration);

        loop {
            tokio::select! {
                _ = rpc.notify.notified() => {
                    push_presence(&rpc, &track, paused, position, duration);
                }
                _ = retry_tick.tick() => {
                    // If enabled with a valid ID and not yet connected (e.g., Discord opened after Flux),
                    // retry automatically on a gentle 12-second cadence.
                    let should_retry = rpc.enabled.load(Ordering::Relaxed)
                        && !rpc.holder.lock().unwrap().connected;
                    if should_retry {
                        push_presence(&rpc, &track, paused, position, duration);
                    }
                }
                ev = updates.recv() => {
                    match ev {
                        Ok(Update::NowPlaying { track: t, position: pos, .. }) => {
                            duration = t.duration.unwrap_or(0) as f64;
                            track = Some(t);
                            position = pos;
                            paused = false;
                            push_presence(&rpc, &track, paused, position, duration);
                        }
                        Ok(Update::Paused { paused: p }) => {
                            paused = p;
                            push_presence(&rpc, &track, paused, position, duration);
                        }
                        Ok(Update::Duration { secs }) => {
                            let changed = (secs - duration).abs() > 1.0;
                            duration = secs;
                            if changed && !paused {
                                push_presence(&rpc, &track, paused, position, duration);
                            }
                        }
                        Ok(Update::Position { secs }) => {
                            // Only push to Discord on real seeks/jumps (> 2.5s).
                            let jumped = (secs - position).abs() > 2.5;
                            position = secs;
                            if jumped && !paused {
                                push_presence(&rpc, &track, paused, position, duration);
                            }
                        }
                        Ok(_) => {}
                        Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => continue,
                        Err(_) => break,
                    }
                }
            }
        }

        disconnect(&rpc);
    });
}
