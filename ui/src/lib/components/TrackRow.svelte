<script lang="ts">
  import { artistLine, artistLinks, fmtTime, img, type Track } from '../api'
  import { hoverCancel, hoverPrefetch, layout, openAddMenu, player, touchPrefetch } from '../state.svelte'
  import Icon from './Icon.svelte'
  import ArtistLinks from './ArtistLinks.svelte'
  import Playing from './Playing.svelte'
  import type { Snippet } from 'svelte'

  let {
    track,
    onplay,
    detail,
    suffix,
    number,
    showDuration = true,
    actions,
  }: {
    track: Track
    onplay: () => void
    detail?: string
    suffix?: string
    number?: number
    showDuration?: boolean
    actions?: Snippet
  } = $props()

  const playing = $derived(player.current?.id === track.id)
</script>

<div
  class="row"
  class:playing
  role="group"
  aria-label={`${track.title} by ${artistLine(track)}`}
  onmouseenter={() => hoverPrefetch(track.id)}
  ontouchstart={() => touchPrefetch(track.id)}
  onmouseleave={hoverCancel}
  oncontextmenu={(e) => openAddMenu([track], e)}
>
  {#if number != null}
    <span class="num">{#if playing}<Playing />{:else}<span aria-hidden="true">{number}</span>{/if}</span>
  {:else}
    <span class="artwrap">
      {#if track.thumb}
        <img class="cover art" src={img(track.thumb)} alt="" loading="lazy" decoding="async" width="40" height="40" />
      {:else}
        <div class="cover art"></div>
      {/if}
      {#if playing}<span class="eqover"><Playing /></span>{/if}
    </span>
  {/if}
  <span class="text">
    <button class="main title ellipsis" onclick={onplay} aria-label={`Play ${track.title} by ${artistLine(track)}`}>
      {track.title}
    </button>
    {#if detail !== ''}
      <span class="sub ellipsis">
        {#if detail != null}{detail}{:else if layout.phone}{artistLine(track)}{suffix ?? ''}{:else}<ArtistLinks artists={artistLinks(track)} />{suffix ?? ''}{/if}
      </span>
    {/if}
  </span>
  <span class="tools">
    <button
      class="tool"
      aria-label={layout.phone ? `More for ${track.title}` : `Add ${track.title} to a playlist`}
      title={layout.phone ? 'More' : 'Add to playlist'}
      onclick={(e) => openAddMenu([track], e)}
    >
      <Icon name={layout.phone ? 'more' : 'plus'} size={16} />
    </button>
    {@render actions?.()}
  </span>
  {#if showDuration}<span class="dur">{fmtTime(track.duration)}</span>{/if}
</div>

<style>
  .row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 12px 6px 8px;
    border-radius: 8px;
    border: 1px solid transparent;
    min-height: 52px;
    content-visibility: auto;
    contain-intrinsic-size: auto 52px;
    transition:
      background-color 0.14s var(--ease-out),
      border-color 0.14s var(--ease-out);
  }

  .row:hover,
  .row:focus-within {
    background: var(--bg-elevated);
  }

  .row.playing {
    background: var(--accent-soft);
    border-color: color-mix(in srgb, var(--accent) 28%, transparent);
  }

  .main {
    display: block;
    max-width: 100%;
    padding: 0;
    text-align: left;
    font: inherit;
    color: inherit;
  }

  .main::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 8px;
  }

  .main:focus-visible {
    outline: none;
  }

  .main:focus-visible::after {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }

  .artwrap {
    position: relative;
    flex: none;
  }

  .eqover {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 6px;
    background: rgba(0, 0, 0, 0.58);
  }

  .eqover :global(.eq) {
    color: var(--accent);
  }

  .num {
    width: 36px;
    flex: none;
    display: flex;
    justify-content: center;
    color: var(--text-muted);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }

  .playing .num {
    color: var(--accent);
    font-weight: 700;
  }

  .art {
    width: 40px;
    height: 40px;
    border-radius: 6px;
    flex: none;
    border: 1px solid var(--border-subtle);
  }

  .text {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
    flex: 1;
  }

  .title {
    font-weight: 600;
    font-size: 13.5px;
  }

  .playing .title {
    color: var(--accent);
  }

  .sub,
  .dur {
    color: var(--text-muted);
    font-size: 12.5px;
  }

  .dur {
    font-variant-numeric: tabular-nums;
    min-width: 36px;
    text-align: right;
  }

  .tools {
    display: flex;
    opacity: 0;
    position: relative;
    z-index: 1;
    transition: opacity 0.14s var(--ease-out);
  }

  .row:hover .tools,
  .row:focus-within .tools {
    opacity: 1;
  }

  .tools :global(.tool) {
    width: 32px;
    height: 32px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
  }

  .tools :global(.tool:hover) {
    color: var(--text-primary);
    background: var(--bg-surface);
  }

  @media (max-width: 640px) {
    .row {
      padding: 6px 8px;
      margin: 0 -8px;
    }
  }

  @media (hover: none) {
    .tools {
      opacity: 1;
    }
  }
</style>
