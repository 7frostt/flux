import { LogicalSize, PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { api, onDiscordStatus, onSync, onUpdate, type AlbumPage, type ArtistPage, type DiscordConfig, type DiscordStatus, type DiscordStatusDisplay, type HomeShelf, type Lyrics, type QuickPicks, type SearchResults, type Palette, type PlaylistSummary, type DownloadStatus, type Quality, type Repeat, type Track } from './api'
import { buildMpvAudioFilter, EQ_PRESETS, sanitizeAudioFx, type AudioFxConfig, type EqPresetId } from './audioFx'
import { applyThemeTokens, isThemeId, THEME_MAP, type ThemeId } from './themes'

export type View = 'home' | 'search' | 'library' | 'settings' | 'playlist' | 'artist' | 'album'
export type ThemePref = 'system' | 'dark' | 'light'
export type LyricsStyle = 'karaoke' | 'mograph' | 'minimal'
export type MographPreset = 'kinetic' | 'glitch' | 'cinematic' | 'hyper' | 'editorial'
export type Timeframe = '7d' | '30d' | 'all'

export interface PlayLogEntry {
  id: string
  title: string
  artist: string
  artistId: string | null
  duration: number
  /** Unix timestamp in seconds */
  playedAt: number
}

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}
function save(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v))
  } catch {
    /* storage unavailable: fine */
  }
}

class Player {
  current = $state<Track | null>(null)
  queue = $state<Track[]>([])
  index = $state(0)
  position = $state(0)
  duration = $state(0)
  paused = $state(true)
  /** 0-100, the player bar's slider. */
  volume = $state(100)
  lastTiming = $state<{ ms: number; cached: boolean } | null>(null)
  palette = $state<Palette | null>(null)
  liked = $state(false)
  loading = $state(false)
  /** True while mpv is stalled/buffering (`paused-for-cache` or `core-idle`). */
  buffering = $state(false)
  /** Auto quality stepped down to data saver because the connection stalled. */
  autoLow = $state(false)

  upNext = $derived(this.queue.slice(this.index + 1))
}

function initialThemeId(): ThemeId {
  const stored = load<unknown>('flux.themeTemplate', null)
  if (isThemeId(stored)) return stored
  const legacy = load<ThemePref | null>('hum.theme', null)
  if (legacy === 'light') return 'paper'
  return 'obsidian'
}

function initialLyricsStyle(): LyricsStyle {
  const s = load<unknown>('flux.lyricsStyle', 'karaoke')
  return s === 'karaoke' || s === 'mograph' || s === 'minimal' ? s : 'karaoke'
}

function initialMographPreset(): MographPreset {
  const p = load<unknown>('flux.mographPreset', 'kinetic')
  return p === 'kinetic' || p === 'glitch' || p === 'cinematic' || p === 'hyper' || p === 'editorial' ? p : 'kinetic'
}

function initialTimeframe(): Timeframe {
  const t = load<unknown>('flux.timeframe', '7d')
  return t === '7d' || t === '30d' || t === 'all' ? t : '7d'
}

class Ui {
  view = $state<View>(load<View>('hum.view', 'home'))
  nowPlayingOpen = $state(false)
  /** Phone Now Playing: the Up next and lyrics sheet is pulled up over the player. */
  npSheet = $state(false)
  npTab = $state<'next' | 'lyrics'>(load<'next' | 'lyrics'>('hum.npTab', 'lyrics'))
  lyricsStyle = $state<LyricsStyle>(initialLyricsStyle())
  mographPreset = $state<MographPreset>(initialMographPreset())
  lyricsFullscreen = $state(false)
  miniPlayer = $state(false)
  audioFxOpen = $state(false)
  timeframe = $state<Timeframe>(initialTimeframe())
  query = $state('')
  themeId = $state<ThemeId>(initialThemeId())
  theme = $state<ThemePref>(load<ThemePref>('hum.theme', 'dark'))
  // 'normal' was the same stream as 'high' and is gone from Settings.
  quality = $state<Quality>(load<Quality>('hum.quality', 'auto') === 'normal' ? 'high' : load<Quality>('hum.quality', 'auto'))
  autoplay = $state(load('hum.autoplay', true))
  repeat = $state<Repeat>(load<Repeat>('hum.repeat', 'off'))
  shuffle = $state(load('hum.shuffle', false))
  /** How much the automatic song cache may keep, in bytes; 0 is off. */
  songCacheLimit = $state(load('hum.songCacheLimit', 2 ** 30))
  /** Downloads may use mobile data; otherwise they wait for Wi-Fi. */
  meteredDownloads = $state(load('hum.meteredDownloads', false))
  normalize = $state(load('hum.normalize', true))
  accountRadio = $state(load('hum.accountRadio', false))
  discordRpc = $state(load('flux.discordRpc', true))
  discordStatus = $state<DiscordStatus>({ state: 'disconnected', message: 'Checking Discord...' })
  toast = $state<string | null>(null)
  /** A report the toast offers to copy (a song that wouldn't play). */
  toastDetails = $state<string | null>(null)
  playlistId = $state<number | null>(load<number | null>('hum.playlistId', null))
  artistId = $state<string | null>(load<string | null>('hum.artistId', null))
  albumId = $state<string | null>(load<string | null>('hum.albumId', null))
  /** Pages visited before this one, for Back (button, Alt+Left, mouse back). */
  history = $state<Place[]>([])
  playlists = $state<PlaylistSummary[]>([])
  libraryTab = $state<'liked' | 'history' | 'playlists'>('playlists')
  /** The "Add to playlist" menu: which songs, and where to show it. */
  addMenu = $state<{ tracks: Track[]; x: number; y: number } | null>(null)
  /** Set right after creating a playlist from the sidebar, so its page focuses the name. */
  renameNext = $state(false)
  /** Recently played, newest first, from the library (plus the current song, optimistically). */
  recent = $state<Track[]>([])
  /** Bumped when the account sync changed likes or playlists, so open views reload. */
  synced = $state(0)
}

export const DEFAULT_DISCORD_CONFIG: DiscordConfig = {
  enabled: true,
  showWhenPaused: true,
  hideDetails: false,
  statusDisplay: 'state',
  customClientId: '',
  customAppName: '',
  showTimestamps: true,
  showArtwork: true,
  showButton: true,
}

function sanitizeDiscordStatusDisplay(v: unknown): DiscordStatusDisplay {
  return v === 'name' || v === 'details' || v === 'state' ? v : 'state'
}

function initialDiscordConfig(): DiscordConfig {
  const raw = load<Partial<DiscordConfig> | null>('flux.discordConfig', null)
  if (raw && typeof raw === 'object') {
    return {
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_DISCORD_CONFIG.enabled,
      showWhenPaused: typeof raw.showWhenPaused === 'boolean' ? raw.showWhenPaused : DEFAULT_DISCORD_CONFIG.showWhenPaused,
      hideDetails: typeof raw.hideDetails === 'boolean' ? raw.hideDetails : DEFAULT_DISCORD_CONFIG.hideDetails,
      statusDisplay: sanitizeDiscordStatusDisplay(raw.statusDisplay),
      customClientId: typeof raw.customClientId === 'string' ? raw.customClientId : '',
      customAppName: typeof raw.customAppName === 'string' ? raw.customAppName : '',
      showTimestamps: typeof raw.showTimestamps === 'boolean' ? raw.showTimestamps : DEFAULT_DISCORD_CONFIG.showTimestamps,
      showArtwork: typeof raw.showArtwork === 'boolean' ? raw.showArtwork : DEFAULT_DISCORD_CONFIG.showArtwork,
      showButton: typeof raw.showButton === 'boolean' ? raw.showButton : DEFAULT_DISCORD_CONFIG.showButton,
    }
  }
  const legacyEnabled = load<boolean>('flux.discordRpc', true)
  return { ...DEFAULT_DISCORD_CONFIG, enabled: legacyEnabled }
}

export const discordConfig = $state<DiscordConfig>(initialDiscordConfig())

export const player = new Player()
export const ui = new Ui()

/** Reactive page visibility flag so 60fps animations and RAF loops pause completely while minimized/hidden. */
export const visibility = $state({
  hidden: typeof document !== 'undefined' ? document.hidden : false,
})

// ---- single source-of-truth playback clock & lyric sync state -------------

let anchorMpvTime = 0
let anchorPerfTime = 0
let lastMpvTime = 0
let playbackSpeed = 1
let clockAnchored = false
/** True after track switch until mpv reports its first real audio timestamp. */
let clockWaitingForAudio = false

/** Bumped ONLY on discrete clock events (seek, pause/resume, buffering, track change)
 *  so 60fps RAF consumers never tear down and restart on steady mpv ticks. */
export const clockState = $state({ seq: 0 })

export function snapPlaybackClock(secs: number, now = performance.now(), bumpSeq = true) {
  const clamped = Math.max(0, secs)
  anchorMpvTime = clamped
  anchorPerfTime = now
  lastMpvTime = clamped
  clockAnchored = true
  if (bumpSeq) clockState.seq++
}

export function getMpvRawTime(): number {
  return lastMpvTime
}

export function getLivePlaybackTime(now = performance.now()): number {
  if (!clockAnchored) return player.position
  if (player.paused || player.loading || player.buffering || clockWaitingForAudio) return anchorMpvTime
  const elapsed = Math.max(0, (now - anchorPerfTime) / 1000)
  const live = anchorMpvTime + elapsed * playbackSpeed
  return player.duration > 0 ? Math.min(live, player.duration + 0.5) : live
}

function syncMpvPosition(secs: number, now = performance.now()) {
  const clean = Math.max(0, secs)
  lastMpvTime = clean
  const wasLocked = clockWaitingForAudio || player.loading || player.buffering
  clockWaitingForAudio = false
  if (!clockAnchored || player.paused || wasLocked) {
    snapPlaybackClock(clean, now, false)
    return
  }
  const predicted = anchorMpvTime + Math.max(0, (now - anchorPerfTime) / 1000) * playbackSpeed
  const drift = clean - predicted
  if (Math.abs(drift) > 0.1) {
    // Immediately resync on seek, stall recovery, or >100ms drift
    anchorMpvTime = clean
    anchorPerfTime = now
  } else {
    // Tightly track mpv's 75ms live speaker clock without jitter
    anchorMpvTime = Math.max(0, predicted + drift * 0.45)
    anchorPerfTime = now
  }
}

export function seekPlayback(secs: number) {
  const clamped = Math.max(0, player.duration > 0 ? Math.min(secs, player.duration) : secs)
  const now = performance.now()
  player.position = clamped
  clockWaitingForAudio = false
  snapPlaybackClock(clamped, now, true)
  return api.seek(clamped)
}

export const lyricDebug = $state<{
  activeLineAt: number | null
  matchedTitle: string
  matchedDuration: number | null
  source: string
}>({
  activeLineAt: null,
  matchedTitle: '',
  matchedDuration: null,
  source: '',
})

// ---- Pro Audio FX & 10-Band Equalizer (mpv filters + playback speed) ------
export const audioFx = $state<AudioFxConfig>(sanitizeAudioFx(load<unknown>('flux.audioFx', null)))
playbackSpeed = audioFx.speed

let audioFxTimer: ReturnType<typeof setTimeout> | undefined
export function applyAudioFx(immediate = false) {
  // Keep interpolated lyric clock locked to active playback speed!
  const now = performance.now()
  if (clockAnchored) {
    anchorMpvTime = getLivePlaybackTime(now)
    anchorPerfTime = now
  }
  playbackSpeed = audioFx.speed
  save('flux.audioFx', audioFx)

  const send = () => {
    const af = buildMpvAudioFilter(audioFx)
    const pitchCorrection = !audioFx.slowedReverb
    api.setAudioFx(audioFx.speed, pitchCorrection, af).catch(() => {})
  }
  clearTimeout(audioFxTimer)
  if (immediate) send()
  else audioFxTimer = setTimeout(send, 45)
}

export function setEqBand(index: number, db: number) {
  if (index < 0 || index >= 10) return
  audioFx.gains[index] = Math.max(-12, Math.min(12, Math.round(db * 2) / 2))
  audioFx.preset = 'custom'
  applyAudioFx(false)
}

export function setEqPreset(id: Exclude<EqPresetId, 'custom'>) {
  const found = EQ_PRESETS.find((p) => p.id === id)
  if (!found) return
  audioFx.gains = [...found.gains]
  audioFx.preset = id
  applyAudioFx(true)
}

export function setPlaybackSpeed(speed: number) {
  const clamped = Math.max(0.5, Math.min(2.0, Math.round(speed * 20) / 20))
  audioFx.speed = clamped
  if (!audioFx.slowedReverb) audioFx.savedSpeed = clamped
  else audioFx.slowedReverb = false
  applyAudioFx(false)
}

export function toggleSlowedReverb() {
  if (!audioFx.slowedReverb) {
    audioFx.savedSpeed = audioFx.speed
    audioFx.slowedReverb = true
    audioFx.speed = 0.85
  } else {
    audioFx.slowedReverb = false
    audioFx.speed = audioFx.savedSpeed || 1.0
  }
  applyAudioFx(true)
}

export function resetAudioFx() {
  audioFx.gains = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  audioFx.preset = 'flat'
  audioFx.slowedReverb = false
  audioFx.speed = 1.0
  audioFx.savedSpeed = 1.0
  applyAudioFx(true)
}

export const lyricOffsets = $state<Record<string, number>>(load<Record<string, number>>('flux.lyricOffsets', {}))

export function getLyricOffset(trackId?: string | null): number {
  if (!trackId) return 0
  const v = lyricOffsets[trackId]
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

export function setLyricOffset(secs: number, trackId = player.current?.id): number {
  if (!trackId) return 0
  const next = Math.round(Math.max(-15, Math.min(15, secs)) * 10) / 10
  if (Math.abs(next) < 0.05) {
    delete lyricOffsets[trackId]
    save('flux.lyricOffsets', lyricOffsets)
    return 0
  }
  lyricOffsets[trackId] = next
  save('flux.lyricOffsets', lyricOffsets)
  return next
}

export function adjustLyricOffset(delta: number, trackId = player.current?.id) {
  if (!trackId) return
  setLyricOffset(getLyricOffset(trackId) + delta, trackId)
}

export function resetLyricOffset(trackId = player.current?.id) {
  if (!trackId) return
  delete lyricOffsets[trackId]
  save('flux.lyricOffsets', lyricOffsets)
}

export function syncLyricsToLine(lineAt: number, trackId = player.current?.id) {
  if (!trackId) return
  const audioNow = getLivePlaybackTime()
  const applied = setLyricOffset(lineAt - audioNow, trackId)
  showToast(`Synced lyrics (${formatLyricOffset(applied)})`)
}

export function formatLyricOffset(offset: number): string {
  if (Math.abs(offset) < 0.05) return '0.0s'
  return `${offset > 0 ? '+' : ''}${offset.toFixed(1)}s`
}

// Per-track chosen LRCLIB synced candidate index (< 1/3 > switcher)
const savedLyricVariants = $state<Record<string, number>>(load<Record<string, number>>('flux.lyricVariants', {}))

export const lyricVersions = $state<{ trackId: string | null; count: number; index: number; label: string }>({
  trackId: null,
  count: 0,
  index: 0,
  label: '',
})

export function getSavedLyricVariant(trackId?: string | null): number {
  if (!trackId) return 0
  const v = savedLyricVariants[trackId]
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0
}

export function setLyricVersionState(trackId: string | null, count: number, index: number, label: string) {
  lyricVersions.trackId = trackId
  lyricVersions.count = count
  lyricVersions.index = index
  lyricVersions.label = label
}

export function stepLyricVersion(delta: number) {
  const { trackId, count, index } = lyricVersions
  if (!trackId || count <= 1) return
  const next = (index + delta + count) % count
  savedLyricVariants[trackId] = next
  lyricVersions.index = next
  save('flux.lyricVariants', savedLyricVariants)
}

/** Local listening log persisted in localStorage: logs plays that pass 30 seconds. */
export const listeningLog = $state<{ entries: PlayLogEntry[] }>({
  entries: load<unknown[]>('flux.listeningLog', []).filter(
    (e): e is PlayLogEntry => typeof e === 'object' && e !== null && typeof (e as PlayLogEntry).id === 'string',
  ),
})

let loggedPlayKey = ''
function recordPlayIfEligible(track: Track | null, positionSecs: number) {
  if (!track || positionSecs < 30) return
  const key = `${track.id}:${player.index}`
  if (loggedPlayKey === key) return
  loggedPlayKey = key
  const entry: PlayLogEntry = {
    id: track.id,
    title: track.title,
    artist: track.artists[0] ?? 'Unknown artist',
    artistId: track.artist_id ?? null,
    duration: track.duration && track.duration > 0 ? track.duration : Math.round(positionSecs),
    playedAt: Math.floor(Date.now() / 1000),
  }
  listeningLog.entries = [entry, ...listeningLog.entries].slice(0, 1000)
  save('flux.listeningLog', listeningLog.entries)
}

export function clearListeningLog() {
  listeningLog.entries = []
  loggedPlayKey = ''
  save('flux.listeningLog', [])
}

export function setTimeframe(tf: Timeframe) {
  ui.timeframe = tf
  save('flux.timeframe', tf)
}

export function setNpTab(tab: 'next' | 'lyrics') {
  ui.npTab = tab
  save('hum.npTab', tab)
}

export function setLyricsStyle(style: LyricsStyle) {
  ui.lyricsStyle = style
  save('flux.lyricsStyle', style)
}

export function setMographPreset(preset: MographPreset) {
  ui.mographPreset = preset
  save('flux.mographPreset', preset)
}

export async function setLyricsFullscreen(open: boolean) {
  if (open && ui.miniPlayer) await setMiniPlayer(false)
  ui.lyricsFullscreen = open
  try {
    await getCurrentWindow().setFullscreen(open)
  } catch {
    try {
      if (open && !document.fullscreenElement) await document.documentElement.requestFullscreen()
      else if (!open && document.fullscreenElement) await document.exitFullscreen()
    } catch {
      /* pure viewport overlay still works cleanly */
    }
  }
}

let savedWindowBounds: {
  size: PhysicalSize
  position: PhysicalPosition
  maximized: boolean
} | null = null

export async function setMiniPlayer(open: boolean) {
  if (open === ui.miniPlayer) return
  if (open) {
    if (ui.lyricsFullscreen) await setLyricsFullscreen(false)
    ui.audioFxOpen = false
    ui.addMenu = null
    try {
      const win = getCurrentWindow()
      const maximized = await win.isMaximized()
      const size = await win.innerSize()
      const position = await win.outerPosition()
      savedWindowBounds = { size, position, maximized }
      if (maximized) await win.unmaximize()
      await win.setMinSize(new LogicalSize(300, 100))
      await win.setDecorations(false)
      await win.setAlwaysOnTop(true)
      await win.setSize(new LogicalSize(360, 115))
    } catch {
      /* still render compact overlay cleanly in non-Tauri preview */
    }
    ui.miniPlayer = true
    api.setMiniPlayerMode(true).catch(() => {})
  } else {
    ui.miniPlayer = false
    api.setMiniPlayerMode(false).catch(() => {})
    try {
      const win = getCurrentWindow()
      await win.setAlwaysOnTop(false)
      await win.setDecorations(true)
      await win.setMinSize(new LogicalSize(720, 520))
      if (savedWindowBounds) {
        if (savedWindowBounds.maximized) {
          await win.maximize()
        } else {
          await win.setSize(savedWindowBounds.size)
          await win.setPosition(savedWindowBounds.position)
        }
      } else {
        await win.setSize(new LogicalSize(1280, 800))
      }
    } catch {
      /* non-Tauri fallback */
    }
  }
}

export function toggleMiniPlayer() {
  void setMiniPlayer(!ui.miniPlayer)
}

export function openLyrics() {
  setNpTab('lyrics')
  openNowPlaying()
}

let toastTimer: ReturnType<typeof setTimeout> | undefined
export function showToast(msg: string, details: string | null = null) {
  ui.toast = msg
  ui.toastDetails = details
  clearTimeout(toastTimer)
  // Long enough to reach the Copy button.
  toastTimer = setTimeout(() => ((ui.toast = null), (ui.toastDetails = null)), details ? 10000 : 4000)
}

/** Copy the toast's report. The async clipboard API, then the old copy command as a fallback. */
export async function copyToastDetails() {
  const text = ui.toastDetails
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    document.body.append(area)
    area.select()
    document.execCommand('copy')
    area.remove()
  }
  showToast('Copied. Paste it into a bug report.')
}

// Library's part (collections, Liked songs, History) is a place too, so Back steps through it.
interface Place { view: View; playlistId: number | null; artistId: string | null; albumId: string | null; libraryTab: LibraryTab }
type LibraryTab = 'liked' | 'history' | 'playlists'
const here = (): Place => ({ view: ui.view, playlistId: ui.playlistId, artistId: ui.artistId, albumId: ui.albumId, libraryTab: ui.libraryTab })

function show(p: Place) {
  ui.view = p.view
  ui.libraryTab = p.libraryTab
  ui.playlistId = p.playlistId
  ui.artistId = p.artistId
  ui.albumId = p.albumId
  ui.nowPlayingOpen = false
  ui.npSheet = false
  save('hum.view', p.view)
  save('hum.playlistId', p.playlistId)
  save('hum.artistId', p.artistId)
  save('hum.albumId', p.albumId)
}

function navigate(change: Partial<Place>) {
  const from = here()
  const to = { ...from, ...change }
  const same = to.view === from.view && to.playlistId === from.playlistId && to.artistId === from.artistId && to.albumId === from.albumId && (to.view !== 'library' || to.libraryTab === from.libraryTab)
  if (!same) {
    ui.history = [...ui.history.slice(-49), from]
    // Leaving Now Playing for a page (an artist, an album): that page reuses Now Playing's
    // back step, and the sheet's is unwound, so Back then returns to the page before.
    const open = (ui.nowPlayingOpen ? 1 : 0) + (ui.npSheet ? 1 : 0)
    if (open) unwind(open - 1)
    else markBackStep()
  }
  show(to)
}

// Android's back gesture goes back in the WebView's own history, and with none left it closes
// the app. So each step hum can go back (a page, an open Now Playing) leaves a history entry,
// and going back through one closes Now Playing or returns to the previous page.
const android = typeof navigator !== 'undefined' && /Android/.test(navigator.userAgent)
export function markBackStep() {
  if (android) history.pushState(null, '')
}
// Closing from the screen (the chevron, a drag) goes back through those entries itself, so
// the gesture doesn't later spend a back on a step that's already closed.
let skipPops = 0
if (android) {
  // hum reopens on the tab it was left on, with no history: Back from there goes Home first,
  // and only Back on Home leaves (Android then keeps hum in the background, still playing).
  if (ui.view !== 'home') {
    ui.history = [{ view: 'home', playlistId: null, artistId: null, albumId: null, libraryTab: 'playlists' }]
    markBackStep()
  }
  addEventListener('popstate', () => {
    if (skipPops > 0) skipPops--
    else if (ui.npSheet) ui.npSheet = false
    else if (ui.nowPlayingOpen) ui.nowPlayingOpen = false
    else back()
  })
}
function unwind(steps: number) {
  if (!android || !steps) return
  skipPops += steps
  history.go(-steps)
}

/** True under 640px, where the phone layout (tab bar, mini player, carousels) takes over. */
const phoneQuery = typeof matchMedia !== 'undefined' ? matchMedia('(max-width: 640px)') : null
export const layout = $state({ phone: phoneQuery?.matches ?? false })
phoneQuery?.addEventListener('change', (e) => (layout.phone = e.matches))

/** Open Now Playing (a back step on Android). */
export function openNowPlaying() {
  if (ui.nowPlayingOpen) return
  ui.nowPlayingOpen = true
  markBackStep()
}

/** Close Now Playing from the screen, its Up next sheet with it. */
export function closeNowPlaying() {
  if (!ui.nowPlayingOpen) return
  unwind(1 + (ui.npSheet ? 1 : 0))
  ui.npSheet = false
  ui.nowPlayingOpen = false
}

/** Pull the Up next and lyrics sheet up over phone Now Playing, or put it away. */
export function setNpSheet(open: boolean) {
  if (open === ui.npSheet) return
  ui.npSheet = open
  if (open) markBackStep()
  else unwind(1)
}

/** Bumped when Search is asked for while it's already open: back to the top, field focused. */
export const searchFocus = $state({ n: 0 })
/** Bumped when the user presses Enter in the top search bar to run immediately. */
export const searchSubmit = $state({ n: 0 })

export function go(view: View) {
  if (view === 'search' && ui.view === 'search' && !ui.nowPlayingOpen) searchFocus.n++
  navigate({ view })
}

export function back() {
  const prev = ui.history.at(-1)
  if (!prev) return
  ui.history = ui.history.slice(0, -1)
  show(prev)
}

/** Read from an LRU Map, promoting `key` to most-recently-used. */
export function lruGet<K, V>(map: Map<K, V>, key: K): V | undefined {
  if (!map.has(key)) return undefined
  const v = map.get(key) as V
  map.delete(key)
  map.set(key, v)
  return v
}

/** Set `key`, dropping the oldest entries past `cap` (Maps keep insertion order). */
export function capSet<K, V>(map: Map<K, V>, key: K, value: V, cap: number) {
  map.delete(key)
  map.set(key, value)
  while (map.size > cap) map.delete(map.keys().next().value as K)
}

// Bounded LRU session caches (max 50 entries) so Back/revisits are instant without unbounded RAM growth.
export const searchCache = new Map<string, SearchResults>()
export const quickPicksCache = new Map<string, QuickPicks>()
export const lyricsCache = new Map<string, Lyrics | null>()
const paletteCache = new Map<string, Palette>()
const lyricsInflight = new Map<string, Promise<Lyrics | null>>()

export async function loadLyrics(track: Track, duration?: number): Promise<Lyrics | null> {
  const hit = lruGet(lyricsCache, track.id)
  if (hit !== undefined) return hit
  let pending = lyricsInflight.get(track.id)
  if (!pending) {
    pending = api
      .lyrics(track, duration)
      .then((res) => {
        capSet(lyricsCache, track.id, res, 50)
        return res
      })
      .finally(() => {
        lyricsInflight.delete(track.id)
      })
    lyricsInflight.set(track.id, pending)
  }
  return pending
}

function loadCoverPalette(url: string, trackId: string) {
  const cachedPalette = lruGet(paletteCache, url)
  if (cachedPalette) {
    if (player.current?.id === trackId) {
      player.palette = cachedPalette
      applyPalette()
    }
    return
  }
  api
    .coverPalette(url)
    .then((p) => {
      capSet(paletteCache, url, p, 50)
      if (player.current?.id === trackId) {
        player.palette = p
        applyPalette()
      }
    })
    .catch(() => {})
}

/** The last Quick picks, kept across launches so Home opens with them at once. */
export const savedPicks = {
  get: () => load<QuickPicks | null>('hum.quickPicks', null),
  set: (q: QuickPicks) => save('hum.quickPicks', q),
  clear: () => save('hum.quickPicks', null),
}
/** YouTube Music's home page, once per session. */
export const homeFeed = $state<{ shelves: HomeShelf[] | null; at: number }>({ shelves: null, at: 0 })
const artistCache = new Map<string, Promise<ArtistPage>>()
const albumCache = new Map<string, Promise<AlbumPage>>()
function cached<T>(cache: Map<string, Promise<T>>, id: string, fetch: (id: string) => Promise<T>): Promise<T> {
  let p = lruGet(cache, id)
  if (!p) {
    p = fetch(id)
    p.catch(() => cache.delete(id))
    capSet(cache, id, p, 50)
  }
  return p
}
export const loadArtist = (id: string) => cached(artistCache, id, api.artist)
export const loadAlbum = (id: string) => cached(albumCache, id, api.album)

export function openArtist(id: string | null | undefined) {
  if (id) navigate({ view: 'artist', artistId: id })
}

/** An artist we only have the name of (a featured artist on an older saved song): find the
 *  page by searching for the name. */
export async function openArtistNamed(name: string) {
  try {
    const r = await api.search(name)
    const same = (n: string) => n.localeCompare(name, undefined, { sensitivity: 'base' }) === 0
    if (r.top?.kind === 'artist' && same(r.top.name)) return openArtist(r.top.id)
    for (const s of r.songs) {
      const i = s.artists.findIndex(same)
      const id = i >= 0 ? (s.artist_ids?.[i] ?? (i === 0 ? s.artist_id : null)) : null
      if (id) return openArtist(id)
    }
    showToast(`Couldn't find ${name}'s page`)
  } catch (e) {
    showToast(String(e))
  }
}
export function openAlbum(id: string | null | undefined) {
  if (id) navigate({ view: 'album', albumId: id })
}

export async function playAlbum(id: string, shuffle = false) {
  try {
    const a = await loadAlbum(id)
    if (a.tracks.length) playList(shuffle ? shuffled(a.tracks) : a.tracks, 0)
  } catch (e) {
    showToast(String(e))
  }
}

/** Keep `track`'s artist out of radio and quick picks; skips the song playing if it's theirs. */
export async function blockArtist(track: Track) {
  const name = track.artists[0] ?? track.title
  ui.addMenu = null
  try {
    await api.blockArtist(track)
    quickPicksCache.clear()
    savedPicks.clear()
    const cur = player.current
    const same = (t: Track) => (track.artist_id ? t.artist_id === track.artist_id : t.artists[0]?.toLowerCase() === name.toLowerCase())
    if (cur && same(cur)) await api.next()
    showToast(`You won't hear ${name} in radio. Undo in Settings.`)
  } catch (e) {
    showToast(String(e))
  }
}

/** Play a YouTube Music playlist (Home cards have no page of their own). */
export async function playYtPlaylist(id: string) {
  player.loading = true
  try {
    const tracks = await api.ytPlaylist(id)
    if (tracks.length) playList(tracks, 0)
    else player.loading = false
  } catch (e) {
    player.loading = false
    showToast(String(e))
  }
}

export async function playArtistRadio(id: string, name: string) {
  player.loading = true
  try {
    await api.playArtistRadio(id)
  } catch (e) {
    player.loading = false
    showToast(String(e))
  }
}

export function shuffled<T>(list: T[]): T[] {
  const t = [...list]
  for (let i = t.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[t[i], t[j]] = [t[j], t[i]]
  }
  return t
}

export function setThemeId(id: ThemeId) {
  ui.themeId = id
  ui.theme = THEME_MAP[id].scheme
  save('flux.themeTemplate', id)
  save('hum.theme', ui.theme)
  applyTheme()
}

export function setTheme(t: ThemePref) {
  ui.theme = t
  save('hum.theme', t)
  if (t === 'light') setThemeId('paper')
  else if (ui.themeId === 'paper') setThemeId('obsidian')
  else applyTheme()
}

export function setQuality(q: Quality) {
  ui.quality = q
  save('hum.quality', q)
  api.setQuality(q)
}

export function setAccountRadio(on: boolean) {
  ui.accountRadio = on
  save('hum.accountRadio', on)
  api.setAccountRadio(on)
}

export function setAutoplay(on: boolean) {
  ui.autoplay = on
  save('hum.autoplay', on)
  api.setAutoplay(on)
  // Radio keeps adding songs, so a queue that repeats would never come round again.
  if (on && ui.repeat === 'all') setRepeat('off')
}

export function setSongCacheLimit(bytes: number) {
  ui.songCacheLimit = bytes
  save('hum.songCacheLimit', bytes)
  api.setSongCacheLimit(bytes).catch((e) => showToast(String(e)))
}

// ---- downloads ------------------------------------------------------------

export function setMeteredDownloads(on: boolean) {
  ui.meteredDownloads = on
  save('hum.meteredDownloads', on)
  api.setMeteredDownloads(on).catch((e) => showToast(String(e)))
  refreshDownloads()
}

/** What's marked for download and how far along it is; polled while a pass runs. */
export const downloads = $state<{ status: DownloadStatus | null }>({ status: null })
let downloadPoll: ReturnType<typeof setTimeout> | undefined
export async function refreshDownloads() {
  clearTimeout(downloadPoll)
  try {
    downloads.status = await api.downloads()
  } catch {
    return
  }
  // Only while songs are actually coming in: not while waiting for Wi-Fi, which can be hours.
  if (downloads.status.active && !downloads.status.waiting_for_wifi) downloadPoll = setTimeout(refreshDownloads, 2000)
}
export const downloadOf = (target: string) => downloads.status?.targets.find((t) => t.target === target) ?? null
export function downloadLabel(target: string) {
  const d = downloadOf(target)
  if (!d) return 'Download'
  if (d.done >= d.total) return 'Downloaded'
  return downloads.status?.waiting_for_wifi ? `Waiting for Wi-Fi, ${d.done} of ${d.total}` : `Downloading ${d.done} of ${d.total}`
}
export async function setDownload(target: string, on: boolean) {
  try {
    await api.setDownload(target, on)
  } catch (e) {
    showToast(String(e))
  }
  refreshDownloads()
}

/** Shuffle mixes what's after the current song, and every queue you start; off restores. */
export function setShuffle(on: boolean) {
  ui.shuffle = on
  save('hum.shuffle', on)
  api.setShuffle(on)
}

/** Off, then the whole queue, then this song; the button cycles through them. */
export function setRepeat(r: Repeat) {
  ui.repeat = r
  save('hum.repeat', r)
  api.setRepeat(r)
  if (r === 'all' && ui.autoplay) setAutoplay(false)
}

function isDark(): boolean {
  return (THEME_MAP[ui.themeId] ?? THEME_MAP.obsidian).scheme === 'dark'
}

export function applyTheme() {
  applyThemeTokens(ui.themeId)
  applyPalette()
}

// ---- cover-derived colors -------------------------------------------------

type Hsl = [number, number, number]
function toHsl({ r, g, b }: { r: number; g: number; b: number }): Hsl {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}
const hsl = ([h, s, l]: Hsl) => `hsl(${h.toFixed(0)} ${(s * 100).toFixed(0)}% ${(l * 100).toFixed(0)}%)`

function applyPalette() {
  const root = document.documentElement.style
  const p = player.palette
  if (!p) {
    root.removeProperty('--cover-accent')
    root.removeProperty('--cover-accent-rgb')
    root.removeProperty('--np-bg')
    root.removeProperty('--np-bg-2')
    return
  }
  const dark = isDark()
  const [vh, vs] = toHsl(p.vivid)
  const [dh, ds] = toHsl(p.dominant)
  const [ah, as] = ds >= 0.35 ? [dh, ds] : [vh, vs]
  const accent: Hsl = [ah, Math.max(as, 0.45), dark ? 0.68 : 0.44]
  const rgbSource = ds >= 0.35 ? p.dominant : p.vivid
  const bg: Hsl = dark ? [dh, Math.min(ds, 0.48), 0.14] : [dh, Math.min(ds, 0.38), 0.91]
  const bg2: Hsl = dark ? [dh, Math.min(ds, 0.45), 0.07] : [dh, Math.min(ds, 0.32), 0.85]
  if (as < 0.18) {
    root.removeProperty('--cover-accent')
    root.removeProperty('--cover-accent-rgb')
  } else {
    root.setProperty('--cover-accent', hsl(accent))
    root.setProperty('--cover-accent-rgb', `${rgbSource.r}, ${rgbSource.g}, ${rgbSource.b}`)
  }
  root.setProperty('--np-bg', hsl(bg))
  root.setProperty('--np-bg-2', hsl(bg2))
}

// ---- engine events --------------------------------------------------------

export function setNormalize(on: boolean) {
  ui.normalize = on
  save('hum.normalize', on)
  api.setNormalize(on)
}

export function updateDiscordConfig(patch: Partial<DiscordConfig>) {
  Object.assign(discordConfig, patch)
  ui.discordRpc = discordConfig.enabled
  const snapshot = $state.snapshot(discordConfig)
  save('flux.discordConfig', snapshot)
  save('flux.discordRpc', snapshot.enabled)
  api.updateDiscordPresence(snapshot).catch(() => {})
}

export function resetDiscordConfig() {
  updateDiscordConfig({ ...DEFAULT_DISCORD_CONFIG })
  showToast('Discord Rich Presence reset to defaults')
}

export function setDiscordRpc(on: boolean) {
  updateDiscordConfig({ enabled: on })
}

export async function playNextTrack(track: Track) {
  try {
    await api.playNext(track)
    showToast(`Playing next: ${track.title}`)
  } catch (e) {
    showToast(String(e))
  }
}

export async function addToQueueTrack(track: Track) {
  try {
    await api.addToQueue(track)
    showToast(`Added to queue: ${track.title}`)
  } catch (e) {
    showToast(String(e))
  }
}

export async function copyTrackInfo(track: Track) {
  const artist = track.artists.join(', ')
  const text = artist ? `${track.title} - ${artist}` : track.title
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    document.body.append(area)
    area.select()
    document.execCommand('copy')
    area.remove()
  }
  showToast(`Copied: ${text}`)
}

// Sleep timer: pause after some minutes or at the end of this song, fading out over the last
// 30 s (10 s for end of song), then put the volume back so the next play isn't silent.
export const sleep = $state<{ until: number | null; endOfSong: boolean }>({ until: null, endOfSong: false })
let sleepTick: ReturnType<typeof setInterval> | undefined
let fading = false

function stopSleep() {
  clearInterval(sleepTick)
  sleepTick = undefined
  sleep.until = null
  sleep.endOfSong = false
  if (fading) api.setVolume(player.volume)
  fading = false
}

/** Minutes, 'song' for the end of this song, or null to turn it off. */
export function setSleep(choice: number | 'song' | null) {
  stopSleep()
  if (choice === null) return
  if (choice === 'song') sleep.endOfSong = true
  else sleep.until = Date.now() + choice * 60_000
  sleepTick = setInterval(sleepStep, 500)
}

function sleepStep() {
  let left: number // seconds until the pause
  let fadeFor: number
  if (sleep.endOfSong) {
    if (!player.duration) return
    const pos = getLivePlaybackTime()
    left = player.duration - pos - 1 // pause just before mpv moves on to the next song
    fadeFor = 10
  } else if (sleep.until) {
    left = (sleep.until - Date.now()) / 1000
    fadeFor = 30
  } else return
  if (left <= 0) {
    api.setPaused(true)
    stopSleep()
    showToast('Sleep timer: paused')
  } else if (left <= fadeFor && !player.paused) {
    fading = true
    api.setVolume(Math.round(player.volume * (left / fadeFor)))
  }
}

// The queue and where you were in it. The engine saves it as you listen (session.json) and
// holds it on launch: the one saved last time, paused, or the live one if the process outlived
// the page (Android recreating the activity while music plays).
interface Session { queue: Track[]; index: number; position: number }

async function restoreSession() {
  let s: Session | null = null
  let playing = false
  try {
    const e = await api.session()
    if (e.tracks.length) {
      s = { queue: e.tracks, index: e.index, position: e.position }
      playing = e.playing
    }
  } catch {}
  // Saved by the page before the engine did it (once, on the first launch after the update).
  if (!s) {
    s = load<Session | null>('hum.session', null)
    if (s?.queue[s.index]) api.restoreQueue(s.queue, s.index, s.position).catch(() => {})
  }
  try {
    localStorage.removeItem('hum.session')
  } catch {}
  const track = s?.queue[s.index]
  if (!s || !track || player.current) return
  player.queue = s.queue
  player.index = s.index
  player.current = track
  player.position = s.position
  player.duration = track.duration ?? 0
  player.paused = !playing
  player.loading = false
  player.buffering = false
  clockWaitingForAudio = false
  snapPlaybackClock(s.position, performance.now(), true)
  api.isLiked(track.id).then((l) => (player.liked = l)).catch(() => {})
  if (track.thumb) {
    loadCoverPalette(track.thumb, track.id)
  }
}

let listeningCleanup: (() => void) | null = null

export function startListening(): () => void {
  if (listeningCleanup) return listeningCleanup

  let disposed = false
  const cleanups: (() => void)[] = []

  const colorSchemeMq = matchMedia('(prefers-color-scheme: dark)')
  colorSchemeMq.addEventListener('change', applyTheme)
  cleanups.push(() => colorSchemeMq.removeEventListener('change', applyTheme))

  const onVisibility = () => {
    visibility.hidden = document.hidden
  }
  document.addEventListener('visibilitychange', onVisibility)
  cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility))

  applyTheme()
  api.setQuality(ui.quality)
  api.setAutoplay(ui.autoplay)
  api.setRepeat(ui.repeat)
  api.setShuffle(ui.shuffle)
  api.setSongCacheLimit(ui.songCacheLimit).catch(() => {})
  api.setMeteredDownloads(ui.meteredDownloads).catch(() => {})
  refreshDownloads()
  api.setNormalize(ui.normalize)
  api.setAccountRadio(ui.accountRadio)
  api.updateDiscordPresence($state.snapshot(discordConfig)).catch(() => {})
  api.discordStatus().then((s) => (ui.discordStatus = s)).catch(() => {})
  onDiscordStatus((s) => (ui.discordStatus = s))
    .then((unlisten) => {
      if (disposed) unlisten()
      else cleanups.push(unlisten)
    })
    .catch(() => {})
  applyAudioFx(true)
  refreshRecent()
  refreshPlaylists()
  onSync(
    () => {
      ui.synced++
      refreshPlaylists()
    },
    showToast,
  )
    .then((fns) => {
      if (disposed) fns.forEach((f) => f())
      else cleanups.push(...fns)
    })
    .catch(() => {})

  void onUpdate((u) => {
    switch (u.type) {
      case 'now_playing': {
        const now = performance.now()
        loggedPlayKey = ''
        player.current = u.track
        player.index = u.index
        player.position = u.position
        player.duration = u.track.duration ?? 0
        player.loading = true
        player.buffering = true
        clockWaitingForAudio = true
        snapPlaybackClock(u.position, now, true)
        // Loading a song always unpauses mpv, and mpv only reports pause when it changes, so
        // the first song after startup would otherwise keep showing the play triangle.
        player.paused = false
        ui.recent = oncePerSong([u.track, ...ui.recent]).slice(0, 30)
        player.liked = false
        setTimeout(refreshRecent, 1500)
        api.isLiked(u.track.id).then((l) => {
          if (player.current?.id === u.track.id) player.liked = l
        }).catch(() => {})
        const art = u.track.thumb
        if (art) {
          loadCoverPalette(art, u.track.id)
        }
        break
      }
      case 'queue':
        player.queue = u.tracks
        player.index = u.index
        break
      case 'position': {
        const now = performance.now()
        const advanced = u.secs > player.position + 0.02
        if (player.buffering && advanced) {
          player.buffering = false
        }
        syncMpvPosition(u.secs, now)
        player.position = u.secs
        player.loading = false
        recordPlayIfEligible(player.current, u.secs)
        break
      }
      case 'duration':
        player.duration = u.secs
        break
      case 'paused': {
        const now = performance.now()
        if (u.paused && !player.paused) {
          const frozen = getLivePlaybackTime(now)
          snapPlaybackClock(frozen, now, true)
          player.position = frozen
        } else if (!u.paused && player.paused) {
          anchorPerfTime = now
          clockState.seq++
        }
        player.paused = u.paused
        break
      }
      case 'buffering': {
        const now = performance.now()
        if (u.buffering && !player.buffering) {
          const frozen = getLivePlaybackTime(now)
          snapPlaybackClock(frozen, now, true)
          player.position = frozen
        } else if (!u.buffering && player.buffering) {
          anchorPerfTime = now
          clockState.seq++
        }
        player.buffering = u.buffering
        break
      }
      case 'timing':
        player.lastTiming = { ms: u.ms, cached: u.cached }
        player.loading = false
        break
      case 'auto_quality':
        player.autoLow = u.low
        if (u.low) showToast('Slow connection: switched to lower sound quality')
        break
      case 'network':
        refreshDownloads()
        break
      case 'error':
        showToast(u.message, u.details)
        player.loading = false
        break
    }
  })
    .then((unlisten) => {
      if (disposed) unlisten()
      else cleanups.push(unlisten)
      if (!disposed) restoreSession()
    })
    .catch(() => {})

  listeningCleanup = () => {
    disposed = true
    listeningCleanup = null
    clearTimeout(downloadPoll)
    clearTimeout(toastTimer)
    clearTimeout(hoverTimer)
    stopSleep()
    for (const fn of cleanups) fn()
    cleanups.length = 0
  }
  return listeningCleanup
}

/** Start a list playing from `index`, keeping the list as the queue. */
export async function playList(tracks: Track[], index: number) {
  player.queue = tracks
  player.index = index
  player.current = tracks[index]
  player.loading = true
  try {
    await api.play(tracks, index)
  } catch (e) {
    showToast(String(e))
  }
}

export async function playRadio(track: Track) {
  player.queue = [track]
  player.index = 0
  player.current = track
  player.loading = true
  try {
    await api.playRadio(track)
  } catch (e) {
    showToast(String(e))
  }
}

/** Resolve a stream ahead of a likely click. Skipped in data saver to avoid wasted requests. */
let hoverTimer: ReturnType<typeof setTimeout> | undefined
export function hoverPrefetch(id: string) {
  if (ui.quality === 'data_saver') return
  clearTimeout(hoverTimer)
  hoverTimer = setTimeout(() => api.prefetch(id), 60)
}
/** A finger came down on something that plays: resolve it now. A tap lasts ~100 ms before
 *  the click, and the engine shares the lookup with the play that follows. */
export function touchPrefetch(id: string) {
  if (ui.quality === 'data_saver') return
  api.prefetch(id)
}
export function hoverCancel() {
  clearTimeout(hoverTimer)
}
/** `use:prefetchOnHover={id}`: resolve the song a button would start, while the pointer is on
    it. `null` (nothing to play yet) does nothing. */
export function prefetchOnHover(node: HTMLElement, id: string | null | undefined) {
  let current = id
  const enter = () => current && hoverPrefetch(current)
  const touch = () => current && touchPrefetch(current)
  node.addEventListener('mouseenter', enter)
  node.addEventListener('mouseleave', hoverCancel)
  node.addEventListener('touchstart', touch, { passive: true })
  return {
    update(next: string | null | undefined) {
      current = next
    },
    destroy() {
      node.removeEventListener('mouseenter', enter)
      node.removeEventListener('mouseleave', hoverCancel)
      node.removeEventListener('touchstart', touch)
    },
  }
}

/** The same song released twice (an album and its deluxe edition) has two ids; Recently played
 *  shows it once, the most recent first. */
function oncePerSong(tracks: Track[]): Track[] {
  const seen = new Set<string>()
  return tracks.filter((t) => {
    const key = `${t.title.toLowerCase()}|${(t.artists[0] ?? '').toLowerCase()}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export async function refreshRecent() {
  try {
    const fromDb = await api.recent(30)
    const cur = player.current
    ui.recent = oncePerSong(cur ? [cur, ...fromDb] : fromDb)
  } catch {
    /* library unavailable: keep what we have */
  }
}

export async function toggleLike() {
  const t = player.current
  if (!t) return
  const next = !player.liked
  player.liked = next
  try {
    await api.setLiked(t, next)
  } catch (e) {
    player.liked = !next
    showToast(String(e))
  }
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Why a song is in Up next, in plain words. */
export function reason(n: import('./api').TrackNote | undefined): string {
  if (!n || n.plays === 0) return n?.liked ? 'You like this' : 'New to you'
  if (n.liked) return 'You like this'
  const days = n.last_played ? (Date.now() / 1000 - n.last_played) / 86400 : 0
  if (days > 30 && n.last_played) return `Not since ${MONTHS[new Date(n.last_played * 1000).getMonth()]}`
  if (n.plays >= 3) return `Played ${n.plays} times`
  return 'Played before'
}

// ---- playlists ------------------------------------------------------------

export async function refreshPlaylists() {
  try {
    // A to Z, in the system's language (Ç after C, not after Z), ignoring case and accents for
    // the order. The engine's order was most recently changed, which reshuffled the list
    // whenever a sync or an added song touched a playlist.
    const az = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })
    ui.playlists = (await api.playlists()).sort((a, b) => az.compare(a.name, b.name))
  } catch {
    /* library unavailable */
  }
  // A downloaded playlist that changed has songs to fetch or drop.
  refreshDownloads()
}

export function openPlaylist(id: number) {
  navigate({ view: 'playlist', playlistId: id })
}

export function openLiked() {
  navigate({ view: 'library', libraryTab: 'liked' })
}

export function openHistory() {
  navigate({ view: 'library', libraryTab: 'history' })
}

/** Library opens on its list of playlists, on desktop as on a phone. */
export function openLibrary() {
  navigate({ view: 'library', libraryTab: 'playlists' })
}

// ---- recent searches ------------------------------------------------------

/** What you played or opened from search results, newest first. */
export type Recent =
  | { kind: 'song'; track: Track }
  | { kind: 'artist'; id: string; name: string; thumb: string | null }
  | { kind: 'album'; id: string; title: string; detail: string | null; thumb: string | null }
export const recentKey = (r: Recent) => (r.kind === 'song' ? 'song:' + r.track.id : `${r.kind}:${r.id}`)

// Entries saved as plain query strings by an earlier version are dropped.
export const searches = $state<{ list: Recent[] }>({
  list: load<unknown[]>('hum.searches', []).filter((r): r is Recent => typeof r === 'object' && r !== null),
})
export function rememberPick(r: Recent) {
  const key = recentKey(r)
  searches.list = [r, ...searches.list.filter((x) => recentKey(x) !== key)].slice(0, 12)
  save('hum.searches', searches.list)
}
export function forgetPick(key: string | null) {
  searches.list = key == null ? [] : searches.list.filter((x) => recentKey(x) !== key)
  save('hum.searches', searches.list)
}

export async function playArtistTop(id: string) {
  try {
    const a = await loadArtist(id)
    if (a.top.length) playList(a.top, 0)
  } catch (e) {
    showToast(String(e))
  }
}

export async function newPlaylistFromSidebar() {
  try {
    const id = await api.createPlaylist('New playlist')
    await refreshPlaylists()
    ui.renameNext = true
    openPlaylist(id)
  } catch (e) {
    showToast(String(e))
  }
}

export function openAddMenu(tracks: Track[], e: MouseEvent) {
  e.preventDefault()
  e.stopPropagation()
  const r = (e.currentTarget as HTMLElement | null)?.getBoundingClientRect()
  // Right-click opens at the pointer; the + button opens under itself.
  const x = e.type === 'contextmenu' || !r ? e.clientX : r.right
  const y = e.type === 'contextmenu' || !r ? e.clientY : r.bottom + 4
  ui.addMenu = { tracks, x, y }
}

export async function addToPlaylist(id: number, tracks: Track[]) {
  ui.addMenu = null
  const name = ui.playlists.find((p) => p.id === id)?.name ?? 'playlist'
  try {
    const added = await api.addToPlaylist(id, tracks)
    showToast(added ? `Added to ${name}` : `Already in ${name}`)
    refreshPlaylists()
  } catch (e) {
    showToast(String(e))
  }
}

export async function addToNewPlaylist(name: string, tracks: Track[]) {
  ui.addMenu = null
  try {
    await api.createPlaylist(name, tracks)
    refreshPlaylists()
  } catch (e) {
    showToast(String(e))
  }
}
