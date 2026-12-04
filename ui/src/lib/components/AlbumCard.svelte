<script lang="ts">
  import { img, type AlbumCard } from '../api'
  import { openAlbum, playAlbum } from '../state.svelte'
  import Icon from './Icon.svelte'

  let {
    album,
    showArtist = false,
    subtitle,
    badge,
    onplay,
    onopen,
  }: {
    album: AlbumCard
    showArtist?: boolean
    subtitle?: string | null
    badge?: string
    onplay?: () => void
    onopen?: () => void
  } = $props()

  const meta = $derived(
    subtitle !== undefined
      ? subtitle
      : [
          showArtist ? album.artists.map((a) => a.name).join(', ') : null,
          album.year ? String(album.year) : null,
          !showArtist && album.kind !== 'Album' ? album.kind : null,
        ]
          .filter(Boolean)
          .join(' · '),
  )

  const pill = $derived(
    badge ??
      (album.kind === 'Playlist' && /mix/i.test(album.title) ? 'Mix' : album.kind || 'Album'),
  )
</script>

<div class="card">
  <div class="artwrap">
    {#if album.thumb}
      <img class="cover art" src={img(album.thumb)} alt="" loading="lazy" decoding="async" />
    {:else}
      <div class="cover art"></div>
    {/if}
    <span class="tag">{pill}</span>
    <button
      class="play"
      aria-label={`Play ${album.title}`}
      title="Play"
      onclick={() => (onplay ? onplay() : playAlbum(album.id))}
    >
      <Icon name="play" size={16} />
    </button>
  </div>
  <button class="open ellipsis" onclick={() => (onopen ? onopen() : openAlbum(album.id))}>
    {album.title}
  </button>
  {#if meta}<span class="meta ellipsis">{meta}</span>{/if}
</div>

<style>
  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    padding: 10px;
    border-radius: 10px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    transition:
      background-color 0.16s var(--ease-out),
      border-color 0.16s var(--ease-out);
  }

  .card:hover {
    background: var(--bg-elevated);
    border-color: var(--border-strong);
  }

  .artwrap {
    position: relative;
    border-radius: 7px;
    overflow: hidden;
    aspect-ratio: 1;
    background: var(--bg-elevated);
  }

  .art {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: transform 0.32s var(--ease-out);
  }

  .card:hover .art {
    transform: scale(1.03);
  }

  .tag {
    position: absolute;
    top: 8px;
    left: 8px;
    padding: 2px 7px;
    border-radius: 5px;
    font-size: 10.5px;
    font-weight: 700;
    background: rgba(14, 14, 17, 0.78);
    color: #f4f4f6;
    border: 1px solid rgba(255, 255, 255, 0.1);
    pointer-events: none;
  }

  .open {
    padding: 0;
    margin-top: 2px;
    text-align: left;
    font: inherit;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .open::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 10px;
  }

  .open:focus-visible {
    outline: none;
  }

  .open:focus-visible::after {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }

  .meta {
    color: var(--text-muted);
    font-size: 12px;
    margin-top: -2px;
  }

  .play {
    position: absolute;
    right: 8px;
    bottom: 8px;
    z-index: 2;
    width: 36px;
    height: 36px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--accent);
    color: var(--on-accent);
    opacity: 0;
    transform: translateY(4px);
    transition:
      opacity 0.16s var(--ease-out),
      transform 0.18s var(--ease-out);
  }

  .card:hover .play,
  .play:focus-visible {
    opacity: 1;
    transform: translateY(0);
  }

  .play:active {
    transform: scale(0.94);
  }
</style>
