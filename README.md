<p align="center">
  <img src="docs/logo.svg" width="88" height="88" alt="" />
</p>

<h1 align="center">hum</h1>

<p align="center">
  <b>YouTube Music, without the ads, the account or the weight.</b><br />
  A music player for Linux, Windows and Android, made for listening, not tinkering.
</p>

<p align="center">
  <img src="docs/screenshots/desktop-np.webp" width="860" alt="hum on Linux: Now Playing, tinted from the album cover, with the songs up next" />
</p>

## Why hum

- **It starts playing when you tap.** Under a second from tap to sound on a phone, where
  other open-source YouTube Music apps took about four.
- **It's light where it runs all day.** On a laptop hum idles at 0.2 % of one CPU core and
  plays at 3 %; the others we measured used 7–27 % while playing.
- **Radio that stays on theme.** Every song keeps going with YouTube Music's radio for it, in
  YouTube's order, minus songs you skipped lately or just heard and artists you've blocked.
  Quick picks on Home come from what you play most, worked out on your device.
- **No account needed.** Search and play straight away. Sign in only if you want your YouTube
  Music likes and playlists.

## On your phone

The same app, laid out for one hand: the player sits where your thumb is, and lists scroll
sideways so the next section is always in reach.

<p align="center">
  <img src="docs/screenshots/phone-np.webp" width="260" alt="Now Playing on Android" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/phone-home.webp" width="260" alt="Home on Android: quick picks and recently played" />
</p>

## What it does

**Listening**
- Search YouTube Music and play any song, album or artist.
- Endless radio from any song, with a note on each song up next: *You like this*,
  *New to you*, *Not since May*.
- Now Playing takes its colors from the album cover, with synced lyrics from LRCLIB.
- Shuffle, repeat, a sleep timer that fades out, and even loudness between songs.
- Keep an artist out of your radio and quick picks with one click.

**Your library**
- Liked songs, playlists and your listening history, kept on your device.
- Sign in to sync likes and playlists with your YouTube Music account, both ways.
- Clear your listening history to start the recommendations fresh.

**Data and offline**
- Songs you play to the end are kept, so replays cost no data and work offline. You choose how
  much space that takes.
- Download whole playlists, and keep downloads to Wi-Fi on the phone.
- *Auto* sound quality drops to *Data saver* when the connection can't keep up, and Settings
  shows how much data hum has used this month.

**Fits your system**
- Media keys and the system's media controls: MPRIS on Linux, SMTC on Windows, the lock screen
  and notification on Android.
- Keeps playing with the app closed on Android. Light and dark themes everywhere.

## How light it is

Measured against two popular open-source YouTube Music apps, current versions, the same song
on the same Wi-Fi (November 2026, one run each).

**Phone** (Galaxy S23 FE, Android 16)

| | hum | Other app A | Other app B |
|:--|--:|--:|--:|
| Tap to sound | **0.4–0.7 s** | 4.0 s | 3.8 s |
| Memory with the app open | **165 MB** | 246 MB | 219 MB |
| Memory while playing, screen off | 213 MB | 357 MB | **212 MB** |
| CPU while playing, screen off | 46 % | **41 %** | 67 % |
| App size | 16.6 MB | **14.5 MB** | 30.5 MB |

**Laptop** (Fedora, KDE)

| | hum | Other app A | Other app B |
|:--|--:|--:|--:|
| Memory idle / playing | 372 / **408 MB** | **261** / 585 MB | 441 / 517 MB |
| CPU idle / playing | **0.2 / 3.0 %** | 0.5 / 6.9 % | 14.2 / 27.1 % |

<sub>CPU is the share of one core; on the phone it counts the system's audio services too.
The other apps' tap times were their first song after launch and may include warm-up.</sub>

Where hum loses: its interface is a web page, which costs memory on the laptop, where about
three quarters of hum's 335 MB idle is the WebView. Playback itself is native, ExoPlayer on
Android and libmpv on desktop. Method and raw numbers are in [docs/MOBILE.md](docs/MOBILE.md)
and [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

## Getting hum

Download from the [latest release](../../releases/latest):

- **Android:** `hum-*-android.apk`. Allow installs from your browser when Android asks.
- **Windows:** `hum_*_x64-setup.exe`. The installer isn't code-signed yet, so SmartScreen
  warns: choose *More info*, then *Run anyway*.
- **Fedora:** `hum-*.x86_64.rpm`, then `sudo dnf install ./hum-*.x86_64.rpm`.
- **Other Linux distributions:** build from source, below.

<details>
<summary><b>Build on Linux (Fedora)</b></summary>

```sh
sudo dnf install webkit2gtk4.1-devel libsoup3-devel gtk3-devel librsvg2-devel mpv-libs mpv-devel
cd ui && npm install && cd ..
./ui/node_modules/.bin/tauri dev      # run it
./ui/node_modules/.bin/tauri build    # or build a package
```

Other distributions need the same libraries: WebKitGTK 4.1, libsoup 3, GTK 3 and libmpv.
</details>

<details>
<summary><b>Build for Android</b></summary>

With the Android SDK and NDK installed:

```sh
cd ui && npm install && cd ..
./ui/node_modules/.bin/tauri android build --apk --target aarch64
```

The environment it needs (NDK paths for bindgen, the JDK version) is in
[docs/MOBILE.md](docs/MOBILE.md).
</details>

<details>
<summary><b>Tests</b></summary>

```sh
cargo test -p hum-core                                      # engine, library, radio
cargo run -p hum-core --example play -- "duman bu akşam"    # play a song with no UI
```
</details>

## How it's built

Rust and [Tauri 2](https://tauri.app), with one Svelte 5 interface for desktop and phone. The
engine (queue, radio, prefetch, Auto quality, library) is Rust and runs unchanged on both; only
the audio backend differs: libmpv on desktop, Media3 ExoPlayer on Android. YouTube Music access
goes through Sonora's [ytmusic-rs](https://github.com/sonorahq/ytmusic-rs), lyrics come from
[LRCLIB](https://lrclib.net), and your library lives in SQLite.

```
crates/core   engine: source, player, queue, radio, library, lyrics (no UI code)
src-tauri     app shell: commands, media controls, cover-art cache, Android bridge
ui            Svelte interface, desktop and phone layouts
docs          design spec, roadmap, measurements
```

More in [DESIGN.md](docs/DESIGN.md) (the design) and [ROADMAP.md](docs/ROADMAP.md) (done and
next).

## License

GPL-3.0-or-later, as ytmusic-rs is GPL-3. See [LICENSE](LICENSE).

hum is an independent project, not affiliated with or endorsed by YouTube or Google.
