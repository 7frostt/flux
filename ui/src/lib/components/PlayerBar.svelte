<script lang="ts">
  import { onDestroy } from 'svelte'
  import { api, artistLine, artistLinks, fmtTime, img } from '../api'
  import { isAudioFxActive } from '../audioFx'
  import { audioFx, layout, openLyrics, openNowPlaying, player, setQuality, toggleLike, toggleMiniPlayer, ui } from '../state.svelte'
  import Icon from './Icon.svelte'
  import ArtistLinks from './ArtistLinks.svelte'
  import Progress from './Progress.svelte'
  import SleepTimer from './SleepTimer.svelte'
  import RepeatButton from './RepeatButton.svelte'
  import ShuffleButton from './ShuffleButton.svelte'

  let dx = $state(0)
  let settling = $state(false)
  let start: { x: number; y: number; t: number } | null = null
  let axis: 'x' | 'y' | null = null
  let swiped = false
  let swipeTimer: ReturnType<typeof setTimeout> | undefined
  onDestroy(() => clearTimeout(swipeTimer))
  function down(e: PointerEvent) {
    if (!layout.phone || e.pointerType === 'mouse' || !player.current) return
    if (e.clientX < 24 || e.clientX > innerWidth - 24) return
    start = { x: e.clientX, y: e.clientY, t: performance.now() }
    axis = null
    swiped = false
  }
  function move(e: PointerEvent) {
    if (!start) return
    const mx = e.clientX - start.x
    const my = e.clientY - start.y
    if (!axis && Math.hypot(mx, my) > 10) {
      axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'
      try {
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      } catch {}
    }
    if (axis === 'x') {
      settling = false
      dx = mx
    }
  }
  function up(e: PointerEvent) {
    if (!start) return
    const mx = e.clientX - start.x
    const my = e.clientY - start.y
    const fast = Math.abs(mx) / Math.max(1, performance.now() - start.t) > 0.5
    const width = (e.currentTarget as HTMLElement).clientWidth
    if (axis) swiped = true
    if (axis === 'x' && (Math.abs(mx) > width * 0.3 || fast)) {
      const dir = Math.sign(mx)
      settling = true
      dx = dir * width
      clearTimeout(swipeTimer)
      swipeTimer = setTimeout(() => {
        const target = dir < 0 ? player.queue[player.index + 1] : player.position > 3 ? player.current : player.queue[player.index - 1]
        if (target) player.current = target
        if (dir < 0) api.next()
        else api.previous()
        settling = false
        dx = -dir * width * 0.25
        requestAnimationFrame(() => requestAnimationFrame(() => ((settling = true), (dx = 0))))
      }, 110)
    } else {
      if (axis === 'y' && my < -40) openNowPlaying()
      settling = true
      dx = 0
    }
    start = null
    axis = null
  }
  function cancel() {
    start = null
    axis = null
    settling = true
    dx = 0
  }
  function click(e: MouseEvent) {
    if (swiped) {
      e.stopPropagation()
      e.preventDefault()
      swiped = false
    }
  }
</script>

<footer
  class="bar"
  class:tinted={ui.nowPlayingOpen}
  aria-label="Player"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={cancel}
  onclickcapture={click}
>
  {#if player.current && player.duration}
    <span class="mini-progress" style:width={`${Math.min(100, (player.position / player.duration) * 100)}%`}></span>
  {/if}
  <div
    class="left"
    class:settling
    style:transform={dx ? `translateX(${dx}px)` : undefined}
    style:opacity={dx ? Math.max(0.2, 1 - Math.abs(dx) / 300) : undefined}
  >
    {#if player.current}
      <div class="np">
        {#if player.current.thumb}
          <img class="cover art" src={img(player.current.thumb)} alt="" width="48" height="48" decoding="async" />
        {:else}
          <div class="cover art"></div>
        {/if}
        <span class="text">
          <button class="open title ellipsis" onclick={openNowPlaying} aria-label={`Open now playing: ${player.current.title}`}>
            {player.current.title}
          </button>
          <span class="sub ellipsis">
            {#if layout.phone}{artistLine(player.current)}{:else}<ArtistLinks artists={artistLinks(player.current)} />{/if}
          </span>
        </span>
      </div>
      <button
        class="icon-btn"
        class:on={player.liked}
        aria-pressed={player.liked}
        aria-label={player.liked ? 'Remove from Liked songs' : 'Add to Liked songs'}
        onclick={toggleLike}
      >
        <Icon name={player.liked ? 'heart' : 'heartOutline'} size={18} />
      </button>
    {:else}
      <span class="idle muted">Nothing playing</span>
    {/if}
  </div>

  <div class="center">
    <div class="controls">
      <ShuffleButton size={16} />
      <button class="icon-btn" aria-label="Previous" onclick={() => api.previous()} disabled={!player.current}>
        <Icon name="prev" size={18} />
      </button>
      <button
        class="play"
        aria-label={player.paused ? 'Play' : 'Pause'}
        onclick={() => api.togglePause()}
        disabled={!player.current}
      >
        {#if player.loading}
          <span class="spinner" aria-hidden="true"></span>
        {:else}
          <Icon name={player.paused ? 'play' : 'pause'} size={18} />
        {/if}
      </button>
      <button class="icon-btn" aria-label="Next" onclick={() => api.next()} disabled={!player.current}>
        <Icon name="next" size={18} />
      </button>
      <RepeatButton size={16} />
    </div>
    <div class="time">
      <span>{fmtTime(player.position)}</span>
      <Progress />
      <span>{fmtTime(player.duration)}</span>
    </div>
  </div>

  <div class="right">
    {#if ui.quality === 'data_saver'}
      <button class="pill" onclick={() => setQuality('auto')} title="Streaming at about 50 kbps. Click to switch back to Auto.">
        <Icon name="leaf" size={13} /><span class="trim">Data saver</span>
      </button>
    {/if}
    <button
      class="icon-btn"
      class:on={ui.nowPlayingOpen && ui.npTab === 'lyrics'}
      aria-label="Lyrics"
      title="Lyrics"
      disabled={!player.current}
      onclick={openLyrics}
    >
      <Icon name="lyrics" size={17} />
    </button>
    <button
      class="icon-btn"
      class:on={ui.audioFxOpen || isAudioFxActive(audioFx)}
      aria-label="Audio FX and Equalizer"
      aria-pressed={ui.audioFxOpen}
      title="Audio FX & Equalizer"
      onclick={() => (ui.audioFxOpen = !ui.audioFxOpen)}
    >
      <Icon name="sliders" size={17} />
    </button>
    <SleepTimer size={17} />
    <button class="icon-btn" aria-label="Up next" title="Now playing & queue" onclick={openNowPlaying}>
      <Icon name="queue" size={17} />
    </button>
    <button
      class="icon-btn"
      class:on={ui.miniPlayer}
      aria-label="Toggle Mini-Player"
      title="Mini-Player (Shift+M)"
      onclick={toggleMiniPlayer}
    >
      <Icon name="pip" size={17} />
    </button>
    <span class="vol-icon" aria-hidden="true"><Icon name="volume" size={17} /></span>
    <input
      class="vol"
      type="range"
      min="0"
      max="100"
      style:--vol="{player.volume}%"
      bind:value={player.volume}
      oninput={() => api.setVolume(player.volume)}
      aria-label="Volume"
    />
  </div>
</footer>

<style>
  .bar {
    display: grid;
    grid-template-columns: minmax(200px, 1fr) minmax(320px, 1.8fr) minmax(220px, 1fr);
    align-items: center;
    gap: 20px;
    padding: 8px 20px;
    background: var(--bg-surface);
    border-top: 1px solid var(--border-subtle);
    transition: background-color 0.25s var(--ease-out), border-color 0.25s var(--ease-out);
  }

  .bar.tinted {
    --text-primary: var(--np-text);
    --text-muted: var(--np-muted);
    --text: var(--np-text);
    --muted: var(--np-muted);
    --border-subtle: color-mix(in srgb, var(--np-text) 12%, transparent);
    --bg-elevated: color-mix(in srgb, var(--np-text) 10%, transparent);
    color: var(--np-text);
    background: var(--np-bg-2, var(--np-bg-2-default));
  }

  .left,
  .right {
    display: flex;
    align-items: center;
    min-width: 0;
  }

  .left {
    gap: 6px;
  }

  .right {
    justify-content: flex-end;
    gap: 2px;
    color: var(--text-muted);
  }

  .idle {
    font-size: 13px;
    font-weight: 500;
  }

  .np {
    flex: 1;
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    padding: 4px;
    margin: -4px;
    border-radius: 8px;
    transition: background-color 0.14s var(--ease-out);
  }

  .np:hover {
    background: var(--bg-elevated);
  }

  .open {
    display: block;
    max-width: 100%;
    padding: 0;
    text-align: left;
    font: inherit;
    color: inherit;
  }

  .open::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 8px;
  }

  .open:focus-visible {
    outline: none;
  }

  .open:focus-visible::after {
    outline: 2px solid var(--accent);
  }

  .art {
    width: 48px;
    height: 48px;
    border-radius: 6px;
    flex: none;
    border: 1px solid var(--border-subtle);
  }

  .text {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .title {
    font-weight: 600;
    font-size: 13.5px;
  }

  .sub {
    color: var(--text-muted);
    font-size: 12px;
  }

  .center {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
  }

  .controls {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .controls .icon-btn {
    color: var(--text-primary);
  }

  .play {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--on-accent);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.12s var(--ease-out), opacity 0.15s var(--ease-out);
  }

  .play:hover:not(:disabled) {
    opacity: 0.92;
  }

  .play:active:not(:disabled) {
    transform: scale(0.94);
  }

  button:disabled {
    opacity: 0.35;
  }

  .time {
    width: 100%;
    max-width: 540px;
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 11px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 9px;
    border-radius: 6px;
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    font-size: 11.5px;
    font-weight: 600;
    color: var(--text-muted);
    margin-right: 4px;
  }

  .pill:hover {
    color: var(--text-primary);
  }

  .vol-icon {
    display: inline-flex;
    align-items: center;
    margin-left: 4px;
  }

  .vol {
    -webkit-appearance: none;
    appearance: none;
    width: 84px;
    height: 16px;
    background: transparent;
    cursor: pointer;
    margin-left: 4px;
  }

  .vol::-webkit-slider-runnable-track {
    height: 3px;
    border-radius: 999px;
    background: linear-gradient(
      to right,
      var(--accent) 0%,
      var(--accent) var(--vol, 100%),
      var(--border-strong) var(--vol, 100%),
      var(--border-strong) 100%
    );
  }

  .vol::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 11px;
    height: 11px;
    margin-top: -4px;
    border-radius: 50%;
    background: var(--text-primary);
  }

  .spinner {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: 2px solid currentColor;
    border-right-color: transparent;
    animation: spin 0.7s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .mini-progress {
    display: none;
  }

  @media (max-width: 640px) {
    .bar {
      position: relative;
      gap: 12px;
      padding: 8px 8px 8px 12px;
      border-top: 1px solid var(--border-subtle);
    }
    .bar.tinted {
      display: none;
    }
    .bar {
      touch-action: none;
    }
    .left.settling {
      transition: transform 0.11s ease-out, opacity 0.11s ease-out;
    }
    .mini-progress {
      display: block;
      position: absolute;
      left: 0;
      top: 0;
      height: 2px;
      background: var(--accent);
      transition: width 1s linear;
    }
    .np :global(.cover) {
      width: 44px;
      height: 44px;
    }
    .controls :global(.icon-btn) {
      display: none;
    }
    .play {
      width: 42px;
      height: 42px;
    }
  }

  @media (max-width: 860px) {
    .bar {
      grid-template-columns: 1fr auto;
    }
    .right {
      display: none;
    }
    .time {
      display: none;
    }
  }
</style>
