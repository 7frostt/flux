//! Discord Rich Presence integration for desktop Flux.
//!
//! Stores a persistent `DiscordIpcClient` inside Tauri managed state (`DiscordRpc`),
//! validates the Discord handshake response, supports full presence customization
//! (`show_when_paused`, `hide_details`, `status_display_type`, timestamps, artwork,
//! YouTube Music button, and custom Client ID), and reports live connection status.

use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use discord_rich_presence::{DiscordIpc, DiscordIpcClient};
use hum_core::engine::Update;
use hum_core::{Engine, Track};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use tauri::{AppHandle, Emitter};

/// Built-in Flux Discord Application ID (public client ID, safe to ship for zero-setup RPC).
pub const DEFAULT_DISCORD_CLIENT_ID: &str = "1578291427882831994";

const RECONNECT_COOLDOWN: Duration = Duration::from_secs(10);

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DiscordConfig {
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default = "default_true")]
    pub show_when_paused: bool,
    #[serde(default)]
    pub hide_details: bool,
    /// "name" (0: App Name) | "state" (1: Line 2 Artist, default) | "details" (2: Line 1 Track Title)
    #[serde(default = "default_status_display")]
    pub status_display: String,
    #[serde(default)]
    pub custom_client_id: String,
    #[serde(default)]
    pub custom_app_name: String,
    #[serde(default = "default_true")]
    pub show_timestamps: bool,
    #[serde(default = "default_true")]
    pub show_artwork: bool,
    #[serde(default = "default_true")]
    pub show_button: bool,
}

fn default_true() -> bool {
    true
}

fn default_status_display() -> String {
    "state".to_string()
}

impl Default for DiscordConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            show_when_paused: true,
            hide_details: false,
            status_display: default_status_display(),
            custom_client_id: String::new(),
            custom_app_name: String::new(),
            show_timestamps: true,
            show_artwork: true,
            show_button: true,
        }
    }
}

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
    nonce_seq: u64,
}

pub struct DiscordRpc {
    config: Mutex<DiscordConfig>,
    holder: Mutex<ClientHolder>,
    status: Mutex<DiscordStatus>,
    notify: tokio::sync::Notify,
    app: AppHandle,
}

impl DiscordRpc {
    pub fn spawn(app: AppHandle, engine: Engine) -> Arc<Self> {
        let rpc = Arc::new(Self {
            config: Mutex::new(DiscordConfig::default()),
            holder: Mutex::new(ClientHolder {
                client: None,
                connected: false,
                connected_id: String::new(),
                last_attempt: None,
                nonce_seq: 1,
            }),
            status: Mutex::new(DiscordStatus::new("disconnected", "Waiting for Discord")),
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

    pub fn update_config(&self, next: DiscordConfig) {
        let prev_id = {
            let mut cur = self.config.lock().unwrap();
            let old_id = resolve_client_id(&cur);
            *cur = next;
            old_id
        };
        let new_id = {
            let cur = self.config.lock().unwrap();
            resolve_client_id(&cur)
        };
        {
            let mut h = self.holder.lock().unwrap();
            if prev_id != new_id {
                if let Some(mut c) = h.client.take() {
                    if h.connected {
                        let _ = c.clear_activity();
                    }
                    let _ = c.close();
                }
                h.connected = false;
                h.connected_id.clear();
            }
            h.last_attempt = None;
        }
        self.notify.notify_one();
    }

    pub fn set_enabled(&self, on: bool) {
        let mut cfg = self.config.lock().unwrap().clone();
        cfg.enabled = on;
        self.update_config(cfg);
    }

    pub fn set_client_id(&self, id: String) {
        let mut cfg = self.config.lock().unwrap().clone();
        cfg.custom_client_id = id.trim().to_string();
        self.update_config(cfg);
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

fn resolve_client_id(cfg: &DiscordConfig) -> String {
    let custom = cfg.custom_client_id.trim();
    if !custom.is_empty() {
        return custom.to_string();
    }
    std::env::var("FLUX_DISCORD_CLIENT_ID")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| DEFAULT_DISCORD_CLIENT_ID.to_string())
}

/// Discord rejects activity strings shorter than 2 bytes or longer than 128 bytes.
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

fn status_display_code(mode: &str) -> u8 {
    match mode {
        "name" => 0,
        "details" => 2,
        _ => 1, // "state" (Line 2 · Artist) is default
    }
}

/// Connect and validate the Discord IPC handshake reply explicitly.
fn connect_and_handshake(client: &mut DiscordIpcClient, id: &str) -> Result<(), String> {
    client
        .connect_ipc()
        .map_err(|_| "Discord not detected".to_string())?;
    client
        .send(json!({ "v": 1, "client_id": id }), 0)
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

/// Send raw `SET_ACTIVITY` JSON over Discord IPC so newer Discord fields like
/// `status_display_type` are transmitted cleanly without waiting for crate updates.
fn send_activity_json(client: &mut DiscordIpcClient, nonce: u64, activity: Option<Value>) -> Result<(), String> {
    let payload = json!({
        "cmd": "SET_ACTIVITY",
        "args": {
            "pid": std::process::id(),
            "activity": activity,
        },
        "nonce": format!("flux-{nonce}")
    });
    client.send(payload, 1).map_err(|e| format!("Send failed: {e}"))?;
    match client.recv() {
        Ok((2, reply)) => {
            let msg = reply
                .get("message")
                .and_then(|v| v.as_str())
                .unwrap_or("Discord closed IPC");
            Err(msg.to_string())
        }
        Ok((_, reply)) => {
            if reply.get("evt").and_then(|v| v.as_str()) == Some("ERROR") {
                let msg = reply
                    .get("data")
                    .and_then(|d| d.get("message"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("Discord rejected activity");
                Err(msg.to_string())
            } else {
                Ok(())
            }
        }
        Err(e) => Err(format!("Read failed: {e}")),
    }
}

fn build_activity_json(
    cfg: &DiscordConfig,
    t: &Track,
    paused: bool,
    position: f64,
    duration: f64,
) -> Value {
    let mut act = Map::new();
    // ActivityType::Listening = 2 ("Listening to ...")
    act.insert("type".into(), json!(2));

    if cfg.hide_details {
        // Private mode: minimal generic activity — no title, artist, album, art, timestamps, or buttons.
        act.insert("status_display_type".into(), json!(0));
        act.insert("details".into(), json!("Listening to music"));
        return Value::Object(act);
    }

    act.insert("status_display_type".into(), json!(status_display_code(&cfg.status_display)));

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

    act.insert("details".into(), json!(title));
    act.insert("state".into(), json!(state_text));

    if cfg.show_artwork {
        let large_text = clamp_discord_field(t.album.as_deref().unwrap_or("Flux"));
        let image_url = t
            .cover
            .as_deref()
            .or(t.thumb.as_deref())
            .filter(|u| u.starts_with("https://") && u.len() < 256);
        let mut assets = Map::new();
        assets.insert("large_text".into(), json!(large_text));
        if let Some(url) = image_url {
            assets.insert("large_image".into(), json!(url));
        }
        act.insert("assets".into(), Value::Object(assets));
    }

    // Timestamps in Unix seconds — strictly omitted when paused or disabled.
    if !paused && cfg.show_timestamps {
        let now = now_unix_secs();
        let start = now - position.max(0.0).floor() as i64;
        let effective_dur = if duration > 0.0 {
            duration
        } else {
            t.duration.unwrap_or(0) as f64
        };
        let mut ts = Map::new();
        ts.insert("start".into(), json!(start));
        if effective_dur > 0.0 {
            ts.insert("end".into(), json!(start + effective_dur.ceil() as i64));
        }
        act.insert("timestamps".into(), Value::Object(ts));
    }

    if cfg.show_button && !t.id.is_empty() {
        let url = format!("https://music.youtube.com/watch?v={}", t.id);
        if url.len() < 256 {
            act.insert(
                "buttons".into(),
                json!([{ "label": "Listen on YouTube Music", "url": url }]),
            );
        }
    }

    Value::Object(act)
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
                    h.nonce_seq += 1;
                    let _ = send_activity_json(&mut c, h.nonce_seq, None);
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
            let nonce = {
                h.nonce_seq += 1;
                h.nonce_seq
            };
            if let Some(c) = h.client.as_mut() {
                if send_activity_json(c, nonce, None).is_err() {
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
                        rpc.set_status(DiscordStatus::new("connected", "Connected"));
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
            let cfg = rpc.config.lock().unwrap().clone();
            if !cfg.enabled {
                disconnect(rpc);
                rpc.set_status(DiscordStatus::new("disabled", "Disabled"));
                return;
            }

            let id = resolve_client_id(&cfg);
            if id.is_empty() || !id.chars().all(|c| c.is_ascii_digit()) || id.len() < 16 {
                disconnect(rpc);
                rpc.set_status(DiscordStatus::new("error", "Invalid Client ID format"));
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

            if paused && !cfg.show_when_paused {
                clear_presence(rpc);
                rpc.set_status(DiscordStatus::new("connected", "Connected (hidden while paused)"));
                return;
            }

            let act = build_activity_json(&cfg, t, paused, position, duration);
            let mut h = rpc.holder.lock().unwrap();
            let nonce = {
                h.nonce_seq += 1;
                h.nonce_seq
            };
            if let Some(c) = h.client.as_mut() {
                match send_activity_json(c, nonce, Some(act)) {
                    Ok(()) => {
                        drop(h);
                        let label = if cfg.hide_details {
                            "Connected (private)"
                        } else if paused {
                            "Connected (paused)"
                        } else {
                            "Connected"
                        };
                        rpc.set_status(DiscordStatus::new("connected", label));
                    }
                    Err(err_msg) => {
                        let _ = c.close();
                        h.connected = false;
                        h.client = None;
                        h.last_attempt = None;
                        drop(h);
                        let st = if err_msg.contains("Send failed") || err_msg.contains("Read failed") {
                            "disconnected"
                        } else {
                            "error"
                        };
                        let msg = if st == "disconnected" {
                            "Discord not detected".to_string()
                        } else {
                            err_msg
                        };
                        rpc.set_status(DiscordStatus::new(st, msg));
                    }
                }
            }
        };

        push_presence(&rpc, &track, paused, position, duration);

        loop {
            tokio::select! {
                _ = rpc.notify.notified() => {
                    push_presence(&rpc, &track, paused, position, duration);
                }
                _ = retry_tick.tick() => {
                    let enabled = rpc.config.lock().unwrap().enabled;
                    let should_retry = enabled && !rpc.holder.lock().unwrap().connected;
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
