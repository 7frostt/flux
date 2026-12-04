<script lang="ts">
  import { untrack } from 'svelte'
  import { back, go, searchFocus, searchSubmit, setTimeframe, ui, type Timeframe } from '../state.svelte'
  import Icon from './Icon.svelte'

  let input: HTMLInputElement | undefined = $state()

  const timeframes: { id: Timeframe; label: string }[] = [
    { id: '7d', label: 'Last 7 Days' },
    { id: '30d', label: 'Last 30 Days' },
    { id: 'all', label: 'All Time' },
  ]

  const heading = $derived.by(() => {
    switch (ui.view) {
      case 'home':
        return 'Overview'
      case 'search':
        return 'Search'
      case 'library':
        return ui.libraryTab === 'liked' ? 'Liked Songs' : ui.libraryTab === 'history' ? 'History' : 'Library'
      case 'playlist':
        return 'Playlist'
      case 'artist':
        return 'Artist'
      case 'album':
        return 'Album'
      case 'settings':
        return 'Settings'
    }
  })

  $effect(() => {
    if (!searchFocus.n) return
    untrack(() => {
      input?.focus()
      input?.select()
    })
  })

  function handleInput() {
    if (ui.view !== 'search') go('search')
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      if (ui.view !== 'search') go('search')
      searchSubmit.n++
    } else if (e.key === 'Escape' && ui.query) {
      ui.query = ''
    }
  }

  function clear() {
    ui.query = ''
    input?.focus()
  }
</script>

<header class="topbar">
  <div class="left">
    {#if ui.history.length}
      <button class="back-btn" aria-label="Go back" title="Back (Alt+Left)" onclick={back}>
        <Icon name="chevronLeft" size={16} />
      </button>
    {/if}
    <h1 class="title">{heading}</h1>
  </div>

  <div class="right">
    <div class="search-box" role="search">
      <span class="sicon" aria-hidden="true"><Icon name="search" size={15} /></span>
      <label for="flux-global-search" class="sr">Search songs, artists, albums</label>
      <input
        id="flux-global-search"
        bind:this={input}
        bind:value={ui.query}
        onfocus={() => {
          if (ui.view !== 'search' && ui.query.trim()) go('search')
        }}
        oninput={handleInput}
        onkeydown={handleKeydown}
        placeholder="Search tracks, artists, albums..."
        autocomplete="off"
        spellcheck="false"
      />
      {#if ui.query}
        <button class="clear" aria-label="Clear search" onclick={clear}>
          <Icon name="x" size={12} />
        </button>
      {:else}
        <kbd class="kbd" aria-hidden="true">Ctrl K</kbd>
      {/if}
    </div>

    {#if ui.view === 'home'}
      <div class="tf-group" role="tablist" aria-label="Timeframe">
        {#each timeframes as tf (tf.id)}
          <button
            role="tab"
            aria-selected={ui.timeframe === tf.id}
            class="tf-btn"
            class:active={ui.timeframe === tf.id}
            onclick={() => setTimeframe(tf.id)}
          >
            {tf.label}
          </button>
        {/each}
      </div>
    {/if}
  </div>
</header>

<style>
  .topbar {
    flex: none;
    height: 60px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 0 24px;
    background: var(--bg-app);
    border-bottom: 1px solid var(--border-subtle);
    z-index: 5;
  }

  .left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .back-btn {
    width: 32px;
    height: 32px;
    border-radius: 7px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    transition:
      color 0.15s var(--ease-out),
      background-color 0.15s var(--ease-out),
      border-color 0.15s var(--ease-out);
  }

  .back-btn:hover {
    color: var(--text-primary);
    background: var(--bg-elevated);
    border-color: var(--border-strong);
  }

  .back-btn:active {
    transform: scale(0.95);
  }

  .title {
    font-size: 16px;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--text-primary);
    white-space: nowrap;
  }

  .right {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    flex: 1;
    justify-content: flex-end;
  }

  .search-box {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 36px;
    width: min(320px, 100%);
    min-width: 160px;
    padding: 0 8px 0 11px;
    border-radius: 8px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    color: var(--text-muted);
    transition:
      border-color 0.15s var(--ease-out),
      background-color 0.15s var(--ease-out);
  }

  .search-box:hover {
    border-color: var(--border-strong);
  }

  .search-box:focus-within {
    background: var(--bg-elevated);
    border-color: var(--accent);
    color: var(--text-primary);
  }

  .sicon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    color: var(--text-muted);
  }

  .search-box:focus-within .sicon {
    color: var(--accent);
  }

  .sr {
    position: absolute;
    left: -9999px;
  }

  input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--text-primary);
    font-size: 13px;
    font-weight: 500;
  }

  input::placeholder {
    color: var(--text-muted);
  }

  .clear {
    width: 22px;
    height: 22px;
    border-radius: 5px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
    background: var(--bg-elevated);
  }

  .clear:hover {
    color: var(--text-primary);
  }

  .kbd {
    flex: none;
    font-family: inherit;
    font-size: 11px;
    font-weight: 600;
    color: var(--text-muted);
    padding: 2px 6px;
    border-radius: 5px;
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
  }

  .tf-group {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 3px;
    border-radius: 8px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    flex: none;
  }

  .tf-btn {
    height: 28px;
    padding: 0 10px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted);
    white-space: nowrap;
    transition:
      color 0.14s var(--ease-out),
      background-color 0.14s var(--ease-out);
  }

  .tf-btn:hover:not(.active) {
    color: var(--text-primary);
  }

  .tf-btn.active {
    background: var(--bg-elevated);
    color: var(--text-primary);
  }

  @media (max-width: 960px) {
    .tf-group {
      display: none;
    }
  }

  @media (max-width: 640px) {
    .topbar {
      display: none;
    }
  }
</style>
