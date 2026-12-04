<script lang="ts">
  import { go, newPlaylistFromSidebar, openHistory, openLiked, openPlaylist, ui, type View } from '../state.svelte'
  import Icon from './Icon.svelte'
  import Mosaic from './Mosaic.svelte'

  const items: { view: View; label: string; icon: string }[] = [
    { view: 'home', label: 'Overview', icon: 'home' },
    { view: 'search', label: 'Search', icon: 'search' },
  ]
</script>

<nav class="side" aria-label="Main navigation">
  <div class="logo">
    <span class="mark" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 28 28" fill="none">
        <path d="M5 6H23L19.8 11.4H10.6L8.2 15.6H18L14.8 21H5.2L8.4 15.6L5 6Z" fill="var(--accent)" />
        <path d="M13.8 23.2L18.4 15.6H23.6L19 23.2H13.8Z" fill="var(--text-primary)" />
      </svg>
    </span>
    <span class="wordmark">Flux</span>
  </div>

  <div class="group-label">Menu</div>
  <div class="nav-list">
    {#each items as it (it.view)}
      {@const active = ui.view === it.view && !ui.nowPlayingOpen}
      <button class="link" class:active aria-current={active ? 'page' : undefined} onclick={() => go(it.view)}>
        <span class="ico"><Icon name={it.icon} size={17} /></span>
        <span class="link-text">{it.label}</span>
      </button>
    {/each}
    <button
      class="link"
      class:active={ui.view === 'library' && ui.libraryTab === 'liked' && !ui.nowPlayingOpen}
      aria-current={ui.view === 'library' && ui.libraryTab === 'liked' && !ui.nowPlayingOpen ? 'page' : undefined}
      onclick={openLiked}
    >
      <span class="ico"><Icon name="heart" size={17} /></span>
      <span class="link-text">Liked Songs</span>
    </button>
    <button
      class="link"
      class:active={ui.view === 'library' && ui.libraryTab === 'history' && !ui.nowPlayingOpen}
      aria-current={ui.view === 'library' && ui.libraryTab === 'history' && !ui.nowPlayingOpen ? 'page' : undefined}
      onclick={openHistory}
    >
      <span class="ico"><Icon name="clock" size={17} /></span>
      <span class="link-text">History</span>
    </button>
  </div>

  <div class="head">
    <span class="group-label">Playlists</span>
    <button class="add" aria-label="New playlist" title="New playlist" onclick={newPlaylistFromSidebar}>
      <Icon name="plus" size={15} />
    </button>
  </div>

  <div class="recent scroll">
    {#each ui.playlists as p (p.id)}
      {@const active = ui.view === 'playlist' && ui.playlistId === p.id && !ui.nowPlayingOpen}
      <button class="mini" class:active aria-current={active ? 'page' : undefined} onclick={() => openPlaylist(p.id)}>
        <Mosaic covers={p.covers} size={28} radius={6} />
        <span class="text">
          <span class="ellipsis t">{p.name}</span>
          <span class="ellipsis muted s">{p.count} {p.count === 1 ? 'track' : 'tracks'}</span>
        </span>
      </button>
    {:else}
      <p class="empty-pl">No playlists yet</p>
    {/each}
  </div>

  <div class="foot">
    <button
      class="link"
      class:active={ui.view === 'settings' && !ui.nowPlayingOpen}
      aria-current={ui.view === 'settings' && !ui.nowPlayingOpen ? 'page' : undefined}
      onclick={() => go('settings')}
    >
      <span class="ico"><Icon name="settings" size={17} /></span>
      <span class="link-text">Settings</span>
    </button>
  </div>
</nav>

<style>
  .side {
    display: flex;
    flex-direction: column;
    padding: 0 12px 12px;
    background: var(--bg-surface);
    border-right: 1px solid var(--border-subtle);
    min-height: 0;
  }

  .logo {
    height: 60px;
    flex: none;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 8px;
    border-bottom: 1px solid var(--border-subtle);
    margin: 0 -12px 14px;
    padding-inline: 18px;
  }

  .mark {
    width: 28px;
    height: 28px;
    border-radius: 7px;
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }

  .wordmark {
    font-weight: 800;
    font-size: 17px;
    letter-spacing: -0.03em;
    color: var(--text-primary);
  }

  .group-label {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text-muted);
    padding: 0 10px;
    margin-bottom: 6px;
  }

  .nav-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 20px 2px 6px 0;
  }

  .head .group-label {
    margin-bottom: 0;
  }

  .link {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 10px;
    min-height: 38px;
    border-radius: 8px;
    color: var(--text-muted);
    font-weight: 600;
    font-size: 13.5px;
    text-align: left;
    transition:
      background-color 0.14s var(--ease-out),
      color 0.14s var(--ease-out);
  }

  .link:hover {
    color: var(--text-primary);
    background: var(--bg-elevated);
  }

  .link.active {
    background: var(--bg-elevated);
    color: var(--text-primary);
  }

  .link.active .ico {
    color: var(--accent);
  }

  .ico {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
  }

  .add {
    width: 26px;
    height: 26px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
    border: 1px solid transparent;
    transition:
      color 0.14s var(--ease-out),
      background-color 0.14s var(--ease-out),
      border-color 0.14s var(--ease-out);
  }

  .add:hover {
    color: var(--text-primary);
    background: var(--bg-elevated);
    border-color: var(--border-subtle);
  }

  .recent {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 0;
    flex: 1;
  }

  .empty-pl {
    margin: 4px 10px;
    font-size: 12px;
    color: var(--text-muted);
  }

  .mini {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 8px;
    border-radius: 8px;
    text-align: left;
    min-height: 42px;
    transition: background-color 0.14s var(--ease-out);
  }

  .mini:hover {
    background: var(--bg-elevated);
  }

  .mini.active {
    background: var(--bg-elevated);
    color: var(--text-primary);
  }

  .mini.active .t {
    color: var(--accent);
  }

  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .t {
    font-weight: 600;
    font-size: 13px;
  }

  .s {
    font-size: 11.5px;
  }

  .foot {
    padding-top: 10px;
    margin-top: 8px;
    border-top: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
  }

  @media (max-width: 860px) {
    .side {
      padding: 0 10px 12px;
      align-items: center;
    }

    .logo {
      margin: 0 -10px 14px;
      padding-inline: 0;
      justify-content: center;
      width: calc(100% + 20px);
    }

    .wordmark,
    .group-label,
    .head,
    .link-text,
    .mini .text,
    .empty-pl {
      display: none;
    }

    .nav-list,
    .recent,
    .foot {
      align-items: center;
      width: 100%;
    }

    .link,
    .mini {
      width: 42px;
      height: 42px;
      padding: 0;
      justify-content: center;
    }
  }
</style>
