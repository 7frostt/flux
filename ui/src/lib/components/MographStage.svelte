<script lang="ts">
  import { artistLine, fmtTime, img, type LyricLine } from '../api'
  import { assignLineIcons, type MographIcon } from '../mographIcons'
  import { getLivePlaybackTime, getLyricOffset, player, ui, visibility, type MographPreset } from '../state.svelte'
  import FluidMeshBg from './FluidMeshBg.svelte'

  let {
    lines,
    active,
    source,
    fullscreen = false,
  }: {
    lines: LyricLine[]
    active: number
    source: string
    fullscreen?: boolean
  } = $props()

  // Zero artificial lead: lines and words trigger right at liveTime (plus user's manual offset)
  const WORD_VISUAL_LEAD = 0

  type WordAnim = 'mask' | 'slam' | 'flip' | 'char-wave' | 'glitch-slice' | 'cinematic-wide' | 'curtain-wipe'
  type WordDeco = 'none' | 'highlight' | 'underline-arc' | 'underline-wave' | 'underline-double' | 'brackets'
  type ShotKind = 'push' | 'whip' | 'pull' | 'drop' | 'punch' | 'tilt'
  type ShapeKind = 'ring-dashed' | 'ring-arc' | 'crosshair' | 'diamond' | 'triangle' | 'slash'
  type LayoutMode = 'clusters' | 'stacked'

  interface TimedWord {
    text: string
    chars: string[]
    at: number
    role: 'impact' | 'normal' | 'minor'
    anim: WordAnim
    deco: WordDeco
    icon: MographIcon | null
    hasBurst: boolean
    wordIndex: number
  }

  interface LinePose {
    x: number
    y: number
    z: number
    rx: number
    ry: number
    rz: number
    shot: ShotKind
    shotScaleStart: number
    shotScaleEnd: number
    zCreep: number
    driftX: number
    driftY: number
    panDir: number
    align: 'center' | 'left' | 'right'
  }

  interface WorldShape {
    id: string
    kind: ShapeKind
    x: number
    y: number
    z: number
    size: number
    rot: number
    opacity: number
    spinSec: number
    spinDir: 1 | -1
    pulseWeight: number
  }

  interface AdlibCue {
    text: string
    at: number
  }

  interface PreparedLine {
    index: number
    at: number
    endAt: number
    vocalEndAt: number
    rawText: string
    isChorus: boolean
    isAdlibLine: boolean
    isInstrumental: boolean
    impactIdx: number
    flatWords: TimedWord[]
    clusters: TimedWord[][]
    adlibs: AdlibCue[]
    layout: LayoutMode
    ghostWord: string
    pose: LinePose
    shapes: WorldShape[]
    sweepAngle: number
  }

  interface DustParticle {
    id: number
    left: number
    top: number
    size: number
    opacity: number
    dur: number
    delay: number
    driftX: number
    driftY: number
    blur: number
  }

  const BURST_SPARKS = [
    { id: 0, bx: -34, by: -30, delay: 0, diamond: true },
    { id: 1, bx: 38, by: -28, delay: 20, diamond: false },
    { id: 2, bx: 44, by: 14, delay: 38, diamond: true },
    { id: 3, bx: -40, by: 18, delay: 24, diamond: false },
    { id: 4, bx: 4, by: -42, delay: 12, diamond: true },
  ] as const

  const HYPER_SPARKS = [
    ...BURST_SPARKS,
    { id: 5, bx: -54, by: -8, delay: 18, diamond: true },
    { id: 6, bx: 52, by: -12, delay: 30, diamond: false },
    { id: 7, bx: 0, by: 40, delay: 42, diamond: true },
  ] as const

  function hash01(seed: number): number {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123
    return x - Math.floor(x)
  }

  const DUST_PARTICLES: DustParticle[] = Array.from({ length: 14 }, (_, idx) => {
    const r1 = hash01(idx * 3 + 1)
    const r2 = hash01(idx * 3 + 2)
    const r3 = hash01(idx * 3 + 3)
    const r4 = hash01(idx * 7 + 5)
    return {
      id: idx,
      left: 6 + r1 * 88,
      top: 8 + r2 * 84,
      size: 4 + Math.round(r3 * 16),
      opacity: 0.08 + r4 * 0.13,
      dur: 14 + r3 * 16,
      delay: -(r1 * 18),
      driftX: (r2 - 0.5) * 90,
      driftY: -35 - r4 * 65,
      blur: r3 > 0.55 ? 4 : 1.5,
    }
  })

  const MINOR_WORDS = new Set([
    'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'and', 'or', 'but',
    'is', 'it', 'be', 'as', 'if', 'so', 'my', 'me', 'we', 'us', 'he', 'up', 'do', 'no',
  ])
  const STOP_IMPACT = new Set([
    ...MINOR_WORDS,
    'that', 'this', 'with', 'from', 'your', 'have', 'when', 'what', 'they', 'them', 'then',
    'just', 'like', 'been', 'will', 'were', 'into', 'than', 'dont', "don't", 'cant', "can't",
  ])

  function clamp(v: number, lo: number, hi: number): number {
    return v < lo ? lo : v > hi ? hi : v
  }

  function normalizeChorusKey(text: string): string {
    return text
      .toLowerCase()
      .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  }

  function isInstrumentalText(text: string): boolean {
    const t = text.trim()
    if (!t || t === '♪' || t === '♫' || t === '•••' || t === '...') return true
    return /^[\[(]?\s*(instrumental|music|interlude|guitar solo|piano solo|solo|break|intro|outro)\s*[\])]?$/i.test(t)
  }

  function countSyllables(word: string): number {
    const clean = word.toLowerCase().replace(/[^a-z]/g, '')
    if (!clean) return 1
    if (clean.length <= 3) return 1
    const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '')
    const matches = trimmed.match(/[aeiouy]{1,2}/g)
    return Math.max(1, matches ? matches.length : 1)
  }

  function splitAdlibs(text: string): { mainText: string; adlibSegments: string[]; fullAdlib: boolean } {
    const trimmed = text.trim()
    if (!trimmed) return { mainText: '', adlibSegments: [], fullAdlib: false }

    // Entire line wrapped in parentheses or brackets (e.g. "(Yeah, yeah, yeah)")
    const wholeParen = trimmed.match(/^\(([^()]{2,})\)$/)
    const wholeBracket = trimmed.match(/^\[([^\[\]]{2,})\]$/)
    if (wholeParen || wholeBracket) {
      const inner = (wholeParen?.[1] ?? wholeBracket?.[1] ?? '').trim()
      if (inner && !isInstrumentalText(inner)) {
        return { mainText: inner, adlibSegments: [], fullAdlib: true }
      }
    }

    // Extract inline parenthetical backing vocals when there is also primary text
    const adlibSegments: string[] = []
    const stripped = trimmed
      .replace(/\(([^()]{2,48})\)/g, (_m, inner: string) => {
        const clean = inner.trim()
        if (clean) adlibSegments.push(clean)
        return ' '
      })
      .replace(/\s+/g, ' ')
      .trim()

    if (stripped.length >= 2 && adlibSegments.length > 0) {
      return { mainText: stripped, adlibSegments, fullAdlib: false }
    }
    return { mainText: trimmed, adlibSegments: [], fullAdlib: false }
  }

  function buildClusters(words: TimedWord[], stacked: boolean): TimedWord[][] {
    if (stacked) {
      // Keep stacked Hyper lines compact (at most 3-4 vertical rows so text stays in safe zone)
      if (words.length <= 3) return words.map((w) => [w])
      const rows: TimedWord[][] = []
      let i = 0
      while (i < words.length) {
        const rem = words.length - i
        const take = rem === 4 ? 2 : rem <= 2 ? rem : 2
        rows.push(words.slice(i, i + take))
        i += take
      }
      return rows
    }
    const n = words.length
    if (n <= 3) return [words]
    const out: TimedWord[][] = []
    let i = 0
    while (i < n) {
      const rem = n - i
      let take = 3
      if (rem === 4) take = 2
      else if (rem === 5) take = 2
      else if (rem <= 3) take = rem
      else {
        const len2 = words[i].text.length + words[i + 1].text.length
        if (len2 >= 14) take = 2
      }
      out.push(words.slice(i, i + take))
      i += take
    }
    return out
  }

  function buildLineShapes(pose: LinePose, lineIndex: number): WorldShape[] {
    const h = (slot: number) => hash01(lineIndex * 19 + slot * 7 + 3)
    const sideA: 1 | -1 = lineIndex % 2 === 0 ? 1 : -1
    const sideB: 1 | -1 = sideA === 1 ? -1 : 1

    return [
      {
        id: `${lineIndex}-rd`,
        kind: 'ring-dashed',
        x: pose.x + sideA * (230 + h(1) * 180),
        y: pose.y + (h(2) - 0.5) * 240,
        z: pose.z - (280 + h(3) * 120),
        size: 260 + Math.round(h(4) * 140),
        rot: Math.round(h(5) * 360),
        opacity: 0.09 + h(6) * 0.08,
        spinSec: 34 + h(7) * 18,
        spinDir: sideA,
        pulseWeight: 0.85,
      },
      {
        id: `${lineIndex}-ra`,
        kind: 'ring-arc',
        x: pose.x + sideB * (200 + h(8) * 160),
        y: pose.y + (h(9) - 0.5) * 210,
        z: pose.z - (110 + h(10) * 90),
        size: 135 + Math.round(h(11) * 85),
        rot: Math.round(h(12) * 360),
        opacity: 0.11 + h(13) * 0.09,
        spinSec: 22 + h(14) * 14,
        spinDir: sideB,
        pulseWeight: 1.0,
      },
      {
        id: `${lineIndex}-xb`,
        kind: 'crosshair',
        x: pose.x + sideA * (280 + h(15) * 140),
        y: pose.y - (110 + h(16) * 100),
        z: pose.z - (165 + h(17) * 100),
        size: 20 + Math.round(h(18) * 12),
        rot: 0,
        opacity: 0.13 + h(19) * 0.08,
        spinSec: 0,
        spinDir: 1,
        pulseWeight: 1.1,
      },
      {
        id: `${lineIndex}-geo`,
        kind: lineIndex % 2 === 0 ? 'diamond' : 'triangle',
        x: pose.x + sideB * (250 + h(20) * 140),
        y: pose.y + (95 + h(21) * 100),
        z: pose.z + (lineIndex % 3 === 0 ? 50 + h(22) * 50 : -(90 + h(22) * 80)),
        size: 28 + Math.round(h(23) * 24),
        rot: Math.round(h(24) * 90),
        opacity: 0.11 + h(25) * 0.09,
        spinSec: 28 + h(26) * 16,
        spinDir: sideA,
        pulseWeight: 1.15,
      },
      {
        id: `${lineIndex}-sl`,
        kind: 'slash',
        x: pose.x + (h(27) - 0.5) * 520,
        y: pose.y + (lineIndex % 2 === 0 ? -170 : 170) + (h(28) - 0.5) * 50,
        z: pose.z + (lineIndex % 2 === 0 ? -(180 + h(29) * 130) : 70 + h(29) * 55),
        size: 110 + Math.round(h(30) * 90),
        rot: sideA * (22 + Math.round(h(31) * 18)),
        opacity: 0.09 + h(32) * 0.1,
        spinSec: 0,
        spinDir: 1,
        pulseWeight: 0.75,
      },
      {
        id: `${lineIndex}-xf`,
        kind: 'crosshair',
        x: pose.x + sideB * (280 + h(33) * 120),
        y: pose.y - (85 + h(34) * 85),
        z: pose.z + (80 + h(35) * 55),
        size: 16 + Math.round(h(36) * 8),
        rot: 0,
        opacity: 0.09 + h(37) * 0.07,
        spinSec: 0,
        spinDir: -1,
        pulseWeight: 1.25,
      },
    ]
  }

  function prepareLines(src: LyricLine[], trackDuration: number, preset: MographPreset): PreparedLine[] {
    const result: PreparedLine[] = []
    let wx = 0
    let wy = 0
    let wz = 0
    let wrx = 0
    let wry = 0
    let wrz = 0

    // Pre-scan frequencies to detect repeated chorus / hook lines automatically
    const chorusCounts = new Map<string, number>()
    for (const line of src) {
      if (isInstrumentalText(line.text)) continue
      const key = normalizeChorusKey(line.text)
      if (key.length >= 6) {
        chorusCounts.set(key, (chorusCounts.get(key) ?? 0) + 1)
      }
    }

    for (let i = 0; i < src.length; i++) {
      const line = src[i]
      const nextAt = src[i + 1]?.at ?? (trackDuration > line.at ? trackDuration : line.at + 4)
      const rawSpan = Math.max(0.45, nextAt - line.at)
      const isInstrumental = isInstrumentalText(line.text)
      const chorusKey = isInstrumental ? '' : normalizeChorusKey(line.text)
      const isChorus = !isInstrumental && chorusKey.length >= 6 && (chorusCounts.get(chorusKey) ?? 0) >= 2

      const { mainText, adlibSegments, fullAdlib } = isInstrumental
        ? { mainText: '♪', adlibSegments: [], fullAdlib: false }
        : splitAdlibs(line.text)

      let rawWords: { text: string; at: number }[]
      let adlibs: AdlibCue[] = []
      let vocalEndAt: number

      if (line.words && line.words.length > 0 && !isInstrumental) {
        rawWords = line.words
        const lastWordAt = rawWords[rawWords.length - 1].at
        vocalEndAt = Math.min(nextAt, lastWordAt + 0.85)
      } else {
        const parts = mainText.trim() ? mainText.trim().split(/\s+/) : ['♪']
        const wordCount = parts.length
        const syllables = parts.map((w) => countSyllables(w))
        const totalSyllables = syllables.reduce((a, b) => a + b, 0)
        const weights = parts.map((w, wi) => {
          const punctPause = /[!?]$/.test(w) ? 1.8 : /[,;:]$/.test(w) ? 1.5 : /[-–—]$/.test(w) ? 1.3 : 0
          return syllables[wi] * 1.4 + Math.min(3, w.length * 0.22) + 0.6 + punctPause
        })
        const totalWeight = weights.reduce((a, b) => a + b, 0)
        const adlibReserve = adlibSegments.length > 0 ? Math.min(rawSpan * 0.24, 1.05) : 0
        const naturalDur = Math.max(1.15, totalSyllables * 0.27 + wordCount * 0.12)
        const activeSpan = Math.min(Math.max(0.4, rawSpan - adlibReserve) * 0.9, naturalDur)

        let acc = 0
        rawWords = parts.map((text, wi) => {
          const at = line.at + (totalWeight > 0 ? (acc / totalWeight) * activeSpan : 0)
          acc += weights[wi]
          return { text, at }
        })

        if (adlibSegments.length > 0) {
          const adlibStart = line.at + activeSpan * 0.86
          const adlibStep = adlibSegments.length > 1 ? Math.min(0.65, Math.max(0.28, (nextAt - adlibStart) / adlibSegments.length)) : 0
          adlibs = adlibSegments.map((text, ai) => ({
            text,
            at: Math.min(nextAt - 0.15, adlibStart + ai * adlibStep),
          }))
          vocalEndAt = Math.min(nextAt, adlibStart + adlibSegments.length * Math.max(0.55, adlibStep))
        } else {
          vocalEndAt = Math.min(nextAt, line.at + activeSpan + 0.65)
        }
      }

      const wordCount = rawWords.length
      const isPunchline = !isInstrumental && !fullAdlib && wordCount <= 2 && rawWords[0]?.text !== '♪'
      const isLongLine = wordCount >= 7

      const shotIdx = i % 4
      const cycle = Math.floor(i / 4)
      const panDir = cycle % 2 === 0 ? 1 : -1

      let shot: ShotKind = 'push'
      let shotScaleStart = 0.96
      let shotScaleEnd = 1.08
      let zCreep = 95
      let driftX = 0
      let driftY = 0
      const align: 'center' | 'left' | 'right' = 'center'

      if (preset === 'cinematic') {
        // Ultra-smooth slow dolly zoom: strictly level (zero erratic tilt), clean vertical spacing
        if (i > 0) {
          wx += (i % 2 === 0 ? 1 : -1) * 110
          wy += 420
          wz += i % 2 === 0 ? -240 : 220
        }
        shot = i % 2 === 0 ? 'push' : 'pull'
        wrx = 0
        wry = 0
        wrz = 0
        shotScaleStart = shot === 'push' ? 0.93 : 1.06
        shotScaleEnd = shot === 'push' ? (isChorus ? 1.09 : 1.06) : 0.94
        zCreep = shot === 'push' ? (isChorus ? 140 : 120) : -85
        driftX = i % 2 === 0 ? 10 : -10
        driftY = 0
      } else if (preset === 'editorial') {
        // Swiss editorial magazine glide: crisp level framing, calm vertical pacing
        if (i > 0) {
          wx += (i % 2 === 0 ? 1 : -1) * 90
          wy += 450
          wz += isChorus ? -220 : 140
        }
        shot = isChorus ? 'push' : 'drop'
        wrx = 0
        wry = 0
        wrz = 0
        shotScaleStart = isChorus ? 0.96 : 0.985
        shotScaleEnd = isChorus ? 1.06 : 1.03
        zCreep = isChorus ? 95 : 55
        driftX = 0
        driftY = -4
      } else if (preset === 'hyper') {
        // Dead-center safe-zone stacked slams with fast punch-zooms and controlled ±12deg tilt
        const tiltTable = [-11, 10, -8, 12]
        if (i > 0) {
          wx += (i % 2 === 0 ? 1 : -1) * 260
          wy += 560
          wz += i % 2 === 0 ? -320 : 280
        }
        shot = isPunchline || isChorus ? 'punch' : 'tilt'
        wrx = i % 2 === 0 ? 3 : -3
        wry = i % 2 === 0 ? 5 : -5
        wrz = fullAdlib ? 0 : tiltTable[i % tiltTable.length]
        shotScaleStart = isChorus ? 0.9 : 0.93
        shotScaleEnd = isPunchline || isChorus ? 1.16 : 1.09
        zCreep = isPunchline || isChorus ? 160 : 110
        driftX = 0
        driftY = 0
      } else if (preset === 'glitch') {
        // Crisp step-cut cyber transitions with generous vertical separation so past lines never pile up
        if (i > 0) {
          wx += i % 2 === 0 ? 480 : -480
          wy += 460
          wz += i % 3 === 0 ? -260 : 180
        }
        shot = i % 2 === 0 ? 'whip' : 'push'
        wrx = 0
        wry = i % 2 === 0 ? -6 : 6
        wrz = i % 3 === 0 ? -2.5 : i % 3 === 1 ? 2.2 : 0
        shotScaleStart = 0.97
        shotScaleEnd = isChorus ? 1.09 : 1.06
        zCreep = isChorus ? 110 : 85
        driftX = i % 2 === 0 ? 10 : -10
        driftY = 0
      } else {
        // Kinetic (Default): energetic 3D camera whip-pans & drops with chorus/verse contrast
        if (i > 0) {
          if (isPunchline || (isChorus && i % 2 === 0)) {
            shot = 'punch'
            wx += 180 * panDir
            wy += 520
            wz -= 340
            wrx = 2.5
            wry = 5 * panDir
            wrz = fullAdlib ? 0 : -4.5 * panDir
            shotScaleStart = 0.94
            shotScaleEnd = isChorus ? 1.16 : 1.13
            zCreep = isChorus ? 155 : 135
            driftX = 8 * panDir
            driftY = -4
          } else if (isLongLine || shotIdx === 2) {
            shot = 'pull'
            wx += 160 * panDir
            wy += 480
            wz += 380
            wrx = 3.2
            wry = 3 * panDir
            wrz = fullAdlib ? 0 : 1.8 * panDir
            shotScaleStart = 1.07
            shotScaleEnd = 0.94
            zCreep = isLongLine ? -85 : -55
            driftX = -8 * panDir
            driftY = -4
          } else if (shotIdx === 0) {
            shot = 'push'
            wx += -180 * panDir
            wy += 480
            wz -= 320
            wrx = 2
            wry = 4 * panDir
            wrz = fullAdlib ? 0 : -3.4
            shotScaleStart = 0.95
            shotScaleEnd = 1.08
            zCreep = 105
            driftX = 10 * panDir
            driftY = -4
          } else if (shotIdx === 1) {
            shot = 'whip'
            wx += 680 * panDir
            wy += 440
            wz -= 60
            wrx = 0
            wry = -10 * panDir
            wrz = fullAdlib ? 0 : 2.0 * panDir
            shotScaleStart = 0.98
            shotScaleEnd = 1.05
            zCreep = 80
            driftX = 14 * panDir
            driftY = 0
          } else {
            shot = 'drop'
            wx -= 140 * panDir
            wy += 560
            wz -= 160
            wrx = -4.2
            wry = 0
            wrz = 0
            shotScaleStart = 0.99
            shotScaleEnd = 1.06
            zCreep = 95
            driftX = 0
            driftY = 10
          }
        } else {
          shot = isPunchline || isChorus ? 'punch' : 'push'
          wrz = fullAdlib ? 0 : -2.6
          shotScaleStart = 0.95
          shotScaleEnd = isPunchline || isChorus ? 1.14 : 1.08
          zCreep = isPunchline || isChorus ? 130 : 95
        }
      }

      const lineIcons =
        preset === 'cinematic' || preset === 'glitch' || preset === 'editorial' || fullAdlib || isInstrumental
          ? new Array(rawWords.length).fill(null)
          : assignLineIcons(rawWords.map((w) => w.text))

      let impactIdx = -1
      if (!fullAdlib && !isInstrumental) {
        let bestScore = -1
        for (let wi = 0; wi < rawWords.length; wi++) {
          const clean = rawWords[wi].text.toLowerCase().replace(/[^a-z0-9']/g, '')
          if (clean.length < 3 && wordCount > 2) continue
          const score =
            clean.length +
            (STOP_IMPACT.has(clean) ? -3 : 3.2) +
            (lineIcons[wi] ? 1.5 : 0) +
            (wi === rawWords.length - 1 ? 1.6 : 0)
          if (score > bestScore) {
            bestScore = score
            impactIdx = wi
          }
        }
        if (impactIdx < 0 && rawWords.length > 0 && rawWords[0].text !== '♪') {
          impactIdx = rawWords.length - 1
        }
      }

      const layout: LayoutMode =
        preset === 'hyper' && !fullAdlib
          ? 'stacked'
          : preset === 'kinetic' && !fullAdlib && ((isPunchline && i % 2 === 1) || (isChorus && wordCount <= 4 && i % 2 === 0))
            ? 'stacked'
            : 'clusters'

      let focalDeco: WordDeco = 'none'
      if (impactIdx >= 0) {
        if (preset === 'cinematic') {
          focalDeco = 'none'
        } else if (preset === 'editorial') {
          focalDeco = isChorus ? 'underline-arc' : i % 3 === 0 ? 'underline-double' : 'none'
        } else if (preset === 'glitch') {
          focalDeco = i % 2 === 0 ? 'brackets' : 'underline-double'
        } else if (preset === 'hyper') {
          focalDeco = isChorus || i % 2 === 0 ? 'highlight' : 'brackets'
        } else if (isPunchline || isChorus) {
          focalDeco = i % 2 === 0 ? 'highlight' : 'brackets'
        } else {
          const mod = i % 5
          if (mod === 0) focalDeco = 'underline-arc'
          else if (mod === 1) focalDeco = 'underline-wave'
          else if (mod === 2) focalDeco = 'highlight'
          else if (mod === 3) focalDeco = 'brackets'
          else focalDeco = 'underline-double'
        }
      }

      const timedWords: TimedWord[] = rawWords.map((w, wi) => {
        const clean = w.text.toLowerCase().replace(/[^a-z0-9']/g, '')
        const role: TimedWord['role'] =
          fullAdlib
            ? 'minor'
            : wi === impactIdx
              ? 'impact'
              : MINOR_WORDS.has(clean) && rawWords.length > 2
                ? 'minor'
                : 'normal'
        const deco: WordDeco = wi === impactIdx ? focalDeco : 'none'
        const chars = [...w.text]

        let anim: WordAnim
        if (preset === 'cinematic') {
          anim = 'cinematic-wide'
        } else if (preset === 'editorial') {
          anim = role === 'impact' ? 'curtain-wipe' : 'mask'
        } else if (preset === 'glitch') {
          anim = 'glitch-slice'
        } else if (preset === 'hyper') {
          anim = role === 'impact' && chars.length <= 10 && i % 2 === 0 ? 'char-wave' : 'slam'
        } else {
          if (role === 'impact' && isChorus && deco !== 'highlight' && i % 2 === 0) {
            anim = 'curtain-wipe'
          } else if (role === 'impact' && deco !== 'highlight' && chars.length >= 4 && chars.length <= 12 && i % 2 === 1) {
            anim = 'char-wave'
          } else if (role === 'impact') {
            anim = shotIdx === 0 || shotIdx === 2 ? 'slam' : 'flip'
          } else if (shotIdx === 1) {
            anim = wi % 2 === 0 ? 'mask' : 'flip'
          } else if (shotIdx === 2) {
            anim = wi % 3 === 0 ? 'slam' : 'mask'
          } else if (shotIdx === 3) {
            anim = wi % 2 === 0 ? 'flip' : 'mask'
          } else {
            anim = wi % 2 === 0 ? 'mask' : 'slam'
          }
        }

        const icon = lineIcons[wi]
        const hasBurst =
          preset === 'hyper'
            ? Boolean(role === 'impact' || icon || deco !== 'none')
            : preset === 'kinetic' && Boolean(icon || deco === 'highlight' || deco === 'brackets' || (isChorus && role === 'impact'))

        return { text: w.text, chars, at: w.at, role, anim, deco, icon, hasBurst, wordIndex: wi }
      })

      const ghostWord =
        impactIdx >= 0
          ? rawWords[impactIdx].text.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '').toUpperCase()
          : ''

      const pose: LinePose = {
        x: wx,
        y: wy,
        z: wz,
        rx: wrx,
        ry: wry,
        rz: wrz,
        shot,
        shotScaleStart,
        shotScaleEnd,
        zCreep,
        driftX,
        driftY,
        panDir,
        align,
      }

      const sweepAngle = shotIdx === 0 ? -8 : shotIdx === 1 ? 0 : shotIdx === 2 ? 7 : 0

      result.push({
        index: i,
        at: line.at,
        endAt: nextAt,
        vocalEndAt,
        rawText: mainText,
        isChorus,
        isAdlibLine: fullAdlib,
        isInstrumental,
        impactIdx,
        flatWords: timedWords,
        clusters: buildClusters(timedWords, layout === 'stacked'),
        adlibs,
        layout,
        ghostWord,
        pose,
        shapes: buildLineShapes(pose, i),
        sweepAngle,
      })
    }
    return result
  }

  const preset = $derived(ui.mographPreset)
  const prepared = $derived(prepareLines(lines, player.duration, preset))

  const visibleLines = $derived.by(() => {
    if (!prepared.length) return []
    const cur = active < 0 ? 0 : active
    const from = Math.max(0, cur - 2)
    const to = Math.min(prepared.length - 1, cur + 1)
    return prepared.slice(from, to + 1)
  })

  const activeLine = $derived(active >= 0 && active < prepared.length ? prepared[active] : null)

  // ---- Measure local (x, y) word positions once per line change ------------
  let worldEl: HTMLDivElement | undefined = $state()
  let activeWordCoords: { x: number; y: number }[] = []

  function measureActiveWords(lineIndex: number) {
    if (!worldEl || lineIndex < 0) {
      activeWordCoords = []
      return
    }
    const lineEl = worldEl.querySelector<HTMLElement>(`.world-line[data-li="${lineIndex}"]`)
    if (!lineEl) {
      activeWordCoords = []
      return
    }
    const halfW = lineEl.offsetWidth * 0.5
    const halfH = lineEl.offsetHeight * 0.5
    const slots = lineEl.querySelectorAll<HTMLElement>('.word-slot[data-wi]')
    const coords: { x: number; y: number }[] = []
    for (const s of slots) {
      const wi = Number(s.dataset.wi)
      let lx = s.offsetLeft + s.offsetWidth * 0.5
      let ly = s.offsetTop + s.offsetHeight * 0.5
      let p = s.offsetParent as HTMLElement | null
      while (p && p !== lineEl) {
        lx += p.offsetLeft
        ly += p.offsetTop
        p = p.offsetParent as HTMLElement | null
      }
      coords[wi] = { x: lx - halfW, y: ly - halfH }
    }
    activeWordCoords = coords
  }

  $effect(() => {
    const idx = active
    void prepared
    void fullscreen
    activeWordCoords = []
    if (idx < 0) return
    const id = requestAnimationFrame(() => measureActiveWords(idx))
    return () => cancelAnimationFrame(id)
  })

  // ---- Live RAF Sync: High-Precision Clock + Safe-Zone Spring Camera -------
  let songTime = $state(0)
  let cameraRigTransform = $state('translate3d(0px, 0px, 0px) rotateZ(0deg) scale3d(1, 1, 1)')
  let worldTransform = $state('rotateZ(0deg) rotateY(0deg) rotateX(0deg) translate3d(0px, 0px, 0px)')
  let dustTransform = $state('translate3d(0px, 0px, 0px)')
  let stageBlur = $state(0)
  let shapePulse = $state(0)
  let bgPulse = $state(0)
  let glitchFlash = $state(0)

  const reducedMotion =
    typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

  const cam = {
    x: 0, vx: 0,
    y: 0, vy: 0,
    z: 0, vz: 0,
    rx: 0, vrx: 0,
    ry: 0, vry: 0,
    rz: 0, vrz: 0,
    scale: 1, vscale: 0,
    fx: 0, vfx: 0,
    fy: 0, vfy: 0,
    ory: 0, vory: 0,
    orz: 0, vorz: 0,
    punch: 0,
    shake: 0,
    shakePhase: 0,
    pulse: 0,
    bgPulse: 0,
    blur: 0,
    glitch: 0,
    initialized: false,
    lastActive: -999,
    lastWordIdx: -1,
  }

  function stepCritSpring(
    pos: number,
    vel: number,
    target: number,
    stiffness: number,
    zeta: number,
    dt: number,
  ): [number, number] {
    const damping = 2 * Math.sqrt(stiffness) * zeta
    const subSteps = dt > 0.02 ? 2 : 1
    const h = dt / subSteps
    let p = pos
    let v = vel
    for (let s = 0; s < subSteps; s++) {
      const a = (target - p) * stiffness - v * damping
      v += a * h
      p += v * h
    }
    return [p, v]
  }

  $effect(() => {
    void lines
    void preset
    cam.initialized = false
    cam.lastActive = -999
    cam.lastWordIdx = -1
    cam.punch = 0
    cam.shake = 0
    cam.pulse = 0
    cam.bgPulse = 0
    cam.blur = 0
    cam.glitch = 0
    shapePulse = 0
    bgPulse = 0
    stageBlur = 0
    glitchFlash = 0
  })

  $effect(() => {
    if (visibility.hidden) return
    let raf = 0
    let lastNow = performance.now()
    let floatClock = 0

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now

      const livePos = getLivePlaybackTime(now) + getLyricOffset(player.current?.id)
      songTime = livePos

      const curIdx = active < 0 ? 0 : active
      const targetLine = prepared[curIdx]

      if (targetLine) {
        const p = targetLine.pose
        const curPreset = preset
        const span = Math.max(0.5, targetLine.endAt - targetLine.at)
        const progress = active < 0 ? 0 : clamp((livePos - targetLine.at) / span, 0, 1)
        const easedProg = 1 - Math.pow(1 - progress, 2)

        // Binary search for active word directly from livePos
        let liveWordIdx = -1
        if (active >= 0) {
          const fw = targetLine.flatWords
          if (fw.length > 0) {
            let lo = 0
            let hi = fw.length - 1
            let ans = 0
            while (lo <= hi) {
              const mid = (lo + hi) >> 1
              if (fw[mid].at <= livePos + WORD_VISUAL_LEAD) {
                ans = mid
                lo = mid + 1
              } else {
                hi = mid - 1
              }
            }
            liveWordIdx = ans
          }
        }

        // Strict viewport-safe word-tracking offsets (never pushes active lyric off edges or into HUD!)
        let targetFx = 0
        let targetFy = 0
        let targetOry = 0
        let targetOrz = 0

        if (liveWordIdx >= 0 && targetLine.flatWords.length > 1) {
          const measured = activeWordCoords[liveWordIdx]
          let wx: number
          let wy: number
          if (measured) {
            wx = clamp(measured.x, -260, 260)
            wy = clamp(measured.y, -110, 110)
          } else {
            const frac = liveWordIdx / Math.max(1, targetLine.flatWords.length - 1) - 0.5
            wx = frac * 200
            wy = 0
          }

          if (curPreset === 'hyper') {
            // Keep Hyper stacked punchlines dead-center horizontally, gentle vertical follow only
            targetFx = 0
            targetFy = clamp(wy * 0.22, -28, 28)
            targetOry = 0
            targetOrz = 0
          } else if (curPreset === 'cinematic' || curPreset === 'editorial') {
            // Subtle dignified horizontal glide, zero erratic tilt
            targetFx = clamp(wx * 0.12, -32, 32)
            targetFy = clamp(wy * 0.08, -14, 14)
            targetOry = curPreset === 'editorial' ? 0 : -clamp(wx / 300, -1, 1) * 2.2
            targetOrz = 0
          } else {
            const rad = (p.rz * Math.PI) / 180
            const cosR = Math.cos(rad)
            const sinR = Math.sin(rad)
            const gainX = fullscreen ? 0.3 : 0.24
            const gainY = fullscreen ? 0.24 : 0.18
            targetFx = clamp((wx * cosR - wy * sinR) * gainX, -88, 88)
            targetFy = clamp((wx * sinR + wy * cosR) * gainY, -40, 40)

            const normX = clamp(wx / 260, -1, 1)
            targetOry = -normX * 6.5
            targetOrz = normX * 1.6
          }
        }

        const tx = p.x + p.driftX * easedProg
        const ty = p.y + p.driftY * easedProg
        const tz = p.z - p.zCreep * easedProg
        const trx = p.rx
        const try_ = p.ry
        const trz = p.rz
        const tscale = p.shotScaleStart + (p.shotScaleEnd - p.shotScaleStart) * easedProg

        if (!cam.initialized || reducedMotion) {
          cam.x = tx; cam.vx = 0
          cam.y = ty; cam.vy = 0
          cam.z = tz; cam.vz = 0
          cam.rx = trx; cam.vrx = 0
          cam.ry = try_; cam.vry = 0
          cam.rz = trz; cam.vrz = 0
          cam.scale = tscale; cam.vscale = 0
          cam.fx = targetFx; cam.vfx = 0
          cam.fy = targetFy; cam.vfy = 0
          cam.ory = targetOry; cam.vory = 0
          cam.orz = targetOrz; cam.vorz = 0
          cam.pulse = 0
          cam.bgPulse = 0
          cam.shake = 0
          cam.blur = 0
          cam.glitch = 0
          cam.initialized = true
          cam.lastActive = active
          cam.lastWordIdx = liveWordIdx
        } else {
          if (active !== cam.lastActive) {
            if (active >= 0) {
              const chorusMult = targetLine.isChorus ? 1.22 : 1.0
              cam.pulse = 1
              cam.bgPulse = targetLine.isChorus ? 1.15 : 0.95
              if (curPreset === 'cinematic' || curPreset === 'editorial') {
                cam.punch = (curPreset === 'editorial' ? 0.018 : 0.014) * chorusMult
                cam.shake = 0
                cam.blur = 0.35
              } else if (curPreset === 'hyper') {
                cam.punch = 0.085 * chorusMult
                cam.shake = targetLine.isAdlibLine ? 0.35 : 1.0
                cam.shakePhase = 0
                cam.blur = 1.9
              } else if (curPreset === 'glitch') {
                cam.punch = 0.055 * chorusMult
                cam.shake = 1.0
                cam.shakePhase = 0
                cam.blur = 1.4
                cam.glitch = 1.0
              } else {
                cam.punch = (p.shot === 'punch' ? 0.06 : 0.042) * chorusMult
                cam.shake = targetLine.isAdlibLine ? 0.2 : p.shot === 'punch' ? 0.78 : 0.52
                cam.shakePhase = 0
                cam.blur = p.shot === 'whip' ? 2.0 : p.shot === 'drop' || p.shot === 'punch' ? 1.5 : 1.0
              }
            }
            cam.lastActive = active
            cam.lastWordIdx = liveWordIdx
          } else if (liveWordIdx !== cam.lastWordIdx) {
            if (liveWordIdx >= 0) {
              cam.pulse = Math.max(cam.pulse, curPreset === 'hyper' ? 0.62 : 0.42)
              cam.bgPulse = Math.max(cam.bgPulse, targetLine.isChorus ? 0.65 : 0.48)
              cam.punch = Math.max(
                cam.punch,
                curPreset === 'cinematic' || curPreset === 'editorial' ? 0.005 : curPreset === 'hyper' ? 0.028 : 0.015,
              )
              if (curPreset === 'glitch') {
                cam.glitch = Math.max(cam.glitch, 0.58)
              }
            }
            cam.lastWordIdx = liveWordIdx
          }

          const kPos = curPreset === 'cinematic' ? 24 : curPreset === 'editorial' ? 34 : curPreset === 'hyper' ? 98 : 76
          const zPos = curPreset === 'cinematic' || curPreset === 'editorial' ? 0.99 : curPreset === 'hyper' ? 0.86 : 0.9
          const kRot = curPreset === 'cinematic' || curPreset === 'editorial' ? 22 : curPreset === 'hyper' ? 88 : 64

          ;[cam.x, cam.vx] = stepCritSpring(cam.x, cam.vx, tx, kPos, zPos, dt)
          ;[cam.y, cam.vy] = stepCritSpring(cam.y, cam.vy, ty, kPos, zPos, dt)
          ;[cam.z, cam.vz] = stepCritSpring(cam.z, cam.vz, tz, kPos * 0.84, 0.92, dt)
          ;[cam.rx, cam.vrx] = stepCritSpring(cam.rx, cam.vrx, trx, kRot, 0.92, dt)
          ;[cam.ry, cam.vry] = stepCritSpring(cam.ry, cam.vry, try_, kRot, 0.92, dt)
          ;[cam.rz, cam.vrz] = stepCritSpring(cam.rz, cam.vrz, trz, kRot, 0.9, dt)
          ;[cam.scale, cam.vscale] = stepCritSpring(cam.scale, cam.vscale, tscale, kPos * 0.66, 0.92, dt)

          const kFollow = curPreset === 'cinematic' ? 20 : 46
          ;[cam.fx, cam.vfx] = stepCritSpring(cam.fx, cam.vfx, targetFx, kFollow, 0.96, dt)
          ;[cam.fy, cam.vfy] = stepCritSpring(cam.fy, cam.vfy, targetFy, kFollow, 0.96, dt)
          ;[cam.ory, cam.vory] = stepCritSpring(cam.ory, cam.vory, targetOry, kFollow * 0.82, 0.96, dt)
          ;[cam.orz, cam.vorz] = stepCritSpring(cam.orz, cam.vorz, targetOrz, kFollow * 0.82, 0.96, dt)

          cam.punch *= Math.exp(-10.5 * dt)
          if (cam.punch < 0.0005) cam.punch = 0

          if (cam.shake > 0) {
            cam.shakePhase += dt
            cam.shake *= Math.exp(-16.0 * dt)
            if (cam.shake < 0.01) cam.shake = 0
          }

          cam.pulse *= Math.exp(-6.2 * dt)
          if (cam.pulse < 0.002) cam.pulse = 0

          cam.bgPulse *= Math.exp(-5.4 * dt)
          if (cam.bgPulse < 0.002) cam.bgPulse = 0

          cam.blur *= Math.exp(-11.5 * dt)
          if (cam.blur < 0.08) cam.blur = 0

          cam.glitch *= Math.exp(-10.5 * dt)
          if (cam.glitch < 0.02) cam.glitch = 0
        }

        if (!player.paused && !player.loading && !player.buffering && !reducedMotion) {
          floatClock += dt
        }
        const floatAmp = curPreset === 'cinematic' ? 0.45 : curPreset === 'editorial' ? 0.32 : curPreset === 'hyper' ? 0.65 : 1.0
        const floatX = reducedMotion ? 0 : (Math.sin(floatClock * 0.78) * 5 + Math.cos(floatClock * 0.34) * 2.5) * floatAmp
        const floatY = reducedMotion ? 0 : Math.cos(floatClock * 0.62) * 4.2 * floatAmp
        const floatRot = reducedMotion || curPreset === 'cinematic' || curPreset === 'editorial' ? 0 : Math.sin(floatClock * 0.48) * 0.55 * floatAmp

        // Glitch uses crisp step-quantized horizontal jitter; others use smooth damped micro-shake
        let shakeX = 0
        let shakeY = 0
        if (!reducedMotion && cam.shake > 0) {
          if (curPreset === 'glitch') {
            const step = Math.round(Math.sin(cam.shakePhase * 92))
            shakeX = step * cam.shake * 13
            shakeY = Math.round(Math.cos(cam.shakePhase * 76)) * cam.shake * 4
          } else {
            shakeX = Math.sin(cam.shakePhase * 68) * cam.shake * 6.5
            shakeY = Math.cos(cam.shakePhase * 84) * cam.shake * 5.0
          }
        }

        // Lift optical vertical center above the bottom Fullscreen HUD so active lyrics never overlap controls
        const safeOffsetY = fullscreen ? -42 : -6
        const totalScale = (cam.scale + cam.punch) * (fullscreen ? 1 : 0.76)
        const s = totalScale.toFixed(4)

        const totalX = cam.x + cam.fx
        const totalY = cam.y + cam.fy
        const totalRy = cam.ry + cam.ory
        const totalRz = cam.rz + cam.orz

        cameraRigTransform = `translate3d(${(floatX + shakeX).toFixed(2)}px, ${(safeOffsetY + floatY + shakeY).toFixed(2)}px, 0px) rotateZ(${floatRot.toFixed(3)}deg) scale3d(${s}, ${s}, ${s})`
        worldTransform = `rotateZ(${(-totalRz).toFixed(3)}deg) rotateY(${(-totalRy).toFixed(3)}deg) rotateX(${(-cam.rx).toFixed(3)}deg) translate3d(${(-totalX).toFixed(2)}px, ${(-totalY).toFixed(2)}px, ${(-cam.z).toFixed(2)}px)`
        dustTransform = `translate3d(${(-floatX * 1.4 - totalRy * 0.9).toFixed(2)}px, ${(-floatY * 1.4 + cam.rx * 0.9).toFixed(2)}px, 0px)`
        stageBlur = reducedMotion ? 0 : cam.blur
        shapePulse = cam.pulse
        bgPulse = cam.bgPulse
        glitchFlash = reducedMotion ? 0 : cam.glitch
      }

      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  })

  const coverUrl = $derived(player.current ? img(player.current.cover ?? player.current.thumb, true) : undefined)
  const sparkSet = $derived(preset === 'hyper' ? HYPER_SPARKS : BURST_SPARKS)

  // Intro & Instrumental Interlude stage state
  const introState = $derived.by(() => {
    if (active >= 0 || !prepared.length || !player.current) return null
    const firstAt = prepared[0].at
    const remaining = Math.max(0, firstAt - songTime)
    const progress = firstAt > 0.2 ? clamp(songTime / firstAt, 0, 1) : 1
    const firstText = !prepared[0].isInstrumental ? prepared[0].rawText : ''
    return { remaining, progress, firstText, showPreview: remaining <= 2.2 && firstText.length > 0 }
  })

  const interludeState = $derived.by(() => {
    if (active < 0 || !activeLine) return null
    const nextLine = prepared[active + 1] ?? null
    const endAt = nextLine ? nextLine.at : activeLine.endAt
    const remaining = Math.max(0, endAt - songTime)

    if (activeLine.isInstrumental) {
      const span = Math.max(0.5, endAt - activeLine.at)
      const progress = clamp((songTime - activeLine.at) / span, 0, 1)
      const nextPreview = nextLine && !nextLine.isInstrumental ? nextLine.rawText : ''
      return {
        progress,
        remaining,
        nextPreview,
        showPreview: remaining <= 2.2 && nextPreview.length > 0,
      }
    }

    const totalGap = endAt - activeLine.at
    const breakStart = activeLine.vocalEndAt + 1.35
    if (totalGap >= 5.5 && songTime >= breakStart && remaining >= 1.2 && nextLine) {
      const breakSpan = Math.max(1, endAt - breakStart)
      const progress = clamp((songTime - breakStart) / breakSpan, 0, 1)
      const nextPreview = !nextLine.isInstrumental ? nextLine.rawText : ''
      return {
        progress,
        remaining,
        nextPreview,
        showPreview: remaining <= 2.2 && nextPreview.length > 0,
      }
    }
    return null
  })

  function linePoseTransform(p: LinePose): string {
    return `translate3d(${p.x}px, ${p.y}px, ${p.z}px) rotateX(${p.rx}deg) rotateY(${p.ry}deg) rotateZ(${p.rz}deg) translate3d(-50%, -50%, 0px)`
  }

  function accentPlaneTransform(p: LinePose, zOffset: number): string {
    return `translate3d(${p.x}px, ${p.y}px, ${p.z + zOffset}px) rotateX(${p.rx}deg) rotateY(${p.ry}deg) rotateZ(${p.rz}deg) translate3d(-50%, -50%, 0px)`
  }

  function shapeWorldTransform(sh: WorldShape): string {
    return `translate3d(${sh.x.toFixed(1)}px, ${sh.y.toFixed(1)}px, ${sh.z.toFixed(1)}px) rotateZ(${sh.rot}deg) translate3d(-50%, -50%, 0px)`
  }

  function shapeImpulseTransform(sh: WorldShape, pulse: number): string {
    if (pulse <= 0.002 || reducedMotion) return 'scale3d(1, 1, 1) rotateZ(0deg)'
    const sc = 1 + pulse * 0.14 * sh.pulseWeight
    const rot = pulse * 10 * sh.spinDir * sh.pulseWeight
    return `scale3d(${sc.toFixed(4)}, ${sc.toFixed(4)}, 1) rotateZ(${rot.toFixed(2)}deg)`
  }
</script>

<div
  class="mograph-viewport preset-{preset}"
  class:fullscreen
  class:stage-hidden={visibility.hidden}
  class:glitching={glitchFlash > 0.12}
  style:--glitch-px="{(2.2 + glitchFlash * 5.2).toFixed(2)}px"
  role="region"
  aria-label="3D Kinetic Typography Lyrics"
>
  <!-- Living Fluid Mesh Gradient + whisper album art texture + reactive pulse -->
  <div class="stage-bg" aria-hidden="true">
    <FluidMeshBg
      palette={player.palette}
      pulse={bgPulse}
      isChorus={activeLine?.isChorus ?? false}
      paused={player.paused || player.loading || player.buffering}
      hidden={visibility.hidden}
      {preset}
      {reducedMotion}
    />
    {#if coverUrl}
      <img
        class="wash"
        src={coverUrl}
        alt=""
        style:opacity={(0.14 + bgPulse * 0.06).toFixed(3)}
        style:transform="scale3d({(1 + bgPulse * 0.032).toFixed(4)}, {(1 + bgPulse * 0.032).toFixed(4)}, 1)"
      />
    {/if}
    <div
      class="pulse-glow"
      style:opacity={(0.06 + bgPulse * (activeLine?.isChorus ? 0.22 : 0.15)).toFixed(3)}
      style:transform="scale3d({(0.95 + bgPulse * 0.14).toFixed(4)}, {(0.95 + bgPulse * 0.14).toFixed(4)}, 1)"
    ></div>
    <div class="wash-scrim"></div>
  </div>

  <!-- Soft faint glowing bokeh / dust particles drifting slowly in parallax -->
  <div class="dust-layer" aria-hidden="true" style:transform={dustTransform}>
    {#each DUST_PARTICLES as p (p.id)}
      <span
        class="dust-orb"
        style:left="{p.left}%"
        style:top="{p.top}%"
        style:width="{p.size}px"
        style:height="{p.size}px"
        style:opacity={p.opacity}
        style:filter="blur({p.blur}px)"
        style:--dx="{p.driftX}px"
        style:--dy="{p.driftY}px"
        style:animation-duration="{p.dur}s"
        style:animation-delay="{p.delay}s"
      ></span>
    {/each}
  </div>

  {#if preset === 'glitch'}
    <div class="scanlines" aria-hidden="true"></div>
  {/if}

  {#if preset === 'cinematic'}
    <!-- True 2.39:1 Anamorphic Cinema Letterbox Bars -->
    <div class="letterbox top" aria-hidden="true"></div>
    <div class="letterbox bottom" aria-hidden="true"></div>
    <!-- Subtle persistent horizontal cinema lens-flare streak behind text -->
    <div class="cinema-ambient-flare" aria-hidden="true" style:opacity={(0.32 + bgPulse * 0.25).toFixed(3)}></div>
  {/if}

  <!-- Dark edge vignette + faint animated film grain -->
  <div class="vignette" aria-hidden="true"></div>
  <div class="grain" aria-hidden="true"></div>

  <!-- True Infinite 3D Perspective Stage -->
  <div class="stage-3d" style:filter={stageBlur > 0.14 ? `blur(${stageBlur.toFixed(2)}px)` : undefined}>
    <div class="camera-rig" style:transform={cameraRigTransform}>
      <div class="world" bind:this={worldEl} style:transform={worldTransform}>
        <!-- 3D Parallax Geometric Shape Layer (suppressed in Cinematic & Editorial for clean framing) -->
        {#if preset !== 'cinematic' && preset !== 'editorial'}
          {#each visibleLines as item (item.index)}
            {@const rel = active < 0 ? (item.index === 0 ? 1 : 2) : item.index - active}
            {@const isActive = rel === 0}
            {#each item.shapes as sh (sh.id)}
              <div
                class="mograph-shape"
                class:near-active={isActive}
                aria-hidden="true"
                style:transform={shapeWorldTransform(sh)}
                style:opacity={isActive ? sh.opacity : sh.opacity * 0.35}
              >
                <div
                  class="shape-impulse"
                  style:transform={shapeImpulseTransform(sh, isActive ? shapePulse : shapePulse * 0.3)}
                >
                  <div
                    class="shape-spin"
                    class:spinning={sh.spinSec > 0 && !player.paused && !player.loading && !player.buffering}
                    class:reverse={sh.spinDir < 0}
                    style:animation-duration={sh.spinSec > 0 ? `${sh.spinSec}s` : undefined}
                  >
                    {#if sh.kind === 'ring-dashed'}
                      <svg width={sh.size} height={sh.size} viewBox="0 0 120 120" fill="none">
                        <circle cx="60" cy="60" r="56" stroke="currentColor" stroke-width="1" stroke-dasharray="6 9" />
                        <circle cx="60" cy="60" r="44" stroke="currentColor" stroke-width="0.7" stroke-opacity="0.5" stroke-dasharray="2 12" />
                      </svg>
                    {:else if sh.kind === 'ring-arc'}
                      <svg width={sh.size} height={sh.size} viewBox="0 0 120 120" fill="none">
                        <path d="M 60 8 A 52 52 0 0 1 112 60" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" />
                        <path d="M 60 112 A 52 52 0 0 1 15 86" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-opacity="0.75" />
                      </svg>
                    {:else if sh.kind === 'crosshair'}
                      <svg width={sh.size} height={sh.size} viewBox="0 0 24 24" fill="none">
                        <path d="M12 2V22M2 12H22" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
                      </svg>
                    {:else if sh.kind === 'diamond'}
                      <svg width={sh.size} height={sh.size} viewBox="0 0 40 40" fill="none">
                        <rect x="8" y="8" width="24" height="24" transform="rotate(45 20 20)" stroke="currentColor" stroke-width="1.35" />
                      </svg>
                    {:else if sh.kind === 'triangle'}
                      <svg width={sh.size} height={sh.size} viewBox="0 0 40 40" fill="none">
                        <polygon points="20,5 35,33 5,33" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round" />
                      </svg>
                    {:else}
                      <div class="accent-slash" style:width="{sh.size}px"></div>
                    {/if}
                  </div>
                </div>
              </div>
            {/each}
          {/each}
        {/if}

        <!-- Oversized subtle background ghost word texture (0.028 opacity, deep Z) -->
        {#if activeLine?.ghostWord && !interludeState && preset !== 'cinematic' && preset !== 'editorial'}
          {#key active}
            <div
              class="ghost-word"
              aria-hidden="true"
              style:transform={accentPlaneTransform(activeLine.pose, -380)}
            >
              <span class="ghost-drift">{activeLine.ghostWord}</span>
            </div>
          {/key}
        {/if}

        <!-- Line-Transition AE Motion Accents -->
        {#if activeLine && !activeLine.isInstrumental && !reducedMotion}
          {#key active}
            <div
              class="transition-accent-anchor"
              aria-hidden="true"
              style:transform={accentPlaneTransform(activeLine.pose, -28)}
            >
              {#if preset === 'cinematic'}
                <div class="anamorphic-flare"></div>
              {:else if preset === 'editorial'}
                <div class="editorial-beam" class:chorus={activeLine.isChorus}></div>
              {:else}
                <div class="shockwave-ring" class:chorus={activeLine.isChorus}></div>
                <div class="accent-sweep-wrap" style:transform="rotate({activeLine.sweepAngle}deg)">
                  <div class="accent-sweep-line" class:chorus={activeLine.isChorus}></div>
                </div>
              {/if}
            </div>
          {/key}
        {/if}

        <!-- 3D Kinetic Typography Lyric Planes -->
        {#each visibleLines as item (item.index)}
          {@const rel = active < 0 ? (item.index === 0 ? 1 : 2) : item.index - active}
          {@const isActive = rel === 0}
          {@const isPast1 = rel === -1}
          {@const isPast2 = rel <= -2}
          {@const isNext = rel >= 1}
          {@const inInterlude = isActive && interludeState !== null}
          {@const impactWord = item.impactIdx >= 0 ? item.flatWords[item.impactIdx] : null}
          {@const impactRevealed = isActive && impactWord !== null && (impactWord.wordIndex === 0 || songTime + WORD_VISUAL_LEAD >= impactWord.at)}
          {#if !item.isInstrumental}
            <div
              class="world-line"
              class:active={isActive && !inInterlude}
              class:in-interlude={inInterlude}
              class:past-1={isPast1}
              class:past-2={isPast2}
              class:next={isNext}
              class:chorus={item.isChorus}
              class:adlib-line={item.isAdlibLine}
              class:stacked={item.layout === 'stacked'}
              class:align-left={item.pose.align === 'left'}
              class:align-right={item.pose.align === 'right'}
              data-li={item.index}
              style:transform={linePoseTransform(item.pose)}
            >
              <div class="line-depth-shift">
                {#if preset === 'glitch' && isActive && !inInterlude}
                  <span class="glitch-tag" aria-hidden="true">
                    // {item.isChorus ? 'CHORUS' : 'SYS_SYNC'}.{String(item.index + 1).padStart(2, '0')} [{fmtTime(item.at)}]
                  </span>
                {:else if preset === 'editorial' && isActive && !inInterlude}
                  <div class="editorial-head" aria-hidden="true">
                    <span class="ed-index">{String(item.index + 1).padStart(2, '0')} / {String(prepared.length).padStart(2, '0')}</span>
                    {#if item.isChorus}
                      <span class="ed-badge">CHORUS</span>
                    {:else if item.isAdlibLine}
                      <span class="ed-badge muted">ECHO</span>
                    {/if}
                  </div>
                  <div class="editorial-rule top" aria-hidden="true"></div>
                {/if}

                {#each item.clusters as cluster, ci (ci)}
                  <div class="cluster">
                    {#each cluster as w (w.wordIndex)}
                      {@const isPast = isPast1 || isPast2}
                      {@const revealed = isActive && (w.wordIndex === 0 || songTime + WORD_VISUAL_LEAD >= w.at)}
                      {@const showDeco = revealed || isPast}
                      {@const recoilLeft = impactRevealed && !isPast && item.impactIdx >= 0 && w.wordIndex === item.impactIdx - 1}
                      {@const recoilRight = impactRevealed && !isPast && item.impactIdx >= 0 && w.wordIndex === item.impactIdx + 1}
                      <span
                        class="word-slot"
                        class:slot-hl={w.deco === 'highlight'}
                        class:slot-brackets={w.deco === 'brackets'}
                        class:recoil-left={recoilLeft}
                        class:recoil-right={recoilRight}
                        data-wi={w.wordIndex}
                      >
                        {#if w.deco === 'highlight'}
                          <span
                            class="hl-bg"
                            class:animate={revealed}
                            class:settled={isPast}
                            aria-hidden="true"
                          ></span>
                        {/if}

                        {#if w.deco === 'brackets'}
                          <span class="bracket left" class:animate={revealed} class:settled={isPast} aria-hidden="true"></span>
                          <span class="bracket right" class:animate={revealed} class:settled={isPast} aria-hidden="true"></span>
                        {/if}

                        {#if w.anim === 'curtain-wipe' && revealed && !isPast && !reducedMotion}
                          <span class="curtain-bar" aria-hidden="true"></span>
                        {/if}

                        <span class="word-clip" class:mask-wrap={w.anim === 'mask' || w.anim === 'char-wave'}>
                          {#if w.anim === 'char-wave'}
                            <span
                              class="word role-{w.role} anim-char-wave"
                              class:past-word={isPast}
                              class:revealed
                              class:glow={isActive && revealed && w.deco !== 'highlight'}
                              class:hl-ink={w.deco === 'highlight' && showDeco}
                              class:serif-accent={preset === 'kinetic' && w.role === 'impact' && (w.deco === 'underline-arc' || w.deco === 'underline-wave' || w.deco === 'underline-double')}
                            >
                              {#each w.chars as ch, k (k)}
                                <span class="ch-mask">
                                  <span
                                    class="ch"
                                    class:revealed
                                    class:past-ch={isPast}
                                    style:animation-delay="{k * 25}ms"
                                  >{ch}</span>
                                </span>
                              {/each}
                            </span>
                          {:else}
                            <span
                              class="word role-{w.role} anim-{w.anim}"
                              class:past-word={isPast}
                              class:revealed
                              class:glow={isActive && revealed && w.deco !== 'highlight'}
                              class:hl-ink={w.deco === 'highlight' && showDeco}
                              class:serif-accent={preset === 'kinetic' && w.role === 'impact' && (w.deco === 'underline-arc' || w.deco === 'underline-wave' || w.deco === 'underline-double')}
                            >
                              {w.text}
                            </span>
                          {/if}
                        </span>

                        {#if w.deco === 'underline-arc' || w.deco === 'underline-wave' || w.deco === 'underline-double'}
                          <svg
                            class="word-ul ul-{w.deco}"
                            class:animate={revealed}
                            class:settled={isPast}
                            viewBox="0 0 100 16"
                            preserveAspectRatio="none"
                            fill="none"
                            aria-hidden="true"
                          >
                            {#if w.deco === 'underline-arc'}
                              <path class="ul-path" pathLength="100" d="M 2 12 Q 50 2 98 11" />
                            {:else if w.deco === 'underline-wave'}
                              <path class="ul-path" pathLength="100" d="M 2 9 Q 12 2 22 9 T 42 9 T 62 9 T 82 9 T 98 8" />
                            {:else}
                              <path class="ul-path" pathLength="100" d="M 2 5.5 Q 50 2.5 98 5.5" />
                              <path class="ul-path ul-path-2" pathLength="100" d="M 10 12.5 Q 52 9.5 92 12" />
                            {/if}
                          </svg>
                        {/if}

                        {#if w.icon}
                          <span
                            class="semantic-badge"
                            class:animate={revealed}
                            class:settled={isPast}
                            style:--icon-color={w.icon.color}
                            aria-hidden="true"
                          >
                            <span class="semantic-float" class:floating={revealed && !player.paused && !player.loading && !player.buffering}>
                              <svg class="semantic-svg" viewBox="0 0 24 24" width="24" height="24">
                                {@html w.icon.svg}
                              </svg>
                            </span>
                          </span>
                        {/if}

                        {#if w.hasBurst && revealed && !isPast && !reducedMotion}
                          <span class="word-burst" aria-hidden="true">
                            {#each sparkSet as sp (sp.id)}
                              <span
                                class="spark"
                                class:diamond={sp.diamond}
                                style:--bx="{sp.bx}px"
                                style:--by="{sp.by}px"
                                style:--sd="{sp.delay}ms"
                                style:--sc={w.icon ? w.icon.color : 'var(--cover-accent, var(--accent))'}
                              ></span>
                            {/each}
                          </span>
                        {/if}
                      </span>
                    {/each}
                  </div>
                {/each}

                {#if item.adlibs.length > 0}
                  <div class="adlib-layer" aria-hidden="true">
                    {#each item.adlibs as ad, ai (ai)}
                      {@const adVisible = (isActive && songTime + WORD_VISUAL_LEAD >= ad.at) || isPast1 || isPast2}
                      <span class="adlib-echo" class:visible={adVisible}>
                        ({ad.text})
                      </span>
                    {/each}
                  </div>
                {/if}

                {#if preset === 'editorial' && isActive && !inInterlude}
                  <div class="editorial-rule bottom" aria-hidden="true"></div>
                {/if}
              </div>
            </div>
          {/if}
        {/each}
      </div>
    </div>
  </div>

  <!-- Editorial Intro Card -->
  {#if introState && player.current}
    <div class="interlude-overlay intro" class:fullscreen aria-hidden="true">
      <span class="il-eyebrow">
        {preset === 'glitch' ? '// INTRO_SEQ' : 'NOW PLAYING · INTRO'}
      </span>
      <span class="il-title">{player.current.title}</span>
      <span class="il-artist">{artistLine(player.current)}</span>
      <div class="il-dots" class:paused={player.paused}>
        <span class="il-dot" class:lit={introState.progress >= 0.12}></span>
        <span class="il-dot" class:lit={introState.progress >= 0.48}></span>
        <span class="il-dot" class:lit={introState.progress >= 0.8}></span>
      </div>
      <div class="il-bar">
        <div class="il-bar-fill" style:width="{(introState.progress * 100).toFixed(1)}%"></div>
      </div>
      {#if introState.showPreview}
        <span class="il-next">{introState.firstText}</span>
      {:else if introState.remaining >= 1.5}
        <span class="il-count">Lyrics in {Math.ceil(introState.remaining)}s</span>
      {/if}
    </div>
  {:else if interludeState}
    <!-- Instrumental Interlude Stage -->
    <div class="interlude-overlay break" class:fullscreen aria-hidden="true">
      <div class="il-dots large" class:paused={player.paused}>
        <span class="il-dot" class:lit={interludeState.progress >= 0.15}></span>
        <span class="il-dot" class:lit={interludeState.progress >= 0.5}></span>
        <span class="il-dot" class:lit={interludeState.progress >= 0.82}></span>
      </div>
      {#if interludeState.showPreview}
        <span class="il-next">{interludeState.nextPreview}</span>
      {:else}
        <span class="il-count">{preset === 'glitch' ? '// INSTRUMENTAL' : 'Instrumental'}</span>
      {/if}
    </div>
  {/if}

  <span class="source-tag" aria-hidden="true">{source}</span>
</div>

<style>
  .mograph-viewport {
    position: relative;
    flex: 1;
    min-height: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #07070a;
    border-radius: 10px;
    user-select: none;
  }

  .mograph-viewport.fullscreen {
    border-radius: 0;
  }

  /* Suspend ambient GPU/CSS animations whenever window is minimized or hidden */
  .mograph-viewport.stage-hidden :global(*) {
    animation-play-state: paused !important;
  }

  /* Ambient album-art wash + reactive background pulse */
  .stage-bg {
    position: absolute;
    inset: -24px;
    z-index: 0;
    pointer-events: none;
    overflow: hidden;
  }

  .wash {
    position: absolute;
    inset: -18%;
    width: 136%;
    height: 136%;
    object-fit: cover;
    filter: blur(82px) saturate(1.4);
    will-change: transform, opacity;
  }

  .pulse-glow {
    position: absolute;
    inset: 8%;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      var(--cover-accent, var(--accent)) 0%,
      color-mix(in srgb, var(--cover-accent, var(--accent)) 22%, transparent) 42%,
      transparent 72%
    );
    will-change: transform, opacity;
  }

  .wash-scrim {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at 50% 48%, rgba(7, 7, 11, 0.28) 0%, rgba(5, 5, 8, 0.78) 100%);
  }

  /* Glitch CRT scanlines */
  .scanlines {
    position: absolute;
    inset: 0;
    z-index: 4;
    pointer-events: none;
    opacity: 0.24;
    background: repeating-linear-gradient(
      to bottom,
      transparent 0px,
      transparent 2px,
      rgba(255, 255, 255, 0.1) 3px,
      rgba(0, 0, 0, 0.35) 4px
    );
  }

  /* True 2.39:1 Anamorphic Cinema Letterbox Framing */
  .letterbox {
    position: absolute;
    left: 0;
    right: 0;
    height: clamp(64px, calc((100vh - (100vw / 2.39)) / 2), 14.5vh);
    z-index: 5;
    background: #020204;
    pointer-events: none;
    animation: lb-in 0.34s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .letterbox.top {
    top: 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    transform-origin: top center;
  }

  .letterbox.bottom {
    bottom: 0;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    transform-origin: bottom center;
  }

  @keyframes lb-in {
    from { transform: scaleY(0); }
    to { transform: scaleY(1); }
  }

  /* Subtle ambient horizontal cinema lens-flare streak behind text */
  .cinema-ambient-flare {
    position: absolute;
    left: 50%;
    top: 46%;
    width: min(86vw, 1180px);
    height: 2px;
    transform: translate(-50%, -50%);
    z-index: 1;
    pointer-events: none;
    background: linear-gradient(
      90deg,
      transparent 0%,
      color-mix(in srgb, var(--cover-accent, var(--accent)) 60%, #67e8f9) 24%,
      rgba(255, 255, 255, 0.9) 50%,
      color-mix(in srgb, var(--cover-accent, var(--accent)) 60%, #67e8f9) 76%,
      transparent 100%
    );
    box-shadow:
      0 0 28px 5px color-mix(in srgb, var(--cover-accent, var(--accent)) 32%, transparent),
      0 0 72px 12px rgba(103, 232, 249, 0.1);
  }

  /* Soft faint glowing bokeh / dust particles */
  .dust-layer {
    position: absolute;
    inset: -28px;
    z-index: 1;
    pointer-events: none;
    overflow: hidden;
    will-change: transform;
  }

  .dust-orb {
    position: absolute;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      var(--cover-accent, var(--accent)) 0%,
      color-mix(in srgb, var(--cover-accent, var(--accent)) 35%, transparent) 48%,
      transparent 74%
    );
    will-change: transform;
    animation: dust-drift linear infinite;
  }

  @keyframes dust-drift {
    0% { transform: translate3d(0, 0, 0) scale(0.92); }
    50% { transform: translate3d(var(--dx, 24px), var(--dy, -40px), 0) scale(1.12); }
    100% { transform: translate3d(0, 0, 0) scale(0.92); }
  }

  .vignette {
    position: absolute;
    inset: 0;
    z-index: 3;
    pointer-events: none;
    background: radial-gradient(ellipse at center, transparent 42%, rgba(4, 4, 7, 0.82) 100%);
  }

  .grain {
    position: absolute;
    inset: -32px;
    z-index: 4;
    pointer-events: none;
    opacity: 0.04;
    mix-blend-mode: overlay;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    animation: grain-shift 0.36s steps(4) infinite;
  }

  @keyframes grain-shift {
    0% { transform: translate3d(0, 0, 0); }
    25% { transform: translate3d(-12px, 8px, 0); }
    50% { transform: translate3d(10px, -10px, 0); }
    75% { transform: translate3d(-8px, -12px, 0); }
    100% { transform: translate3d(12px, 6px, 0); }
  }

  /* 3D Perspective Stage */
  .stage-3d {
    position: absolute;
    inset: 0;
    z-index: 2;
    perspective: 1000px;
    perspective-origin: 50% 46%;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .camera-rig,
  .world {
    position: relative;
    width: 0;
    height: 0;
    transform-style: preserve-3d;
    will-change: transform;
  }

  /* Giant ultra-subtle background ghost word texture (0.028 opacity) */
  .ghost-word {
    position: absolute;
    left: 0;
    top: 0;
    pointer-events: none;
    white-space: nowrap;
    font-size: clamp(210px, 25vw, 360px);
    font-weight: 900;
    letter-spacing: 0.08em;
    color: #ffffff;
    opacity: 0.028;
    transform-style: preserve-3d;
  }

  .ghost-drift {
    display: inline-block;
    animation: ghost-float 5.5s ease-out forwards;
  }

  @keyframes ghost-float {
    from { transform: translate3d(-24px, 0, 0) scale(0.96); }
    to { transform: translate3d(28px, -10px, 0) scale(1.06); }
  }

  /* 3D Parallax Geometric Shape Primitives */
  .mograph-shape {
    position: absolute;
    left: 0;
    top: 0;
    pointer-events: none;
    color: var(--cover-accent, var(--accent));
    transform-style: preserve-3d;
    will-change: transform, opacity;
    transition: opacity 0.6s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .shape-impulse,
  .shape-spin {
    will-change: transform;
  }

  .shape-spin {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .shape-spin.spinning {
    animation: shape-rotate linear infinite;
  }

  .shape-spin.spinning.reverse {
    animation-direction: reverse;
  }

  @keyframes shape-rotate {
    from { transform: rotateZ(0deg); }
    to { transform: rotateZ(360deg); }
  }

  .accent-slash {
    height: 1.5px;
    border-radius: 999px;
    background: linear-gradient(90deg, transparent 0%, currentColor 35%, currentColor 65%, transparent 100%);
  }

  /* Line-Transition AE Motion Accents */
  .transition-accent-anchor {
    position: absolute;
    left: 0;
    top: 0;
    width: 0;
    height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    transform-style: preserve-3d;
  }

  .shockwave-ring {
    position: absolute;
    width: clamp(220px, 34vw, 420px);
    height: clamp(220px, 34vw, 420px);
    border-radius: 50%;
    border: 1.5px solid var(--cover-accent, var(--accent));
    will-change: transform, opacity;
    animation: ae-shockwave 0.62s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  @keyframes ae-shockwave {
    0% { opacity: 0.36; transform: scale3d(0.32, 0.32, 1); }
    100% { opacity: 0; transform: scale3d(2.1, 2.1, 1); }
  }

  .accent-sweep-wrap {
    position: absolute;
    width: clamp(240px, 46vw, 620px);
    height: 2px;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
  }

  .accent-sweep-line {
    width: 100%;
    height: 1.5px;
    border-radius: 999px;
    background: linear-gradient(
      90deg,
      transparent 0%,
      var(--cover-accent, var(--accent)) 28%,
      #ffffff 50%,
      var(--cover-accent, var(--accent)) 72%,
      transparent 100%
    );
    will-change: transform, opacity;
    animation: ae-line-sweep 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  @keyframes ae-line-sweep {
    0% { opacity: 0; transform-origin: left center; transform: scaleX(0); }
    38% { opacity: 0.45; transform-origin: left center; transform: scaleX(1); }
    42% { opacity: 0.42; transform-origin: right center; transform: scaleX(1); }
    100% { opacity: 0; transform-origin: right center; transform: scaleX(0); }
  }

  .shockwave-ring.chorus {
    border-width: 2.2px;
    width: clamp(260px, 40vw, 490px);
    height: clamp(260px, 40vw, 490px);
    box-shadow: 0 0 28px color-mix(in srgb, var(--cover-accent, var(--accent)) 45%, transparent);
  }

  .accent-sweep-line.chorus {
    height: 2.2px;
    box-shadow: 0 0 18px color-mix(in srgb, var(--cover-accent, var(--accent)) 55%, transparent);
  }

  .editorial-beam {
    position: absolute;
    width: min(74vw, 760px);
    height: 1px;
    background: linear-gradient(
      90deg,
      transparent 0%,
      color-mix(in srgb, var(--cover-accent, var(--accent)) 65%, #f5efe6) 50%,
      transparent 100%
    );
    will-change: transform, opacity;
    animation: ae-editorial-beam 0.75s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .editorial-beam.chorus {
    height: 1.5px;
    box-shadow: 0 0 22px 2px color-mix(in srgb, var(--cover-accent, var(--accent)) 45%, transparent);
  }

  @keyframes ae-editorial-beam {
    0% { opacity: 0; transform: scaleX(0.1); }
    35% { opacity: 0.75; transform: scaleX(1); }
    100% { opacity: 0; transform: scaleX(1.18); }
  }

  .anamorphic-flare {
    position: absolute;
    width: min(84vw, 980px);
    height: 3px;
    border-radius: 999px;
    background: linear-gradient(
      90deg,
      transparent 0%,
      color-mix(in srgb, var(--cover-accent, var(--accent)) 75%, #38bdf8) 28%,
      #ffffff 50%,
      color-mix(in srgb, var(--cover-accent, var(--accent)) 75%, #38bdf8) 72%,
      transparent 100%
    );
    box-shadow:
      0 0 26px 4px color-mix(in srgb, var(--cover-accent, var(--accent)) 50%, transparent),
      0 0 60px 10px rgba(255, 255, 255, 0.14);
    will-change: transform, opacity;
    animation: ae-flare 0.95s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  @keyframes ae-flare {
    0% { opacity: 0; transform: scaleX(0.15) scaleY(1.8); }
    25% { opacity: 0.72; transform: scaleX(1.05) scaleY(1); }
    100% { opacity: 0; transform: scaleX(1.35) scaleY(0.5); }
  }

  /* Individual 3D-anchored phrase planes (strictly centered & bounded to safe zone) */
  .world-line {
    position: absolute;
    left: 0;
    top: 0;
    width: max-content;
    max-width: min(80vw, 880px);
    font-size: clamp(30px, 4.1vw, 56px);
    line-height: 1.12;
    letter-spacing: -0.03em;
    color: #ffffff;
    transform-style: preserve-3d;
    backface-visibility: hidden;
    will-change: transform, opacity, filter;
    transition:
      opacity 0.5s cubic-bezier(0.16, 1, 0.3, 1),
      filter 0.5s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .fullscreen .world-line {
    font-size: clamp(38px, 4.9vw, 72px);
    max-width: min(76vw, 1020px);
  }

  /* Clean 3D depth separation so past & upcoming lines NEVER pile behind the active phrase */
  .line-depth-shift {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.2em;
    transform-style: preserve-3d;
    transition: transform 0.55s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .world-line.active {
    opacity: 1;
    filter: blur(0px);
  }

  .world-line.active .line-depth-shift {
    transform: translate3d(0, 0, 0);
  }

  .world-line.in-interlude {
    opacity: 0.12;
    filter: blur(7px);
  }

  .world-line.in-interlude .line-depth-shift {
    transform: translate3d(0, -110px, -140px);
  }

  .world-line.adlib-line {
    font-size: clamp(22px, 2.8vw, 38px);
    font-style: italic;
    letter-spacing: 0.01em;
    color: color-mix(in srgb, var(--cover-accent, var(--accent)) 28%, #f4f4f6);
  }

  .fullscreen .world-line.adlib-line {
    font-size: clamp(26px, 3.2vw, 46px);
  }

  .world-line.chorus .word.glow {
    text-shadow:
      0 0 24px color-mix(in srgb, var(--cover-accent, var(--accent)) 56%, transparent),
      0 0 58px color-mix(in srgb, var(--cover-accent, var(--accent)) 28%, transparent);
  }

  .world-line.past-1 {
    opacity: 0.075;
    filter: blur(8px);
  }

  .world-line.past-1 .line-depth-shift {
    transform: translate3d(0, -170px, -210px);
  }

  .world-line.past-2 {
    opacity: 0.02;
    filter: blur(14px);
  }

  .world-line.past-2 .line-depth-shift {
    transform: translate3d(0, -320px, -380px);
  }

  .world-line.next {
    opacity: 0.05;
    filter: blur(10px);
  }

  .world-line.next .line-depth-shift {
    transform: translate3d(0, 175px, -200px);
  }

  .world-line.stacked .line-depth-shift {
    gap: 0.06em;
  }

  .world-line.stacked {
    line-height: 0.96;
    text-transform: uppercase;
  }

  /* ---- DISTINCT PRESET VISUAL IDENTITIES ---- */

  /* 1. GLITCH: Monospace cyber typography + persistent & transition-spiked cyan/red RGB split */
  .preset-glitch .world-line {
    font-family: ui-monospace, 'Cascadia Code', 'JetBrains Mono', SFMono-Regular, Menlo, Consolas, monospace;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    font-size: clamp(26px, 3.6vw, 50px);
  }

  .fullscreen.preset-glitch .world-line {
    font-size: clamp(34px, 4.3vw, 64px);
  }

  .preset-glitch .world-line.active .word:not(.hl-ink) {
    text-shadow:
      calc(var(--glitch-px, 2.2px) * -1) 0 rgba(255, 36, 94, 0.88),
      var(--glitch-px, 2.2px) 0 rgba(0, 240, 255, 0.88);
  }

  .glitch-tag {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.16em;
    color: #00f0ff;
    opacity: 0.85;
    margin-bottom: 6px;
    padding: 2px 8px;
    border: 1px solid rgba(0, 240, 255, 0.35);
    border-radius: 3px;
    background: rgba(5, 8, 14, 0.72);
    text-shadow: -1px 0 rgba(255, 36, 94, 0.75), 1px 0 rgba(0, 240, 255, 0.75);
  }

  /* 2. CINEMATIC: Refined high-contrast serif display, airy light weight, wide 0.14em tracking */
  .preset-cinematic .world-line {
    font-family: 'Georgia', 'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', serif;
    font-size: clamp(26px, 3.4vw, 48px);
    letter-spacing: 0.14em;
    line-height: 1.32;
    text-transform: uppercase;
  }

  .fullscreen.preset-cinematic .world-line {
    font-size: clamp(32px, 3.9vw, 56px);
  }

  .preset-cinematic .word {
    font-weight: 400;
  }

  .preset-cinematic .word.role-minor {
    font-size: 0.88em;
    font-weight: 400;
    color: rgba(244, 244, 246, 0.78);
  }

  .preset-cinematic .word.role-impact {
    font-size: 1.1em;
    font-weight: 600;
    font-style: italic;
    letter-spacing: 0.16em;
  }

  /* 3. HYPER: Ultra-bold condensed uppercase stacked slams, tight negative tracking */
  .preset-hyper .world-line {
    font-family: 'Plus Jakarta Sans Variable', system-ui, sans-serif;
    font-stretch: condensed;
    font-size: clamp(34px, 4.5vw, 64px);
    letter-spacing: -0.045em;
  }

  .fullscreen.preset-hyper .world-line {
    font-size: clamp(42px, 5.3vw, 80px);
    max-width: min(72vw, 900px);
  }

  .preset-hyper .word {
    font-weight: 900;
  }

  /* 4. EDITORIAL: Swiss magazine serif + architectural hairlines + curtain wipes */
  .preset-editorial .world-line {
    font-family: 'Georgia', 'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', serif;
    font-size: clamp(30px, 4vw, 56px);
    letter-spacing: -0.015em;
    line-height: 1.18;
    color: #f6f1e9;
  }

  .fullscreen.preset-editorial .world-line {
    font-size: clamp(38px, 4.8vw, 70px);
    max-width: min(74vw, 960px);
  }

  .preset-editorial .word {
    font-weight: 400;
  }

  .preset-editorial .word.role-minor {
    font-size: 0.86em;
    font-weight: 400;
    color: rgba(246, 241, 233, 0.72);
  }

  .preset-editorial .word.role-impact {
    font-size: 1.16em;
    font-weight: 400;
    font-style: italic;
    letter-spacing: -0.01em;
    color: color-mix(in srgb, var(--cover-accent, var(--accent)) 45%, #fff7eb);
  }

  .editorial-head {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 4px;
    font-family: 'Plus Jakarta Sans Variable', system-ui, sans-serif;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: rgba(246, 241, 233, 0.56);
    animation: ed-meta-in 0.36s cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  .ed-index {
    font-variant-numeric: tabular-nums;
  }

  .ed-badge {
    padding: 2px 7px;
    border-radius: 999px;
    font-size: 9.5px;
    letter-spacing: 0.14em;
    color: #0e0e11;
    background: color-mix(in srgb, var(--cover-accent, var(--accent)) 75%, #f6f1e9);
  }

  .ed-badge.muted {
    color: rgba(246, 241, 233, 0.78);
    background: rgba(246, 241, 233, 0.12);
  }

  .editorial-rule {
    width: min(44vw, 380px);
    height: 1px;
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(246, 241, 233, 0.32) 22%,
      rgba(246, 241, 233, 0.32) 78%,
      transparent 100%
    );
    transform-origin: center center;
    animation: ed-rule-grow 0.45s cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  .editorial-rule.top {
    margin-bottom: 8px;
  }

  .editorial-rule.bottom {
    margin-top: 10px;
    animation-delay: 0.08s;
  }

  @keyframes ed-meta-in {
    from { opacity: 0; transform: translate3d(0, -6px, 0); }
    to { opacity: 1; transform: translate3d(0, 0, 0); }
  }

  @keyframes ed-rule-grow {
    from { opacity: 0; transform: scaleX(0); }
    to { opacity: 1; transform: scaleX(1); }
  }

  .cluster {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: center;
    gap: 0.26em;
    transform-style: preserve-3d;
  }

  .word-slot {
    position: relative;
    display: inline-flex;
    align-items: baseline;
    transform-style: preserve-3d;
    perspective: 600px;
  }

  .word-slot.slot-hl {
    padding: 0 0.26em 0 0.18em;
    margin: 0 -0.02em;
  }

  .word-slot.slot-brackets {
    padding: 0 0.34em 0 0.28em;
  }

  /* Physical neighbor recoil when an impact word lands */
  .word-slot.recoil-left {
    animation: ae-recoil-left 0.28s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .word-slot.recoil-right {
    animation: ae-recoil-right 0.28s cubic-bezier(0.16, 1, 0.3, 1);
  }

  @keyframes ae-recoil-left {
    0% { transform: translate3d(0, 0, 0); }
    32% { transform: translate3d(-6px, 0, 0); }
    100% { transform: translate3d(0, 0, 0); }
  }

  @keyframes ae-recoil-right {
    0% { transform: translate3d(0, 0, 0); }
    32% { transform: translate3d(6px, 0, 0); }
    100% { transform: translate3d(0, 0, 0); }
  }

  /* Leading accent curtain bar for curtain-wipe reveals */
  .curtain-bar {
    position: absolute;
    left: 0;
    top: 4%;
    bottom: 4%;
    width: 3px;
    border-radius: 999px;
    z-index: 4;
    pointer-events: none;
    background: var(--cover-accent, var(--accent));
    box-shadow: 0 0 12px var(--cover-accent, var(--accent));
    will-change: left, opacity, transform;
    animation: ae-curtain-bar 0.32s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  @keyframes ae-curtain-bar {
    0% { left: 0%; opacity: 0.95; transform: scaleY(0.45); }
    30% { opacity: 1; transform: scaleY(1); }
    85% { left: 100%; opacity: 0.85; transform: scaleY(0.9); }
    100% { left: 104%; opacity: 0; transform: scaleY(0.2); }
  }

  .word-clip {
    position: relative;
    z-index: 2;
    display: inline-block;
    transform-style: preserve-3d;
  }

  /* Extra right padding prevents italic glyph overhang (e.g. 'd', 'H') from ever clipping */
  .word-clip.mask-wrap {
    overflow: hidden;
    padding: 0.12em 0.22em 0.18em 0.08em;
    margin: -0.12em -0.22em -0.18em -0.08em;
  }

  .word {
    display: inline-block;
    font-weight: 800;
    opacity: 0;
    will-change: transform, opacity, filter;
    transition: color 0.18s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .word.anim-char-wave {
    opacity: 1;
    display: inline-flex;
  }

  .ch-mask {
    display: inline-block;
    overflow: hidden;
    padding: 0.12em 0.18em 0.16em 0.04em;
    margin: -0.12em -0.18em -0.16em -0.04em;
  }

  .ch {
    display: inline-block;
    opacity: 0;
    transform: translate3d(0, 108%, 0);
    will-change: transform, opacity;
  }

  .ch.past-ch {
    opacity: 1;
    transform: none;
  }

  .ch.revealed {
    animation: ae-char-rise 0.18s cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  @keyframes ae-char-rise {
    0% { opacity: 0; transform: translate3d(0, 105%, 0); }
    35% { opacity: 1; }
    100% { opacity: 1; transform: translate3d(0, 0, 0); }
  }

  .word.role-minor {
    font-size: 0.8em;
    font-weight: 600;
    color: rgba(244, 244, 246, 0.86);
  }

  .word.role-impact {
    font-size: 1.22em;
    font-weight: 800;
    font-style: italic;
    letter-spacing: -0.035em;
    color: #ffffff;
  }

  .word.serif-accent {
    font-family: 'Georgia', 'Iowan Old Style', 'Palatino Linotype', serif;
    font-weight: 700;
    font-style: italic;
    letter-spacing: -0.015em;
  }

  .word.hl-ink {
    color: #0b0b0f;
    text-shadow: none;
  }

  .word.past-word {
    opacity: 1;
    transform: none;
    filter: none;
  }

  /* Fast, punchy AE kinetic entrances (150ms-170ms to crisp full visibility) */
  .word.revealed.anim-mask {
    animation: ae-mask-up 0.16s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .word.revealed.anim-slam {
    animation: ae-scale-slam 0.15s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .word.revealed.anim-flip {
    transform-origin: center bottom;
    animation: ae-flip-in 0.17s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .word.revealed.anim-glitch-slice {
    animation: ae-glitch-slice 0.16s steps(4, end) forwards;
  }

  .word.revealed.anim-cinematic-wide {
    animation: ae-cinematic-wide 0.38s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  .word.revealed.anim-curtain-wipe {
    animation: ae-curtain-wipe 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  @keyframes ae-curtain-wipe {
    0% {
      opacity: 0.2;
      clip-path: inset(0 100% 0 0);
      transform: translate3d(-10px, 0, 0);
    }
    25% {
      opacity: 1;
    }
    100% {
      opacity: 1;
      clip-path: inset(0 0 0 0);
      transform: translate3d(0, 0, 0);
    }
  }

  @keyframes ae-mask-up {
    0% { opacity: 0; transform: translate3d(0, 72%, 0); }
    30% { opacity: 1; }
    100% { opacity: 1; transform: translate3d(0, 0, 0); }
  }

  @keyframes ae-scale-slam {
    0% { opacity: 0; transform: scale(1.24) translateZ(24px); filter: blur(4px); }
    35% { opacity: 1; }
    75% { filter: blur(0px); }
    100% { opacity: 1; transform: scale(1) translateZ(0px); filter: blur(0px); }
  }

  @keyframes ae-flip-in {
    0% { opacity: 0; transform: rotateX(-55deg) translate3d(0, 14px, 0); filter: blur(2px); }
    35% { opacity: 1; }
    75% { filter: blur(0px); }
    100% { opacity: 1; transform: rotateX(0deg) translate3d(0, 0, 0); filter: blur(0px); }
  }

  @keyframes ae-glitch-slice {
    0% {
      opacity: 0;
      clip-path: inset(0 0 68% 0);
      transform: translate3d(-14px, 0, 0) skewX(-14deg);
    }
    33% {
      opacity: 1;
      clip-path: inset(30% 0 18% 0);
      transform: translate3d(12px, 0, 0) skewX(10deg);
    }
    66% {
      opacity: 1;
      clip-path: inset(6% 0 4% 0);
      transform: translate3d(-5px, 0, 0);
    }
    100% {
      opacity: 1;
      clip-path: inset(0 0 0 0);
      transform: translate3d(0, 0, 0);
    }
  }

  @keyframes ae-cinematic-wide {
    0% {
      opacity: 0;
      letter-spacing: 0.28em;
      transform: translate3d(0, 8px, 0);
    }
    40% {
      opacity: 1;
    }
    100% {
      opacity: 1;
      letter-spacing: 0.14em;
      transform: translate3d(0, 0, 0);
    }
  }

  /* Theme-aware & cover-aware bloom glow (never falls back to mismatched hardcoded coral-red) */
  .word.glow {
    text-shadow:
      0 0 18px color-mix(in srgb, var(--cover-accent, var(--accent)) 42%, transparent),
      0 0 44px color-mix(in srgb, var(--cover-accent, var(--accent)) 20%, transparent);
  }

  .word.role-impact.glow {
    text-shadow:
      0 0 22px color-mix(in srgb, var(--cover-accent, var(--accent)) 58%, transparent),
      0 0 56px color-mix(in srgb, var(--cover-accent, var(--accent)) 28%, transparent);
  }

  /* Highlighter Marker Swipe */
  .hl-bg {
    position: absolute;
    inset: 0.04em -0.04em -0.02em -0.04em;
    z-index: 1;
    pointer-events: none;
    border-radius: 0.14em 0.22em 0.12em 0.2em;
    background: color-mix(in srgb, var(--cover-accent, var(--accent)) 56%, #ffe066 44%);
    box-shadow: 0 4px 24px color-mix(in srgb, var(--cover-accent, var(--accent)) 36%, transparent);
    transform-origin: left center;
    transform: rotate(-1.5deg) skewX(-5deg) scaleX(0);
    opacity: 0;
    will-change: transform, opacity;
  }

  .hl-bg.settled { opacity: 0.94; transform: rotate(-1.5deg) skewX(-5deg) scaleX(1); }
  .hl-bg.animate { animation: ae-hl-swipe 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards; }

  @keyframes ae-hl-swipe {
    0% { opacity: 0.2; transform: rotate(-1.5deg) skewX(-5deg) scaleX(0); }
    20% { opacity: 0.96; }
    100% { opacity: 0.96; transform: rotate(-1.5deg) skewX(-5deg) scaleX(1); }
  }

  /* Animated SVG Underlines */
  .word-ul {
    position: absolute;
    left: -2%;
    bottom: -0.22em;
    width: 104%;
    height: 0.28em;
    z-index: 1;
    pointer-events: none;
    overflow: visible;
    color: var(--cover-accent, var(--accent));
    filter: drop-shadow(0 0 7px color-mix(in srgb, var(--cover-accent, var(--accent)) 72%, transparent));
  }

  .ul-path {
    stroke: currentColor;
    stroke-width: 3.1;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 100;
    stroke-dashoffset: 100;
    opacity: 0;
  }

  .ul-path-2 { stroke-width: 2.1; stroke-opacity: 0.72; }
  .word-ul.settled .ul-path { opacity: 1; stroke-dashoffset: 0; }
  .word-ul.animate .ul-path { animation: ae-ul-draw 0.34s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  .word-ul.animate .ul-path-2 { animation: ae-ul-draw 0.34s cubic-bezier(0.16, 1, 0.3, 1) 0.07s forwards; }

  @keyframes ae-ul-draw {
    0% { opacity: 0; stroke-dashoffset: 100; }
    15% { opacity: 1; }
    100% { opacity: 1; stroke-dashoffset: 0; }
  }

  /* Animated Corner Brackets */
  .bracket {
    position: absolute;
    top: -0.02em;
    bottom: -0.04em;
    width: 0.16em;
    z-index: 3;
    pointer-events: none;
    border-color: var(--cover-accent, var(--accent));
    border-style: solid;
    opacity: 0;
    will-change: transform, opacity;
    filter: drop-shadow(0 0 8px color-mix(in srgb, var(--cover-accent, var(--accent)) 55%, transparent));
  }

  .preset-glitch .bracket {
    border-color: #00f0ff;
    filter: drop-shadow(-2px 0 rgba(255, 36, 94, 0.7)) drop-shadow(2px 0 rgba(0, 240, 255, 0.7));
  }

  .bracket.left {
    left: -0.04em;
    border-width: 2.5px 0 2.5px 2.5px;
    border-radius: 3px 0 0 3px;
    transform: translate3d(-18px, 0, 0) scaleY(0.4);
  }

  .bracket.right {
    right: -0.04em;
    border-width: 2.5px 2.5px 2.5px 0;
    border-radius: 0 3px 3px 0;
    transform: translate3d(18px, 0, 0) scaleY(0.4);
  }

  .bracket.settled { opacity: 0.92; transform: translate3d(0, 0, 0) scaleY(1); }
  .bracket.left.animate { animation: ae-bracket-l 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
  .bracket.right.animate { animation: ae-bracket-r 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards; }

  @keyframes ae-bracket-l {
    0% { opacity: 0; transform: translate3d(-20px, 0, 0) scaleY(0.35); }
    100% { opacity: 0.95; transform: translate3d(0, 0, 0) scaleY(1); }
  }

  @keyframes ae-bracket-r {
    0% { opacity: 0; transform: translate3d(20px, 0, 0) scaleY(0.35); }
    100% { opacity: 0.95; transform: translate3d(0, 0, 0) scaleY(1); }
  }

  /* Semantic Lyric Icon Pop-In */
  .semantic-badge {
    position: absolute;
    top: -0.44em;
    right: -0.42em;
    z-index: 4;
    width: 0.68em;
    height: 0.68em;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    color: var(--icon-color, var(--cover-accent, var(--accent)));
    opacity: 0;
    transform: scale(0) rotate(-25deg);
    transform-origin: center center;
    will-change: transform, opacity;
  }

  .semantic-badge.settled { opacity: 0.9; transform: scale(1) rotate(4deg); }
  .semantic-badge.animate { animation: ae-icon-pop 0.44s cubic-bezier(0.22, 1, 0.36, 1) forwards; }

  @keyframes ae-icon-pop {
    0% { opacity: 0; transform: scale(0) rotate(-25deg); }
    56% { opacity: 1; transform: scale(1.18) rotate(8deg); }
    80% { opacity: 1; transform: scale(0.95) rotate(2deg); }
    100% { opacity: 1; transform: scale(1) rotate(4deg); }
  }

  .semantic-float {
    width: 100%;
    height: 100%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    filter: drop-shadow(0 0 10px color-mix(in srgb, var(--icon-color, var(--accent)) 65%, transparent));
    will-change: transform;
  }

  .semantic-float.floating { animation: ae-icon-float 2.8s ease-in-out 0.45s infinite; }

  @keyframes ae-icon-float {
    0%, 100% { transform: translate3d(0, 0, 0) rotate(0deg); }
    50% { transform: translate3d(0, -4px, 0) rotate(-5deg); }
  }

  .semantic-svg { width: 100%; height: 100%; display: block; }

  /* Micro-Particle Burst Sparkles */
  .word-burst {
    position: absolute;
    left: 50%;
    top: 45%;
    width: 0;
    height: 0;
    z-index: 4;
    pointer-events: none;
  }

  .spark {
    position: absolute;
    left: -3px;
    top: -3px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--sc, var(--cover-accent, var(--accent)));
    box-shadow: 0 0 8px var(--sc, var(--cover-accent, var(--accent)));
    opacity: 0;
    will-change: transform, opacity;
    animation: ae-spark-burst 0.5s cubic-bezier(0.16, 1, 0.3, 1) var(--sd, 0ms) forwards;
  }

  .spark.diamond { border-radius: 1px; width: 5.5px; height: 5.5px; }

  @keyframes ae-spark-burst {
    0% { opacity: 0.95; transform: translate3d(0, 0, 0) rotate(45deg) scale(1.1); }
    70% { opacity: 0.7; }
    100% { opacity: 0; transform: translate3d(var(--bx, 24px), var(--by, -24px), 0) rotate(135deg) scale(0.1); }
  }

  /* Inline Backing Vocal / Ad-Lib Echo Layer */
  .adlib-layer {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    margin-top: 0.16em;
    transform: translate3d(0, 0, -24px);
    transform-style: preserve-3d;
  }

  .adlib-echo {
    font-family: 'Georgia', 'Iowan Old Style', serif;
    font-size: 0.44em;
    font-weight: 500;
    font-style: italic;
    letter-spacing: 0.03em;
    color: color-mix(in srgb, var(--cover-accent, var(--accent)) 42%, rgba(255, 255, 255, 0.88));
    text-shadow: 0 0 18px color-mix(in srgb, var(--cover-accent, var(--accent)) 36%, transparent);
    opacity: 0;
    transform: translate3d(0, 10px, 0) scale(0.94);
    transition:
      opacity 0.36s cubic-bezier(0.16, 1, 0.3, 1),
      transform 0.36s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .adlib-echo.visible {
    opacity: 0.82;
    transform: translate3d(0, 0, 0) scale(1);
  }

  /* Editorial Intro & Instrumental Interlude Overlay */
  .interlude-overlay {
    position: absolute;
    left: 50%;
    top: 46%;
    transform: translate(-50%, -50%);
    z-index: 4;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    max-width: min(76vw, 680px);
    text-align: center;
    pointer-events: none;
    animation: il-fade-in 0.42s cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  .interlude-overlay.fullscreen {
    top: 44%;
  }

  @keyframes il-fade-in {
    from { opacity: 0; transform: translate(-50%, calc(-50% + 10px)); }
    to { opacity: 1; transform: translate(-50%, -50%); }
  }

  .il-eyebrow {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.16em;
    color: var(--cover-accent, var(--accent));
  }

  .il-title {
    font-size: clamp(24px, 3vw, 40px);
    font-weight: 800;
    line-height: 1.15;
    letter-spacing: -0.025em;
    color: rgba(255, 255, 255, 0.94);
    text-shadow: 0 4px 28px rgba(0, 0, 0, 0.45);
  }

  .preset-editorial .il-title,
  .preset-cinematic .il-title {
    font-family: 'Georgia', 'Iowan Old Style', serif;
    font-weight: 500;
    letter-spacing: 0.02em;
  }

  .il-artist {
    font-size: clamp(13px, 1.3vw, 17px);
    font-weight: 600;
    color: rgba(244, 244, 246, 0.65);
  }

  .il-dots {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    margin-top: 6px;
  }

  .il-dots.large {
    gap: 14px;
  }

  .il-dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.24);
    transition: background-color 0.32s ease, transform 0.32s ease, box-shadow 0.32s ease;
    animation: il-dot-breathe 1.6s ease-in-out infinite;
  }

  .il-dots.large .il-dot {
    width: 12px;
    height: 12px;
  }

  .il-dot:nth-child(2) {
    animation-delay: 0.24s;
  }

  .il-dot:nth-child(3) {
    animation-delay: 0.48s;
  }

  .il-dot.lit {
    background: var(--cover-accent, var(--accent));
    box-shadow: 0 0 14px color-mix(in srgb, var(--cover-accent, var(--accent)) 75%, transparent);
    transform: scale(1.18);
  }

  .il-dots.paused .il-dot {
    animation-play-state: paused;
  }

  @keyframes il-dot-breathe {
    0%, 100% { opacity: 0.52; transform: scale(0.88); }
    50% { opacity: 1; transform: scale(1.16); }
  }

  .il-bar {
    width: min(190px, 44vw);
    height: 2.5px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.14);
    overflow: hidden;
    margin-top: 2px;
  }

  .il-bar-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--cover-accent, var(--accent));
    transition: width 0.12s linear;
  }

  .il-count {
    font-size: 11.5px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: rgba(244, 244, 246, 0.46);
    font-variant-numeric: tabular-nums;
  }

  .il-next {
    margin-top: 4px;
    font-size: clamp(14px, 1.5vw, 19px);
    font-weight: 600;
    color: rgba(244, 244, 246, 0.62);
    max-width: 560px;
    animation: il-next-in 0.35s cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  @keyframes il-next-in {
    from { opacity: 0; transform: translate3d(0, 6px, 0); }
    to { opacity: 1; transform: translate3d(0, 0, 0); }
  }

  .source-tag {
    position: absolute;
    right: 16px;
    top: 14px;
    z-index: 6;
    font-size: 11px;
    font-weight: 600;
    color: rgba(244, 244, 246, 0.32);
    pointer-events: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .grain,
    .dust-orb,
    .shape-spin.spinning,
    .shockwave-ring,
    .accent-sweep-line,
    .anamorphic-flare,
    .editorial-beam,
    .editorial-head,
    .editorial-rule,
    .curtain-bar,
    .word-slot.recoil-left,
    .word-slot.recoil-right,
    .il-dot,
    .ghost-drift,
    .semantic-float.floating,
    .spark {
      animation: none;
    }

    .word.revealed.anim-mask,
    .word.revealed.anim-slam,
    .word.revealed.anim-flip,
    .word.revealed.anim-glitch-slice,
    .word.revealed.anim-cinematic-wide,
    .word.revealed.anim-curtain-wipe,
    .ch.revealed {
      animation: none;
      opacity: 1;
      transform: none;
      filter: none;
      clip-path: none;
      letter-spacing: inherit;
    }

    .hl-bg.animate {
      animation: none;
      opacity: 0.94;
      transform: rotate(-1.5deg) skewX(-5deg) scaleX(1);
    }

    .word-ul.animate .ul-path,
    .word-ul.animate .ul-path-2 {
      animation: none;
      opacity: 1;
      stroke-dashoffset: 0;
    }

    .bracket.left.animate,
    .bracket.right.animate {
      animation: none;
      opacity: 0.92;
      transform: none;
    }

    .semantic-badge.animate {
      animation: none;
      opacity: 1;
      transform: scale(1) rotate(4deg);
    }
  }
</style>
