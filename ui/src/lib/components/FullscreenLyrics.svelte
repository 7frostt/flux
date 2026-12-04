<script lang="ts">
  import { fade } from 'svelte/transition'
  import { api, artistLine, fmtTime, img } from '../api'
  import {
    adjustLyricOffset,
    formatLyricOffset,
    getLivePlaybackTime,
    getLyricOffset,
    lyricDebug,
    lyricVersions,
    player,
    resetLyricOffset,
    setLyricsFullscreen,
    setLyricsStyle,
    setMographPreset,
    stepLyricVersion,
    ui,
    visibility,
    type LyricsStyle,
    type MographPreset,
  } from '../state.svelte'
  import Icon from './Icon.svelte'
  import Lyrics from './Lyrics.svelte'
  import Progress from './Progress.svelte'

  const styles: { id: LyricsStyle; label: string }[] = [
    { id: 'karaoke', label: 'Karaoke' },
    { id: 'mograph', label: 'Mograph' },
    { id: 'minimal', label: 'Minimal' },
  ]

  const presets: { id: MographPreset; label: string }[] = [
    { id: 'kinetic', label: 'Kinetic' },
    { id: 'glitch', label: 'Glitch' },
    { id: 'cinematic', label: 'Cinematic' },
    { id: 'hyper', label: 'Hyper' },
    { id: 'editorial', label: 'Editorial' },
  ]

  const syncOffset = $derived(getLyricOffset(player.current?.id))

  function nudgeOffset(base: number, e: MouseEvent) {
    const step = e.shiftKey ? Math.sign(base) * 1.0 : base
    adjustLyricOffset(step)
    wakeHud()
  }

  let hudVisible = $state(true)
  let hudHover = $state(false)
  let hideTimer: ReturnType<typeof setTimeout> | undefined
  let debugOpen = $state(false)
  let debugAudioSecs = $state(0)

  function fmtPrecise(secs: number | null): string {
    if (secs == null || !Number.isFinite(secs)) return '--:--.--'
    const s = Math.max(0, secs)
    const mins = Math.floor(s / 60)
    const rem = s - mins * 60
    return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`
  }

  $effect(() => {
    if (!debugOpen || visibility.hidden) return
    let raf = 0
    const tick = (now: number) => {
      debugAudioSecs = getLivePlaybackTime(now)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  })

  function wakeHud() {
    hudVisible = true
    clearTimeout(hideTimer)
    hideTimer = setTimeout(() => {
      if (!hudHover) hudVisible = false
    }, 3000)
  }

  $effect(() => {
    wakeHud()
    return () => clearTimeout(hideTimer)
  })

  function onKey(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null
    if (t?.closest('input, textarea, [contenteditable]')) return
    if (e.key === 'Escape' || e.key.toLowerCase() === 'f') {
      e.preventDefault()
      setLyricsFullscreen(false)
    } else if (e.key === ' ') {
      e.preventDefault()
      api.togglePause()
      wakeHud()
    } else if (e.key.toLowerCase() === 'd' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault()
      debugOpen = !debugOpen
    }
  }
</script>

<svelte:window onkeydown={onKey} />

<div
  class="fs-overlay"
  class:idle={!hudVisible}
  role="dialog"
  aria-modal="true"
  aria-label="Fullscreen lyrics stage"
  tabindex="-1"
  transition:fade={{ duration: 180 }}
  onpointermove={wakeHud}
  onpointerdown={wakeHud}
>
  <div class="stage">
    <Lyrics fullscreen />
  </div>

  <!-- Toggleable Compact Sync Debug Pill (press D) -->
  {#if debugOpen}
    <div class="sync-debug" role="status" aria-label="Lyric sync debug readout">
      <div class="dbg-row">
        <span class="dbg-k">Audio</span>
        <span class="dbg-v">{fmtPrecise(debugAudioSecs)}{player.buffering ? ' (buf)' : player.paused ? ' (paused)' : ''}</span>
      </div>
      <div class="dbg-row">
        <span class="dbg-k">Line</span>
        <span class="dbg-v">{fmtPrecise(lyricDebug.activeLineAt)}</span>
      </div>
      <div class="dbg-row">
        <span class="dbg-k">Offset</span>
        <span class="dbg-v">{formatLyricOffset(syncOffset)}</span>
      </div>
      <div class="dbg-row">
        <span class="dbg-k">Source</span>
        <span class="dbg-v ellipsis">
          {lyricDebug.matchedTitle || player.current?.title || 'None'}
          ({lyricDebug.matchedDuration != null ? fmtTime(lyricDebug.matchedDuration) : '?'} vs {fmtTime(player.duration || player.current?.duration)})
        </span>
      </div>
    </div>
  {/if}

  <!-- Minimal floating HUD that auto-hides after 3 seconds of mouse inactivity -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="hud"
    class:hidden={!hudVisible}
    onmouseenter={() => ((hudHover = true), clearTimeout(hideTimer), (hudVisible = true))}
    onmouseleave={() => ((hudHover = false), wakeHud())}
  >
    <div class="hud-top">
      {#if player.current}
        <div class="track">
          {#if player.current.thumb}
            <img class="cover art" src={img(player.current.thumb)} alt="" width="40" height="40" />
          {:else}
            <div class="cover art"></div>
          {/if}
          <div class="tmeta">
            <span class="ttitle ellipsis">{player.current.title}</span>
            <span class="tartist ellipsis">{artistLine(player.current)}</span>
          </div>
        </div>
      {/if}

      <div class="transport">
        <button class="hbtn" aria-label="Previous" onclick={() => api.previous()} disabled={!player.current}>
          <Icon name="prev" size={17} />
        </button>
        <button class="hplay" aria-label={player.paused ? 'Play' : 'Pause'} onclick={() => api.togglePause()} disabled={!player.current}>
          <Icon name={player.paused ? 'play' : 'pause'} size={17} />
        </button>
        <button class="hbtn" aria-label="Next" onclick={() => api.next()} disabled={!player.current}>
          <Icon name="next" size={17} />
        </button>
      </div>

      <div class="hud-right">
        {#if lyricVersions.count > 1}
          <div class="ver-ctl" role="group" aria-label="Switch lyrics version" title="Switch synced version: {lyricVersions.label}">
            <button
              class="ver-btn"
              aria-label="Previous lyrics version"
              onclick={() => (stepLyricVersion(-1), wakeHud())}
            >
              ‹
            </button>
            <span class="ver-num">{lyricVersions.index + 1}/{lyricVersions.count}</span>
            <button
              class="ver-btn"
              aria-label="Next lyrics version"
              onclick={() => (stepLyricVersion(1), wakeHud())}
            >
              ›
            </button>
          </div>
        {/if}

        <div class="sync-ctl" role="group" aria-label="Lyric sync offset">
          <button
            class="sync-step coarse"
            aria-label="Delay lyrics by 0.5 seconds (Shift for 1.0s)"
            title="Delay -0.5s (Shift+Click for -1.0s)"
            onclick={(e) => nudgeOffset(-0.5, e)}
            disabled={!player.current}
          >
            -0.5
          </button>
          <button
            class="sync-step"
            aria-label="Delay lyrics by 0.1 seconds (Shift for 1.0s)"
            title="Delay -0.1s (Shift+Click for -1.0s)"
            onclick={(e) => nudgeOffset(-0.1, e)}
            disabled={!player.current}
          >
            -0.1
          </button>
          <button
            class="sync-val"
            class:adjusted={Math.abs(syncOffset) >= 0.05}
            aria-label="Reset lyric sync offset"
            title="Sync offset (click to reset to 0.0s)"
            onclick={() => (resetLyricOffset(), wakeHud())}
            disabled={!player.current}
          >
            {formatLyricOffset(syncOffset)}
          </button>
          <button
            class="sync-step"
            aria-label="Advance lyrics by 0.1 seconds (Shift for 1.0s)"
            title="Advance +0.1s (Shift+Click for +1.0s)"
            onclick={(e) => nudgeOffset(0.1, e)}
            disabled={!player.current}
          >
            +0.1
          </button>
          <button
            class="sync-step coarse"
            aria-label="Advance lyrics by 0.5 seconds (Shift for 1.0s)"
            title="Advance +0.5s (Shift+Click for +1.0s)"
            onclick={(e) => nudgeOffset(0.5, e)}
            disabled={!player.current}
          >
            +0.5
          </button>
        </div>

        <div class="seg" role="tablist" aria-label="Lyrics style">
          {#each styles as s (s.id)}
            <button
              role="tab"
              aria-selected={ui.lyricsStyle === s.id}
              class:active={ui.lyricsStyle === s.id}
              onclick={() => setLyricsStyle(s.id)}
            >
              {s.label}
            </button>
          {/each}
        </div>

        <button class="exit" aria-label="Exit fullscreen lyrics" title="Exit fullscreen (Esc)" onclick={() => setLyricsFullscreen(false)}>
          <Icon name="minimize" size={15} />
          <span>Esc</span>
        </button>
      </div>
    </div>

    <div class="hud-scrub">
      <span>{fmtTime(player.position)}</span>
      <Progress tone="np" />
      <span>{fmtTime(player.duration)}</span>
    </div>

    {#if ui.lyricsStyle === 'mograph'}
      <div class="preset-bar" role="tablist" aria-label="Mograph preset">
        <span class="preset-lbl">Preset</span>
        {#each presets as p (p.id)}
          <button
            role="tab"
            aria-selected={ui.mographPreset === p.id}
            class="preset-pill"
            class:active={ui.mographPreset === p.id}
            onclick={() => (setMographPreset(p.id), wakeHud())}
          >
            {p.label}
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .fs-overlay {
    position: fixed;
    inset: 0;
    z-index: 120;
    background: var(--np-bg-2, #09090c);
    color: var(--np-text);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .fs-overlay.idle {
    cursor: none;
  }

  .stage {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .sync-debug {
    position: fixed;
    top: 16px;
    right: 16px;
    z-index: 130;
    max-width: min(360px, calc(100vw - 32px));
    padding: 8px 11px;
    border-radius: 8px;
    background: rgba(10, 10, 14, 0.86);
    border: 1px solid rgba(255, 255, 255, 0.12);
    color: #e4e4e7;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11px;
    line-height: 1.45;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .dbg-row {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
  }

  .dbg-k {
    color: rgba(244, 244, 246, 0.52);
    width: 44px;
    flex: none;
  }

  .dbg-v {
    color: #ffffff;
    min-width: 0;
  }

  .hud {
    position: fixed;
    left: 50%;
    bottom: 24px;
    transform: translate(-50%, 0);
    z-index: 125;
    width: min(980px, calc(100vw - 32px));
    padding: 12px 16px 10px;
    border-radius: 12px;
    background: rgba(14, 14, 17, 0.9);
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: #f4f4f6;
    display: flex;
    flex-direction: column;
    gap: 8px;
    opacity: 1;
    transition:
      opacity 0.28s var(--ease-out),
      transform 0.28s var(--ease-out);
  }

  .hud.hidden {
    opacity: 0;
    transform: translate(-50%, 14px);
    pointer-events: none;
  }

  .hud-top {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 16px;
  }

  .track {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .art {
    width: 40px;
    height: 40px;
    border-radius: 6px;
    flex: none;
    border: 1px solid rgba(255, 255, 255, 0.08);
  }

  .tmeta {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .ttitle {
    font-size: 13.5px;
    font-weight: 700;
    color: #ffffff;
  }

  .tartist {
    font-size: 12px;
    color: rgba(244, 244, 246, 0.65);
  }

  .transport {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .hbtn {
    width: 34px;
    height: 34px;
    border-radius: 7px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #f4f4f6;
  }

  .hbtn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.1);
  }

  .hplay {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--on-accent);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .hplay:hover:not(:disabled) {
    opacity: 0.92;
  }

  .hud-right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .ver-ctl,
  .sync-ctl {
    display: inline-flex;
    align-items: center;
    gap: 1px;
    padding: 2px;
    border-radius: 7px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.08);
    font-variant-numeric: tabular-nums;
  }

  .ver-btn {
    width: 22px;
    height: 26px;
    border-radius: 5px;
    font-size: 14px;
    line-height: 1;
    font-weight: 700;
    color: rgba(244, 244, 246, 0.68);
    transition: background-color 0.14s var(--ease-out), color 0.14s var(--ease-out);
  }

  .ver-btn:hover {
    color: #ffffff;
    background: rgba(255, 255, 255, 0.1);
  }

  .ver-num {
    padding: 0 5px;
    font-size: 11px;
    font-weight: 600;
    color: #f4f4f6;
  }

  .sync-step,
  .sync-val {
    height: 26px;
    padding: 0 6px;
    border-radius: 5px;
    font-size: 11px;
    font-weight: 600;
    color: rgba(244, 244, 246, 0.68);
    transition: background-color 0.14s var(--ease-out), color 0.14s var(--ease-out);
  }

  .sync-step.coarse {
    opacity: 0.78;
  }

  .sync-step:hover:not(:disabled),
  .sync-val:hover:not(:disabled) {
    opacity: 1;
    color: #ffffff;
    background: rgba(255, 255, 255, 0.1);
  }

  .sync-val {
    min-width: 40px;
    text-align: center;
    color: #f4f4f6;
  }

  .sync-val.adjusted {
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 18%, transparent);
  }

  .seg {
    display: inline-flex;
    gap: 2px;
    padding: 3px;
    border-radius: 7px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.08);
  }

  .seg button {
    height: 26px;
    padding: 0 9px;
    border-radius: 5px;
    font-size: 11.5px;
    font-weight: 600;
    color: rgba(244, 244, 246, 0.65);
  }

  .seg button:hover:not(.active) {
    color: #ffffff;
  }

  .seg button.active {
    background: var(--accent);
    color: var(--on-accent);
  }

  .exit {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 10px;
    border-radius: 7px;
    font-size: 12px;
    font-weight: 600;
    color: #f4f4f6;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .exit:hover {
    background: rgba(255, 255, 255, 0.16);
  }

  .hud-scrub {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 11px;
    color: rgba(244, 244, 246, 0.65);
    font-variant-numeric: tabular-nums;
  }

  .preset-bar {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding-top: 6px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }

  .preset-lbl {
    font-size: 10.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: rgba(244, 244, 246, 0.45);
    margin-right: 4px;
  }

  .preset-pill {
    height: 24px;
    padding: 0 10px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    color: rgba(244, 244, 246, 0.68);
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.08);
    transition: background-color 0.14s var(--ease-out), color 0.14s var(--ease-out), border-color 0.14s var(--ease-out);
  }

  .preset-pill:hover:not(.active) {
    color: #ffffff;
    background: rgba(255, 255, 255, 0.1);
  }

  .preset-pill.active {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }

  @media (max-width: 880px) {
    .hud-top {
      grid-template-columns: 1fr auto;
    }

    .hud-right {
      grid-column: 1 / -1;
      justify-content: space-between;
    }
  }
</style>
