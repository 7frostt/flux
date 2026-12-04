<script lang="ts">
  import { fmtTime, type Lyrics } from '../api'
  import {
    adjustLyricOffset,
    clockState,
    formatLyricOffset,
    getLivePlaybackTime,
    getLyricOffset,
    getSavedLyricVariant,
    loadLyrics,
    lyricDebug,
    lyricVersions,
    player,
    resetLyricOffset,
    seekPlayback,
    setLyricsFullscreen,
    setLyricsStyle,
    setLyricVersionState,
    stepLyricVersion,
    syncLyricsToLine,
    ui,
    visibility,
    type LyricsStyle,
  } from '../state.svelte'
  import Icon from './Icon.svelte'
  import MographStage from './MographStage.svelte'

  let { fullscreen = false }: { fullscreen?: boolean } = $props()

  let lyrics = $state<Lyrics | null>(null)
  let status = $state<'loading' | 'ready' | 'none' | 'error'>('loading')
  let active = $state(-1)
  let box: HTMLDivElement | undefined = $state()
  let following = $state(true)

  const styles: { id: LyricsStyle; label: string }[] = [
    { id: 'karaoke', label: 'Karaoke' },
    { id: 'mograph', label: 'Mograph' },
    { id: 'minimal', label: 'Minimal' },
  ]

  $effect(() => {
    const t = player.current
    if (!t) return
    lyrics = null
    active = -1
    following = true
    status = 'loading'
    setLyricVersionState(t.id, 0, 0, '')
    const dur = t.duration && t.duration > 0 ? t.duration : player.duration > 0 ? player.duration : undefined
    loadLyrics(t, dur)
      .then((l) => {
        if (player.current?.id !== t.id) return
        lyrics = l
        status = l ? 'ready' : 'none'
      })
      .catch(() => {
        if (player.current?.id === t.id) status = 'error'
      })
  })

  const candidates = $derived(lyrics?.candidates ?? [])
  const variantIdx = $derived.by(() => {
    const tid = player.current?.id
    if (!tid || candidates.length <= 1) return 0
    const saved = lyricVersions.trackId === tid ? lyricVersions.index : getSavedLyricVariant(tid)
    return Math.min(candidates.length - 1, Math.max(0, saved))
  })
  const activeCandidate = $derived(candidates.length > 0 ? candidates[variantIdx] : null)
  const lines = $derived(activeCandidate ? activeCandidate.lines : (lyrics?.lines ?? null))
  const syncOffset = $derived(getLyricOffset(player.current?.id))

  $effect(() => {
    const tid = player.current?.id ?? null
    if (!tid || candidates.length === 0) {
      setLyricVersionState(tid, 0, 0, '')
      lyricDebug.matchedTitle = player.current?.title ?? ''
      lyricDebug.matchedDuration = null
      lyricDebug.source = lyrics?.source ?? ''
      return
    }
    const c = candidates[variantIdx]
    const durStr = c?.duration ? ` (${fmtTime(c.duration)})` : ''
    const label = c ? `${c.track_name || player.current?.title || 'Version'}${durStr}` : ''
    setLyricVersionState(tid, candidates.length, variantIdx, label)
    lyricDebug.matchedTitle = c?.track_name || player.current?.title || ''
    lyricDebug.matchedDuration = c?.duration ?? null
    lyricDebug.source = c?.source || lyrics?.source || 'LRCLIB'
  })

  $effect(() => {
    lyricDebug.activeLineAt = lines && active >= 0 && active < lines.length ? lines[active].at : null
  })

  function nudgeOffset(base: number, e: MouseEvent) {
    const step = e.shiftKey ? Math.sign(base) * 1.0 : base
    adjustLyricOffset(step)
  }

  function handleLineClick(at: number, e: MouseEvent, resetFollow = false) {
    if (e.altKey) {
      e.preventDefault()
      syncLyricsToLine(at)
      return
    }
    if (resetFollow) following = true
    seekPlayback(at)
  }

  /** Inline Lyrics is covered whenever Fullscreen Lyrics is open; suspend it to avoid duplicate RAF/GPU work. */
  const suspended = $derived(visibility.hidden || (!fullscreen && ui.lyricsFullscreen))

  $effect(() => {
    const offset = syncOffset
    // Depend ONLY on discrete clock changes (seek, pause/resume, buffering, track change, visibility)
    // so steady mpv ticks never cancel and restart the 60fps RAF loop.
    void clockState.seq
    void player.loading
    void player.buffering
    void ui.lyricsStyle
    if (!lines) {
      active = -1
      return
    }
    if (suspended) return
    if (player.paused || player.loading || player.buffering) {
      active = indexAt(getLivePlaybackTime() + offset)
      return
    }
    let raf = 0
    const tick = (now: number) => {
      const pos = getLivePlaybackTime(now) + offset
      const i = indexAt(pos)
      if (i !== active) active = i
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  })

  function indexAt(pos: number): number {
    if (!lines) return -1
    let lo = 0,
      hi = lines.length - 1,
      ans = -1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (lines[mid].at <= pos) {
        ans = mid
        lo = mid + 1
      } else hi = mid - 1
    }
    return ans
  }

  $effect(() => {
    const i = active
    void ui.lyricsStyle
    if (i < 0 || !box || !following || ui.lyricsStyle !== 'karaoke') return
    const el = box.querySelector<HTMLElement>(`[data-i="${i}"]`)
    if (!el) return
    const b = box.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    box.scrollTo({ top: box.scrollTop + r.top - b.top - (b.height - r.height) / 2, behavior: 'smooth' })
  })

  function userScrolled() {
    if (lines && ui.lyricsStyle === 'karaoke') following = false
  }

  const currentLine = $derived(lines && active >= 0 ? lines[active] : null)
  const prevLine = $derived(lines && active > 0 ? lines[active - 1] : null)
  const nextLine = $derived(lines ? (active >= 0 ? (lines[active + 1] ?? null) : (lines[0] ?? null)) : null)
</script>

<div class="wrap" class:fullscreen>

  <!-- Inline Lyrics header (style switcher + sync offset + fullscreen button) -->
  {#if !fullscreen}
    <div class="lhead">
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

      <div class="lhead-actions">
        {#if candidates.length > 1}
          <div class="ver-ctl" role="group" aria-label="Switch lyrics version" title="Switch synced version: {lyricVersions.label}">
            <button
              class="ver-btn"
              aria-label="Previous lyrics version"
              onclick={() => stepLyricVersion(-1)}
            >
              ‹
            </button>
            <span class="ver-num">{variantIdx + 1}/{candidates.length}</span>
            <button
              class="ver-btn"
              aria-label="Next lyrics version"
              onclick={() => stepLyricVersion(1)}
            >
              ›
            </button>
          </div>
        {/if}

        {#if lines}
          <div class="sync-ctl" role="group" aria-label="Lyric sync offset">
            <button
              class="sync-step coarse"
              aria-label="Delay lyrics by 0.5 seconds (Shift for 1.0s)"
              title="Delay -0.5s (Shift+Click for -1.0s)"
              onclick={(e) => nudgeOffset(-0.5, e)}
            >
              -0.5
            </button>
            <button
              class="sync-step"
              aria-label="Delay lyrics by 0.1 seconds (Shift for 1.0s)"
              title="Delay -0.1s (Shift+Click for -1.0s)"
              onclick={(e) => nudgeOffset(-0.1, e)}
            >
              -0.1
            </button>
            <button
              class="sync-val"
              class:adjusted={Math.abs(syncOffset) >= 0.05}
              aria-label="Reset lyric sync offset"
              title="Sync offset (click to reset to 0.0s)"
              onclick={() => resetLyricOffset()}
            >
              {formatLyricOffset(syncOffset)}
            </button>
            <button
              class="sync-step"
              aria-label="Advance lyrics by 0.1 seconds (Shift for 1.0s)"
              title="Advance +0.1s (Shift+Click for +1.0s)"
              onclick={(e) => nudgeOffset(0.1, e)}
            >
              +0.1
            </button>
            <button
              class="sync-step coarse"
              aria-label="Advance lyrics by 0.5 seconds (Shift for 1.0s)"
              title="Advance +0.5s (Shift+Click for +1.0s)"
              onclick={(e) => nudgeOffset(0.5, e)}
            >
              +0.5
            </button>
          </div>
        {/if}

        <button
          class="fs-btn"
          aria-label="Enter fullscreen lyrics"
          title="Fullscreen lyrics (F)"
          onclick={() => setLyricsFullscreen(true)}
        >
          <Icon name="maximize" size={15} />
          <span>Fullscreen</span>
        </button>
      </div>
    </div>
  {/if}

  {#if status === 'loading'}
    <div class="lyrics scroll" aria-busy="true">
      <div class="shimmer-lines">
        <span class="skeleton sk-line w70"></span>
        <span class="skeleton sk-line w90"></span>
        <span class="skeleton sk-line w60"></span>
        <span class="skeleton sk-line w85"></span>
        <span class="skeleton sk-line w50"></span>
      </div>
    </div>
  {:else if status === 'error'}
    <div class="center-msg">
      <p class="note">Could not load lyrics. Check your connection and try again.</p>
    </div>
  {:else if status === 'none' || !lyrics}
    <div class="center-msg">
      <p class="note">No lyrics found for this track.</p>
    </div>
  {:else if lines && ui.lyricsStyle === 'minimal'}
    <!-- MINIMAL MODE: centered single-line editorial stage -->
    <div class="minimal-stage" role="region" aria-label="Lyrics">
      <div class="min-inner">
        {#if prevLine}
          <button
            class="min-neighbor prev"
            title="Click to seek, Alt+Click to sync here"
            onclick={(e) => handleLineClick(prevLine.at, e)}
          >
            {prevLine.text || '♪'}
          </button>
        {:else}
          <span class="min-spacer" aria-hidden="true"></span>
        {/if}

        {#key active}
          <div class="min-active">
            {currentLine ? (currentLine.text || '♪') : '♪'}
          </div>
        {/key}

        {#if nextLine}
          <button
            class="min-neighbor next"
            title="Click to seek, Alt+Click to sync here"
            onclick={(e) => handleLineClick(nextLine.at, e)}
          >
            {nextLine.text || '♪'}
          </button>
        {:else}
          <span class="min-spacer" aria-hidden="true"></span>
        {/if}
      </div>
      <p class="min-credit">Lyrics from {lyrics.source}</p>
    </div>
  {:else if lines && ui.lyricsStyle === 'mograph'}
    <!-- MOGRAPH MODE: True After Effects-style 3D Kinetic Typography Stage -->
    {#if fullscreen || !ui.lyricsFullscreen}
      <MographStage {lines} {active} source={lyrics.source} {fullscreen} />
    {:else}
      <div class="center-msg" aria-hidden="true"></div>
    {/if}
  {:else if lines}
    <!-- KARAOKE MODE: classic crisp synced scrolling lyrics -->
    <div
      class="lyrics scroll karaoke-list"
      role="region"
      aria-label="Lyrics"
      bind:this={box}
      onwheel={userScrolled}
      ontouchmove={userScrolled}
    >
      <div class="pad"></div>
      {#each lines as line, i (i)}
        <div class="line-row" class:active={i === active} data-i={i}>
          <button
            class="line"
            class:active={i === active}
            class:past={i < active}
            title="Click to seek, Alt+Click to sync lyrics to this line"
            onclick={(e) => handleLineClick(line.at, e, true)}
          >
            {line.text || '♪'}
          </button>
          <button
            class="line-sync-btn"
            aria-label="Sync lyrics to this line"
            title="Sync lyrics to current audio (Alt+Click)"
            onclick={() => syncLyricsToLine(line.at)}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="7" />
              <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
          </button>
        </div>
      {/each}
      <div class="pad"></div>
      <p class="credit">Lyrics from {lyrics.source}</p>
    </div>
  {:else}
    <!-- Unsynced plain lyrics -->
    <div class="lyrics scroll plain-wrap" role="region" aria-label="Lyrics">
      <p class="plain">{lyrics.plain}</p>
      <p class="credit">Lyrics from {lyrics.source}. These are not time-synced.</p>
    </div>
  {/if}

  {#if !following && lines && active >= 0 && ui.lyricsStyle === 'karaoke'}
    <button class="resync" onclick={() => (following = true)}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M21 12a9 9 0 1 1-2.6-6.4L21 8" />
        <path d="M21 3v5h-5" />
      </svg>
      <span class="trim">Back to now</span>
    </button>
  {/if}
</div>

<style>
  .wrap {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: 10px;
  }

  .wrap.fullscreen {
    border-radius: 0;
    height: 100%;
  }

  /* Inline Header: Style Switcher + Sync Offset + Fullscreen button */
  .lhead {
    position: relative;
    z-index: 3;
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 10px;
    padding: 0 2px 10px;
    border-bottom: 1px solid color-mix(in srgb, var(--np-text) 10%, transparent);
    margin-bottom: 6px;
  }

  .lhead-actions {
    display: inline-flex;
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
    background: color-mix(in srgb, var(--np-text) 7%, transparent);
    border: 1px solid color-mix(in srgb, var(--np-text) 10%, transparent);
    font-variant-numeric: tabular-nums;
  }

  .ver-btn {
    width: 22px;
    height: 26px;
    border-radius: 5px;
    font-size: 14px;
    line-height: 1;
    font-weight: 700;
    color: var(--np-muted);
    transition: background-color 0.14s var(--ease-out), color 0.14s var(--ease-out);
  }

  .ver-btn:hover {
    color: var(--np-text);
    background: color-mix(in srgb, var(--np-text) 10%, transparent);
  }

  .ver-num {
    padding: 0 5px;
    font-size: 11px;
    font-weight: 600;
    color: var(--np-text);
  }

  .sync-step,
  .sync-val {
    height: 26px;
    padding: 0 6px;
    border-radius: 5px;
    font-size: 11px;
    font-weight: 600;
    color: var(--np-muted);
    transition: background-color 0.14s var(--ease-out), color 0.14s var(--ease-out);
  }

  .sync-step.coarse {
    opacity: 0.8;
  }

  .sync-step:hover,
  .sync-val:hover {
    opacity: 1;
    color: var(--np-text);
    background: color-mix(in srgb, var(--np-text) 10%, transparent);
  }

  .sync-val {
    min-width: 40px;
    text-align: center;
    color: var(--np-text);
  }

  .sync-val.adjusted {
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 16%, transparent);
  }

  .seg {
    display: inline-flex;
    gap: 2px;
    padding: 3px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--np-text) 7%, transparent);
    border: 1px solid color-mix(in srgb, var(--np-text) 10%, transparent);
  }

  .seg button {
    height: 28px;
    padding: 0 11px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--np-muted);
    transition: background-color 0.14s var(--ease-out), color 0.14s var(--ease-out);
  }

  .seg button:hover:not(.active) {
    color: var(--np-text);
  }

  .seg button.active {
    background: var(--accent);
    color: var(--on-accent);
  }

  .fs-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 11px;
    border-radius: 7px;
    font-size: 12px;
    font-weight: 600;
    color: var(--np-text);
    background: color-mix(in srgb, var(--np-text) 8%, transparent);
    border: 1px solid color-mix(in srgb, var(--np-text) 12%, transparent);
    transition: background-color 0.14s var(--ease-out);
  }

  .fs-btn:hover {
    background: color-mix(in srgb, var(--np-text) 15%, transparent);
  }

  /* Shared lyrics list */
  .lyrics {
    position: relative;
    z-index: 2;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 0 12px;
    user-select: text;
  }

  .fullscreen .lyrics {
    padding: 0 clamp(24px, 10vw, 160px);
  }

  .pad {
    flex: none;
    height: 36%;
  }

  /* ---- KARAOKE MODE ---- */
  .line-row {
    display: flex;
    align-items: center;
    gap: 6px;
    border-radius: 8px;
    transition: background-color 0.16s var(--ease-out);
  }

  .line-row:hover {
    background: color-mix(in srgb, var(--np-text) 6%, transparent);
  }

  .line {
    flex: 1;
    min-width: 0;
    text-align: left;
    font-size: 24px;
    font-weight: 700;
    line-height: 1.32;
    letter-spacing: -0.015em;
    color: var(--np-muted);
    opacity: 0.48;
    padding: 8px 12px;
    border-radius: 8px;
    transform-origin: left center;
    transition:
      opacity 0.24s var(--ease-out),
      color 0.24s var(--ease-out),
      transform 0.28s var(--ease-out);
  }

  .fullscreen .line {
    font-size: clamp(26px, 3.2vw, 42px);
    padding: 10px 16px;
  }

  .line-row:hover .line {
    opacity: 0.88;
  }

  .line-sync-btn {
    flex: none;
    width: 30px;
    height: 30px;
    margin-right: 6px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--np-muted);
    opacity: 0;
    transition: opacity 0.14s var(--ease-out), color 0.14s var(--ease-out), background-color 0.14s var(--ease-out);
  }

  .line-row:hover .line-sync-btn,
  .line-sync-btn:focus-visible {
    opacity: 0.78;
  }

  .line-sync-btn:hover {
    opacity: 1;
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 16%, transparent);
  }

  .line.past {
    opacity: 0.32;
  }

  .line.active {
    color: var(--np-text);
    opacity: 1;
    transform: scale(1.03);
  }

  /* ---- MINIMAL MODE ---- */
  .minimal-stage {
    position: relative;
    z-index: 2;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 24px clamp(24px, 8vw, 120px);
    text-align: center;
  }

  .min-inner {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 24px;
    max-width: 820px;
    width: 100%;
  }

  .min-active {
    font-size: clamp(24px, 2.8vw, 34px);
    font-weight: 800;
    line-height: 1.28;
    letter-spacing: -0.025em;
    color: var(--np-text);
    animation: min-enter 0.34s var(--ease-out) both;
  }

  .fullscreen .min-active {
    font-size: clamp(32px, 4.4vw, 56px);
  }

  @keyframes min-enter {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .min-neighbor {
    font-size: clamp(14px, 1.4vw, 18px);
    font-weight: 600;
    color: var(--np-muted);
    opacity: 0.38;
    max-width: 680px;
    transition: opacity 0.16s var(--ease-out);
  }

  .min-neighbor:hover {
    opacity: 0.82;
  }

  .min-spacer {
    height: 24px;
  }

  .min-credit {
    position: absolute;
    bottom: 16px;
    font-size: 12px;
    color: var(--np-muted);
    opacity: 0.65;
    margin: 0;
  }

  /* Resync pill */
  .resync {
    position: absolute;
    left: 50%;
    bottom: 16px;
    z-index: 4;
    transform: translateX(-50%);
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 36px;
    padding: 0 14px;
    border-radius: 8px;
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
    font-size: 13px;
  }

  .center-msg {
    position: relative;
    z-index: 2;
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
  }

  .plain-wrap {
    padding-top: 12px;
  }

  .plain {
    white-space: pre-line;
    font-size: 17px;
    line-height: 1.65;
    color: var(--np-text);
    margin: 8px;
  }

  .note,
  .credit {
    color: var(--np-muted);
    font-size: 13px;
    margin: 8px;
  }

  .note {
    font-size: 14.5px;
    text-align: center;
  }

  .shimmer-lines {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 24px 8px;
  }

  .sk-line {
    height: 26px;
    border-radius: 6px;
    display: block;
  }

  .w90 { width: 86%; }
  .w85 { width: 78%; }
  .w70 { width: 64%; }
  .w60 { width: 54%; }
  .w50 { width: 44%; }

  @media (prefers-reduced-motion: reduce) {
    .min-active {
      animation: none;
      opacity: 1;
      transform: none;
    }
  }
</style>
