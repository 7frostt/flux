export type ThemeId =
  | 'obsidian'
  | 'carbon'
  | 'midnight'
  | 'matcha'
  | 'espresso'
  | 'nordic'
  | 'paper'

export interface ThemeTemplate {
  id: ThemeId
  name: string
  description: string
  scheme: 'dark' | 'light'
  tokens: {
    bgApp: string
    bgSurface: string
    bgElevated: string
    borderSubtle: string
    borderStrong: string
    textPrimary: string
    textMuted: string
    accent: string
    accentSoft: string
    onAccent: string
  }
}

export const THEMES: ThemeTemplate[] = [
  {
    id: 'obsidian',
    name: 'Obsidian',
    description: 'Matte charcoal with coral-red accent',
    scheme: 'dark',
    tokens: {
      bgApp: '#0e0e11',
      bgSurface: '#16161a',
      bgElevated: '#1e1e24',
      borderSubtle: 'rgba(255, 255, 255, 0.06)',
      borderStrong: 'rgba(255, 255, 255, 0.12)',
      textPrimary: '#f4f4f6',
      textMuted: '#92929e',
      accent: '#ff3b5c',
      accentSoft: 'rgba(255, 59, 92, 0.14)',
      onAccent: '#ffffff',
    },
  },
  {
    id: 'carbon',
    name: 'Carbon',
    description: 'Pure OLED black with monochrome silver',
    scheme: 'dark',
    tokens: {
      bgApp: '#000000',
      bgSurface: '#0c0c0e',
      bgElevated: '#17171b',
      borderSubtle: 'rgba(255, 255, 255, 0.08)',
      borderStrong: 'rgba(255, 255, 255, 0.16)',
      textPrimary: '#ffffff',
      textMuted: '#8f8f99',
      accent: '#e4e4e7',
      accentSoft: 'rgba(228, 228, 231, 0.14)',
      onAccent: '#09090b',
    },
  },
  {
    id: 'midnight',
    name: 'Midnight',
    description: 'Deep slate navy with sky-blue accent',
    scheme: 'dark',
    tokens: {
      bgApp: '#0b101b',
      bgSurface: '#111827',
      bgElevated: '#1a2436',
      borderSubtle: 'rgba(148, 163, 184, 0.1)',
      borderStrong: 'rgba(148, 163, 184, 0.18)',
      textPrimary: '#f1f5f9',
      textMuted: '#94a3b8',
      accent: '#38bdf8',
      accentSoft: 'rgba(56, 189, 248, 0.15)',
      onAccent: '#051522',
    },
  },
  {
    id: 'matcha',
    name: 'Matcha',
    description: 'Muted forest dark with sage green accent',
    scheme: 'dark',
    tokens: {
      bgApp: '#0f1512',
      bgSurface: '#151e19',
      bgElevated: '#1d2922',
      borderSubtle: 'rgba(187, 247, 208, 0.08)',
      borderStrong: 'rgba(187, 247, 208, 0.16)',
      textPrimary: '#eef6f0',
      textMuted: '#91a89a',
      accent: '#4ade80',
      accentSoft: 'rgba(74, 222, 128, 0.14)',
      onAccent: '#061a0e',
    },
  },
  {
    id: 'espresso',
    name: 'Espresso',
    description: 'Warm dark umber with amber gold accent',
    scheme: 'dark',
    tokens: {
      bgApp: '#14100e',
      bgSurface: '#1c1613',
      bgElevated: '#261e1a',
      borderSubtle: 'rgba(254, 243, 199, 0.08)',
      borderStrong: 'rgba(254, 243, 199, 0.16)',
      textPrimary: '#f7f2ec',
      textMuted: '#a99a90',
      accent: '#f59e0b',
      accentSoft: 'rgba(245, 158, 11, 0.15)',
      onAccent: '#1b1104',
    },
  },
  {
    id: 'nordic',
    name: 'Nordic',
    description: 'Cool slate gray with icy cyan accent',
    scheme: 'dark',
    tokens: {
      bgApp: '#1b2028',
      bgSurface: '#222832',
      bgElevated: '#2b3340',
      borderSubtle: 'rgba(226, 232, 240, 0.08)',
      borderStrong: 'rgba(226, 232, 240, 0.16)',
      textPrimary: '#f1f5f9',
      textMuted: '#9eaab9',
      accent: '#67e8f9',
      accentSoft: 'rgba(103, 232, 249, 0.15)',
      onAccent: '#071c22',
    },
  },
  {
    id: 'paper',
    name: 'Paper',
    description: 'Clean light canvas with cobalt accent',
    scheme: 'light',
    tokens: {
      bgApp: '#f5f6f8',
      bgSurface: '#ffffff',
      bgElevated: '#eceef2',
      borderSubtle: 'rgba(17, 24, 39, 0.08)',
      borderStrong: 'rgba(17, 24, 39, 0.15)',
      textPrimary: '#111827',
      textMuted: '#5b6474',
      accent: '#2563eb',
      accentSoft: 'rgba(37, 99, 235, 0.12)',
      onAccent: '#ffffff',
    },
  },
]

export const THEME_MAP: Record<ThemeId, ThemeTemplate> = Object.fromEntries(
  THEMES.map((t) => [t.id, t]),
) as Record<ThemeId, ThemeTemplate>

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && value in THEME_MAP
}

export function applyThemeTokens(id: ThemeId) {
  const theme = THEME_MAP[id] ?? THEME_MAP.obsidian
  const el = document.documentElement
  const s = el.style
  el.dataset.theme = theme.scheme
  el.dataset.themeId = theme.id
  s.setProperty('--bg-app', theme.tokens.bgApp)
  s.setProperty('--bg-surface', theme.tokens.bgSurface)
  s.setProperty('--bg-elevated', theme.tokens.bgElevated)
  s.setProperty('--border-subtle', theme.tokens.borderSubtle)
  s.setProperty('--border-strong', theme.tokens.borderStrong)
  s.setProperty('--text-primary', theme.tokens.textPrimary)
  s.setProperty('--text-muted', theme.tokens.textMuted)
  s.setProperty('--accent', theme.tokens.accent)
  s.setProperty('--accent-soft', theme.tokens.accentSoft)
  s.setProperty('--on-accent', theme.tokens.onAccent)
}
