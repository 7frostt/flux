<script lang="ts">
  import { onMount } from 'svelte'
  import { fade } from 'svelte/transition'
  import { back, copyToastDetails, go, startListening, toggleMiniPlayer, ui } from './lib/state.svelte'
  import Sidebar from './lib/components/Sidebar.svelte'
  import TabBar from './lib/components/TabBar.svelte'
  import TopBar from './lib/components/TopBar.svelte'
  import PlayerBar from './lib/components/PlayerBar.svelte'
  import FullscreenLyrics from './lib/components/FullscreenLyrics.svelte'
  import MiniPlayer from './lib/components/MiniPlayer.svelte'
  import Home from './lib/views/Home.svelte'
  import Search from './lib/views/Search.svelte'
  import Library from './lib/views/Library.svelte'
  import Settings from './lib/views/Settings.svelte'
  import NowPlaying from './lib/views/NowPlaying.svelte'
  import PlaylistView from './lib/views/PlaylistView.svelte'
  import ArtistView from './lib/views/ArtistView.svelte'
  import AlbumView from './lib/views/AlbumView.svelte'
  import AddMenu from './lib/components/AddMenu.svelte'
  import AudioFxDrawer from './lib/components/AudioFxDrawer.svelte'

  onMount(() => {
    return startListening()
  })

  const motion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1
  const viewKey = $derived(
    `${ui.view}:${ui.view === 'library' ? ui.libraryTab : ''}:${ui.view === 'playlist' ? (ui.playlistId ?? '') : ''}:${ui.view === 'artist' ? (ui.artistId ?? '') : ''}:${ui.view === 'album' ? (ui.albumId ?? '') : ''}`,
  )

  function keys(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null
    const typing = Boolean(t?.closest('input, textarea, [contenteditable]'))
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      go('search')
    }
    if (e.altKey && e.key === 'ArrowLeft') {
      e.preventDefault()
      back()
    }
    if (!typing && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'm') {
      e.preventDefault()
      toggleMiniPlayer()
    }
  }
  function contextMenu(e: MouseEvent) {
    const t = e.target as HTMLElement | null
    if (t?.closest('input, textarea, [contenteditable]')) return
    if (window.getSelection()?.toString()) return
    e.preventDefault()
  }
  function mouse(e: MouseEvent) {
    if (e.button === 3) {
      e.preventDefault()
      back()
    }
  }
</script>

<svelte:window onkeydown={keys} onmouseup={mouse} oncontextmenu={contextMenu} />

{#if ui.miniPlayer}
  <MiniPlayer />
{:else}
<div class="app">
  <div class="side"><Sidebar /></div>
  <main>
    {#if !ui.nowPlayingOpen}
      <TopBar />
    {/if}

    <div class="view-stage">
      {#key viewKey}
        <div
          class="view-pane"
          in:fade={{ duration: 130 * motion }}
          out:fade={{ duration: 90 * motion }}
        >
          {#if ui.view === 'home'}<Home />
          {:else if ui.view === 'search'}<Search />
          {:else if ui.view === 'library'}<Library />
          {:else if ui.view === 'playlist'}<PlaylistView />
          {:else if ui.view === 'artist'}<ArtistView />
          {:else if ui.view === 'album'}<AlbumView />
          {:else}<Settings />{/if}
        </div>
      {/key}
    </div>

    {#if ui.nowPlayingOpen}<NowPlaying />{/if}
  </main>
  <div class="player"><PlayerBar /></div>
  <div class="tabbar"><TabBar /></div>
  <div class="statusbar" class:clear={ui.view === 'artist' && !ui.nowPlayingOpen}></div>
  <AddMenu />
  <AudioFxDrawer />

  {#if ui.lyricsFullscreen}
    <FullscreenLyrics />
  {/if}

  {#if ui.toast}
    <div class="toast" role="status" transition:fade={{ duration: 140 * motion }}>
      <span>{ui.toast}</span>
      {#if ui.toastDetails}<button class="copy" onclick={copyToastDetails}>Copy details</button>{/if}
    </div>
  {/if}
</div>
{/if}

<style>
  .app {
    height: 100%;
    display: grid;
    grid-template-columns: 224px 1fr;
    grid-template-rows: 1fr auto;
    background: var(--bg-app);
  }

  main {
    position: relative;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: var(--bg-app);
  }

  .view-stage {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
  }

  .view-pane {
    position: absolute;
    inset: 0;
  }

  .player {
    grid-column: 1 / -1;
    position: relative;
    z-index: 15;
  }

  .toast {
    position: fixed;
    left: 50%;
    bottom: 92px;
    transform: translateX(-50%);
    background: var(--bg-elevated);
    border: 1px solid var(--border-strong);
    color: var(--text-primary);
    padding: 10px 16px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
    max-width: min(90vw, 600px);
    z-index: 60;
    display: flex;
    align-items: center;
    gap: 12px;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
  }

  .copy {
    flex: none;
    min-height: 28px;
    padding: 0 10px;
    border-radius: 6px;
    font-weight: 600;
    color: var(--on-accent);
    background: var(--accent);
  }

  .side {
    display: contents;
  }

  .tabbar,
  .statusbar {
    display: none;
  }

  @media (max-width: 860px) {
    .app {
      grid-template-columns: 68px 1fr;
    }
  }

  @media (max-width: 640px) {
    .app {
      grid-template-columns: 1fr;
      grid-template-rows: 1fr auto auto;
    }
    .statusbar {
      display: block;
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: env(safe-area-inset-top);
      z-index: 6;
      background: var(--bg-app);
    }
    .statusbar.clear {
      background: transparent;
    }
    .side {
      display: none;
    }
    .tabbar {
      display: block;
      grid-column: 1 / -1;
    }
    .toast {
      bottom: calc(134px + env(safe-area-inset-bottom));
      max-width: calc(100vw - 32px);
      font-size: 13px;
    }
  }
</style>
