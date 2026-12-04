export const EQ_BANDS = [
  { freq: 32, label: '32' },
  { freq: 64, label: '64' },
  { freq: 125, label: '125' },
  { freq: 250, label: '250' },
  { freq: 500, label: '500' },
  { freq: 1000, label: '1k' },
  { freq: 2000, label: '2k' },
  { freq: 4000, label: '4k' },
  { freq: 8000, label: '8k' },
  { freq: 16000, label: '16k' },
] as const

export type EqPresetId = 'flat' | 'bass' | 'vocal' | 'late_night' | 'rock' | 'electronic' | 'custom'

export interface EqPreset {
  id: Exclude<EqPresetId, 'custom'>
  label: string
  gains: readonly number[]
}

export const EQ_PRESETS: readonly EqPreset[] = [
  { id: 'flat', label: 'Flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'bass', label: 'Bass Boost', gains: [6, 5, 4, 2, 0, 0, 0, 1, 2, 2] },
  { id: 'vocal', label: 'Vocal', gains: [-2, -1, 0, 2, 4, 4, 3, 1, 0, -1] },
  { id: 'late_night', label: 'Late Night', gains: [3, 2, 1, 0, -1, -1, 0, 1, 2, 1] },
  { id: 'rock', label: 'Rock', gains: [4, 3, 1, -1, -1, 1, 3, 4, 4, 3] },
  { id: 'electronic', label: 'Electronic', gains: [5, 4, 2, 0, -1, 1, 2, 3, 4, 5] },
]

export interface AudioFxConfig {
  gains: number[]
  preset: EqPresetId
  speed: number
  savedSpeed: number
  slowedReverb: boolean
}

export const DEFAULT_AUDIO_FX: AudioFxConfig = {
  gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  preset: 'flat',
  speed: 1.0,
  savedSpeed: 1.0,
  slowedReverb: false,
}

export function sanitizeAudioFx(raw: unknown): AudioFxConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AUDIO_FX, gains: [...DEFAULT_AUDIO_FX.gains] }
  const r = raw as Partial<AudioFxConfig>
  const gains = Array.isArray(r.gains) && r.gains.length === 10
    ? r.gains.map((g) => (typeof g === 'number' && Number.isFinite(g) ? Math.max(-12, Math.min(12, Math.round(g * 2) / 2)) : 0))
    : [...DEFAULT_AUDIO_FX.gains]
  const slowedReverb = Boolean(r.slowedReverb)
  const speed = typeof r.speed === 'number' && Number.isFinite(r.speed) ? Math.max(0.5, Math.min(2.0, Math.round(r.speed * 20) / 20)) : 1.0
  const savedSpeed = typeof r.savedSpeed === 'number' && Number.isFinite(r.savedSpeed) ? Math.max(0.5, Math.min(2.0, Math.round(r.savedSpeed * 20) / 20)) : 1.0
  const preset: EqPresetId =
    r.preset === 'flat' || r.preset === 'bass' || r.preset === 'vocal' || r.preset === 'late_night' || r.preset === 'rock' || r.preset === 'electronic' || r.preset === 'custom'
      ? r.preset
      : 'custom'
  return { gains, preset, speed: slowedReverb ? 0.85 : speed, savedSpeed, slowedReverb }
}

/** Build a clean mpv `af` lavfi filter string from 10-band EQ gains and Slowed + Reverb state. */
export function buildMpvAudioFilter(cfg: AudioFxConfig): string {
  const filters: string[] = []
  for (let i = 0; i < EQ_BANDS.length; i++) {
    const g = cfg.gains[i] ?? 0
    if (Math.abs(g) >= 0.2) {
      filters.push(`equalizer=f=${EQ_BANDS[i].freq}:t=o:w=1:g=${g.toFixed(1)}`)
    }
  }
  if (cfg.slowedReverb) {
    // Lush stereo-safe lavfi reverb tail tuned for 0.85x slowed playback
    filters.push('aecho=0.8:0.88:55|85:0.35|0.22')
  }
  return filters.length > 0 ? `lavfi=[${filters.join(',')}]` : ''
}

export function isAudioFxActive(cfg: AudioFxConfig): boolean {
  return cfg.slowedReverb || Math.abs(cfg.speed - 1.0) >= 0.01 || cfg.gains.some((g) => Math.abs(g) >= 0.2)
}
