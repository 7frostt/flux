<p align="center">
  <img src="ui/public/favicon.svg" width="84" height="84" alt="Flux logo" />
</p>

<h1 align="center">Flux</h1>

<p align="center">
  <b>A sharp, editorial desktop YouTube Music player built with Tauri 2, Rust, Svelte 5, and libmpv.</b><br />
  Zero ads, fast gapless playback, kinetic 3D lyrics, real-time audio FX, and local listening insights.
</p>

---

## Features

- **Editorial Matte Bento Dashboard:** Overview home view with local listening stats, top artists breakdown, 7-day activity meters, Quick Picks / Recently Played, and a persistent Up Next & Now Playing panel.
- **7 Built-in Theme Templates:** Instant live-switching CSS token themes (`Obsidian`, `Carbon`, `Midnight`, `Matcha`, `Espresso`, `Nordic`, and `Paper` light mode), persisted locally.
- **Mograph 2.0 Kinetic Lyrics Engine:**
  - Fullscreen 3D virtual camera stage with word-tracking critically-damped springs, semantic lyric icon pop-ins, highlighter swipes, animated SVG underlines, corner brackets, and 4 selectable presets (`Kinetic`, `Glitch`, `Cinematic`, `Hyper`).
  - Classic **Karaoke** and **Minimal** modes also included, alongside a toggleable `D`-key sync debug pill.
  - Duration-strict **LRCLIB** matching, multi-version `< 1/N >` switcher, fine/coarse sync offsets, 1-click Sync-to-Line (`Alt+Click`), and a 60fps interpolated `mpv` clock with buffering lock.
- **Pro Audio FX & 10-Band Equalizer:** Real-time `mpv` lavfi 10-band EQ (`32Hz–16kHz`) with 6 presets (`Flat`, `Bass Boost`, `Vocal`, `Late Night`, `Rock`, `Electronic`), `0.5x–2.0x` playback speed, and one-click **Slowed + Reverb** (`0.85x` tape pitch + stereo room echo).
- **Always-on-Top Floating Mini-Player:** Compact frameless `360x115` draggable desktop mini-player (`Shift+M`) showing artwork, track info, live synced lyric line, transport controls, and progress bar.
- **Discord Rich Presence:** Native Rust IPC integration displaying `Listening to Flux` with track title, artist, artwork, live timestamps, and a live connection status indicator in Settings.
- **Power-User Library & Queue:** Right-click track context menu (`Play Now`, `Play Next`, `Add to Queue`, `Copy Track Info`, `Add to Playlist`), local playlist management, liked songs, history, offline song cache, and optional YouTube Music account sync.

---

## Development Setup

### Prerequisites
- **Rust** (`stable` toolchain)
- **Node.js** (v20+)
- **libmpv** (`mpv-dev` on Linux; on Windows place `libmpv-2.dll` and `mpv.lib` inside `mpv/` and `libmpv-2.dll` inside `src-tauri/`)

### Run in Development
```bash
cd ui
npm install
cd ..
```

On Windows, launch directly with:
```cmd
dev.cmd
```

Or on Linux / macOS:
```bash
./ui/node_modules/.bin/tauri dev
```

### Discord Rich Presence Setup
1. Create a free application named **Flux** in the [Discord Developer Portal](https://discord.com/developers/applications).
2. Copy its **Application ID**.
3. Open **Flux -> Settings -> Playback & Audio -> Discord Rich Presence** and paste the Application ID (or set `FLUX_DISCORD_CLIENT_ID` in your environment).

---

## Credits & License

Flux is a fork and derivative work of **[`melihgurlek/hum`](https://github.com/melihgurlek/hum)** by Melih Gürlek.

In accordance with the upstream project, Flux is licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**. See [LICENSE](LICENSE) for full details.
