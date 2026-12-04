<script lang="ts">
  import type { Palette, Rgb } from '../api'
  import type { MographPreset } from '../state.svelte'

  let {
    palette,
    pulse = 0,
    isChorus = false,
    paused = false,
    hidden = false,
    preset = 'kinetic',
    reducedMotion = false,
  }: {
    palette: Palette | null
    pulse?: number
    isChorus?: boolean
    paused?: boolean
    hidden?: boolean
    preset?: MographPreset
    reducedMotion?: boolean
  } = $props()

  let canvas: HTMLCanvasElement | undefined = $state()

  type Triplet = [number, number, number]

  function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
    r /= 255
    g /= 255
    b /= 255
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const l = (max + min) / 2
    if (max === min) return [0, 0, l]
    const d = max - min
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    let h = 0
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    return [h * 60, s, l]
  }

  function hslToRgb(h: number, s: number, l: number): Triplet {
    const hue = ((h % 360) + 360) % 360
    const sat = Math.max(0, Math.min(1, s))
    const lig = Math.max(0, Math.min(1, l))
    const c = (1 - Math.abs(2 * lig - 1)) * sat
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1))
    const m = lig - c / 2
    let r = 0
    let g = 0
    let b = 0
    if (hue < 60) [r, g, b] = [c, x, 0]
    else if (hue < 120) [r, g, b] = [x, c, 0]
    else if (hue < 180) [r, g, b] = [0, c, x]
    else if (hue < 240) [r, g, b] = [0, x, c]
    else if (hue < 300) [r, g, b] = [x, 0, c]
    else [r, g, b] = [c, 0, x]
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]
  }

  function parseThemeAccent(): Rgb {
    if (typeof document === 'undefined') return { r: 245, g: 158, b: 11 }
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
    const m = raw.match(/^#([0-9a-f]{6})$/i)
    if (m) {
      const hex = m[1]
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
      }
    }
    return { r: 245, g: 158, b: 11 }
  }

  function deriveMeshColors(p: Palette | null, mode: MographPreset): [Triplet, Triplet, Triplet, Triplet, Triplet] {
    const fallback = parseThemeAccent()
    const dom = p ? p.dominant : fallback
    const viv = p ? p.vivid : fallback

    const [dh, ds, dl] = rgbToHsl(dom.r, dom.g, dom.b)
    const [vh, vs, vl] = rgbToHsl(viv.r, viv.g, viv.b)

    if (mode === 'glitch') {
      return [
        [6, 8, 14],
        [0, 170, 200],
        [215, 28, 92],
        hslToRgb(vh, Math.min(0.75, vs + 0.15), 0.34),
        [18, 28, 56],
      ]
    }

    if (mode === 'editorial') {
      const warmSat = Math.min(0.42, Math.max(0.14, ds * 0.65))
      return [
        hslToRgb(dh, warmSat * 0.5, 0.06),
        hslToRgb(dh, warmSat, 0.24),
        hslToRgb(vh + 18, Math.min(0.48, vs * 0.65), 0.28),
        hslToRgb(dh - 22, warmSat * 0.85, 0.18),
        hslToRgb(vh, Math.min(0.38, vs * 0.5), 0.16),
      ]
    }

    const satBoost = mode === 'cinematic' ? 0.72 : mode === 'hyper' ? 1.08 : 0.94
    const ligScale = mode === 'cinematic' ? 0.84 : 1.0

    const base = hslToRgb(dh, Math.min(0.46, ds * 0.7), 0.065)
    const orb1 = hslToRgb(vh, Math.min(0.88, Math.max(0.38, vs * satBoost)), Math.min(0.48, Math.max(0.24, vl * 0.85 * ligScale)))
    const orb2 = hslToRgb(dh, Math.min(0.82, Math.max(0.32, ds * satBoost)), Math.min(0.42, Math.max(0.2, dl * 0.9 * ligScale)))
    const orb3 = hslToRgb(vh + 34, Math.min(0.82, Math.max(0.34, vs * 0.85 * satBoost)), 0.34 * ligScale)
    const orb4 = hslToRgb(dh - 42, Math.min(0.76, Math.max(0.28, ds * 0.8 * satBoost)), 0.26 * ligScale)

    return [base, orb1, orb2, orb3, orb4]
  }

  const ORB_SPECS = [
    { cx: 0.26, cy: 0.34, ax: 0.22, ay: 0.18, fx: 0.23, fy: 0.19, ph: 0.4, r: 0.56, alpha: 0.72 },
    { cx: 0.74, cy: 0.32, ax: 0.2, ay: 0.22, fx: 0.17, fy: 0.25, ph: 2.1, r: 0.52, alpha: 0.65 },
    { cx: 0.48, cy: 0.72, ax: 0.25, ay: 0.16, fx: 0.21, fy: 0.15, ph: 4.0, r: 0.6, alpha: 0.62 },
    { cx: 0.62, cy: 0.44, ax: 0.18, ay: 0.2, fx: 0.29, fy: 0.22, ph: 5.2, r: 0.44, alpha: 0.54 },
  ] as const

  let targetColors = $derived(deriveMeshColors(palette, preset))

  $effect(() => {
    const el = canvas
    if (!el || hidden) return
    const ctx = el.getContext('2d', { alpha: false })
    if (!ctx) return

    const W = 256
    const H = 144
    el.width = W
    el.height = H

    const current: Triplet[] = targetColors.map((c) => [...c] as Triplet)
    let t = 0
    let chorusBlend = isChorus ? 1 : 0
    let lastNow = performance.now()
    let raf = 0

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now

      const target = targetColors
      const colorStep = 1 - Math.exp(-2.8 * dt)
      for (let i = 0; i < 5; i++) {
        current[i][0] += (target[i][0] - current[i][0]) * colorStep
        current[i][1] += (target[i][1] - current[i][1]) * colorStep
        current[i][2] += (target[i][2] - current[i][2]) * colorStep
      }

      const targetChorus = isChorus ? 1 : 0
      chorusBlend += (targetChorus - chorusBlend) * (1 - Math.exp(-3.2 * dt))

      const speed = reducedMotion
        ? 0
        : paused
          ? 0.14
          : preset === 'cinematic'
            ? 0.55
            : preset === 'hyper'
              ? 1.38
              : preset === 'editorial'
                ? 0.62
                : 0.96
      t += dt * (speed + chorusBlend * 0.28)

      // Fill deep matte base
      const [br, bg, bb] = current[0]
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = `rgb(${Math.round(br)}, ${Math.round(bg)}, ${Math.round(bb)})`
      ctx.fillRect(0, 0, W, H)

      // Additive fluid mesh orbs
      ctx.globalCompositeOperation = 'screen'
      const energy = pulse * (preset === 'cinematic' ? 0.12 : 0.24) + chorusBlend * 0.16

      for (let i = 0; i < ORB_SPECS.length; i++) {
        const s = ORB_SPECS[i]
        const [r, g, b] = current[i + 1]
        const x = (s.cx + Math.sin(t * s.fx + s.ph) * s.ax + Math.cos(t * s.fy * 0.6 + i) * 0.05) * W
        const y = (s.cy + Math.cos(t * s.fy + s.ph * 0.7) * s.ay) * H
        const rad = s.r * Math.max(W, H) * (1 + energy * 0.22)
        const alpha = Math.min(0.92, s.alpha + energy * 0.22)

        const grad = ctx.createRadialGradient(x, y, 0, x, y, rad)
        grad.addColorStop(0, `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha.toFixed(3)})`)
        grad.addColorStop(0.55, `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${(alpha * 0.36).toFixed(3)})`)
        grad.addColorStop(1, `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0)`)

        ctx.fillStyle = grad
        ctx.fillRect(0, 0, W, H)
      }

      if (!reducedMotion) {
        raf = requestAnimationFrame(draw)
      }
    }

    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
    }
  })

  // Release canvas backing texture immediately when unmounted
  $effect(() => {
    const el = canvas
    return () => {
      if (el) {
        el.width = 0
        el.height = 0
      }
    }
  })
</script>

<canvas class="fluid-mesh" bind:this={canvas} aria-hidden="true"></canvas>

<style>
  .fluid-mesh {
    position: absolute;
    inset: -12%;
    width: 124%;
    height: 124%;
    display: block;
    filter: blur(34px) saturate(1.18);
    transform: translateZ(0);
    pointer-events: none;
  }
</style>
