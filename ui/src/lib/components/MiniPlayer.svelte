<script lang="ts">
  import { getCurrentWindow } from '@tauri-apps/api/window'
  import { api, artistLine, img, type Lyrics } from '../api'
  import {
    clockState,
    getLivePlaybackTime,
    getLyricOffset,
    getSavedLyricVariant,
    loadLyrics,
    player,
    setMiniPlayer,
    visibility,
  } from '../state.svelte'
  import Icon from './Icon.svelte'

  let lyrics = $state<Lyrics | null>(null)
  let activeText = $state('')

  $effect(() => {
    const t = player.current
    lyrics = null
    activeText = ''
    if (!t) return
    const dur = t.duration && t.duration > 0 ? t.duration : player.duration > 0 ? player.duration : undefined
    loadLyrics(t, dur)
      .then((l) => {
        if (player.current?.id === t.id) lyrics = l
      })
      .catch(() => {})
  })

  const lines = $derived.by(() => {
    const tid = player.current?.id
    const cands = lyrics?.candidates ?? []
    if (tid && cands.length > 0) {
      const idx = Math.min(cands.length - 1, Math.max(0, getSavedLyricVariant(tid)))
      return cands[idx].lines
    }
    return lyrics?.lines ?? null
  })

  $effect(() => {
    const ls = lines
    const offset = getLyricOffset(player.current?.id)
    void clockState.seq
    void player.loading
    void player.buffering
    if (!ls || ls.length === 0) {
      activeText = ''
      return
    }
    const pick = (pos: number) => {
      let lo = 0
      let hi = ls.length - 1
      let ans = -1
      while (lo <= hi) {
        const mid = (lo + hi) >> 1
        if (ls[mid].at <= pos) {
          ans = mid
          lo = mid + 1
        } else hi = mid - 1
      }
      return ans >= 0 ? (ls[ans].text || '♪') : ''
    }
    if (visibility.hidden) return
    if (player.paused || player.loading || player.buffering) {
      activeText = pick(getLivePlaybackTime() + offset)
      return
    }
    let raf = 0
    const tick = (now: number) => {
      const next = pick(getLivePlaybackTime(now) + offset)
      if (next !== activeText) activeText = next
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  })

  const progressPct = $derived(
    player.duration > 0 ? Math.min(100, Math.max(0, (player.position / player.duration) * 100)) : 0,
  )

  function onDragStart(e: PointerEvent) {
    if (e.button !== 0) return
    const el = e.target as HTMLElement | null
    if (el?.closest('button, input, a')) return
    getCurrentWindow().startDragging().catch(() => {})
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="mini-shell" data-tauri-drag-region onpointerdown={onDragStart}>
  <div class="mini-body" data-tauri-drag-region>
    {#if player.current?.thumb}
      <img class="art" src={img(player.current.thumb)} alt="" width="64" height="64" draggable="false" />
    {:else}
      <div class="art empty"></div>
    {/if}

    <div class="meta" data-tauri-drag-region>
      <span class="title ellipsis">{player.current?.title ?? 'Flux'}</span>
      <span class="artist ellipsis">{player.current ? artistLine(player.current) : 'Nothing playing'}</span>
      <span class="lyric ellipsis" class:has={Boolean(activeText)}>
        {activeText || 'Synced lyrics idle'}
      </span>
    </div>

    <div class="actions">
      <button
        class="expand"
        aria-label="Expand to full window"
        title="Return to normal window (Shift+M)"
        onclick={() => setMiniPlayer(false)}
      >
        <Icon name="maximize" size={14} />
      </button>

      <div class="transport">
        <button class="cbtn" aria-label="Previous" onclick={() => api.previous()} disabled={!player.current}>
          <Icon name="prev" size={15} />
        </button>
        <button
          class="cplay"
          aria-label={player.paused ? 'Play' : 'Pause'}
          onclick={() => api.togglePause()}
          disabled={!player.current}
        >
          <Icon name={player.paused ? 'play' : 'pause'} size={15} />
        </button>
        <button class="cbtn" aria-label="Next" onclick={() => api.next()} disabled={!player.current}>
          <Icon name="next" size={15} />
        </button>
      </div>
    </div>
  </div>

  <div class="progress-rail" aria-hidden="true">
    <div class="progress-fill" style:width="{progressPct}%"></div>
  </div>
</div>

<style>
  .mini-shell {
    position: fixed;
    inset: 0;
    z-index: 200;
    background: var(--bg-surface);
    color: var(--text-primary);
    border: 1px solid var(--border-strong);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    user-select: none;
  }

  .mini-body {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 10px 12px 10px 10px;
    cursor: grab;
  }

  .mini-body:active {
    cursor: grabbing;
  }

  .art {
    width: 64px;
    height: 64px;
    border-radius: 8px;
    object-fit: cover;
    flex: none;
    border: 1px solid var(--border-subtle);
    background: var(--bg-elevated);
  }

  .meta {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .title {
    font-size: 13px;
    font-weight: 700;
    color: var(--text-primary);
    line-height: 1.2;
  }

  .artist {
    font-size: 11.5px;
    color: var(--text-muted);
    line-height: 1.2;
  }

  .lyric {
    margin-top: 4px;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--text-muted);
    opacity: 0.65;
    line-height: 1.25;
  }

  .lyric.has {
    color: var(--accent);
    opacity: 1;
  }

  .actions {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    justify-content: space-between;
    align-self: stretch;
  }

  .expand {
    width: 24px;
    height: 24px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
  }

  .expand:hover {
    color: var(--text-primary);
    border-color: var(--border-strong);
  }

  .transport {
    display: flex;
    align-items: center;
    gap: 2px;
  }

  .cbtn {
    width: 26px;
    height: 26px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-primary);
  }

  .cbtn:hover:not(:disabled) {
    background: var(--bg-elevated);
  }

  .cplay {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--accent);
    color: var(--on-accent);
  }

  .cplay:hover:not(:disabled) {
    opacity: 0.92;
  }

  .progress-rail {
    height: 3px;
    flex: none;
    background: var(--bg-elevated);
    width: 100%;
  }

  .progress-fill {
    height: 100%;
    background: var(--accent);
    transition: width 0.12s linear;
  }
</style>
