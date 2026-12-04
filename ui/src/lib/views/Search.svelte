<script lang="ts">
  import { api, artistLinks, img, type SearchResults, type Track } from '../api'
  import {
    forgetPick,
    openAlbum,
    openArtist,
    playAlbum,
    playArtistRadio,
    playArtistTop,
    playRadio,
    capSet,
    recentKey,
    rememberPick,
    searchCache,
    searches,
    searchFocus,
    searchSubmit,
    ui,
    hoverPrefetch,
    hoverCancel,
    prefetchOnHover,
    type Recent,
  } from '../state.svelte'
  import ArtistLinks from '../components/ArtistLinks.svelte'
  import Icon from '../components/Icon.svelte'
  import TrackRow from '../components/TrackRow.svelte'
  import { untrack } from 'svelte'

  let results = $state<SearchResults>({ top: null, songs: [] })
  let searching = $state(false)
  let error = $state<string | null>(null)
  let lastQuery = ''
  let timer: ReturnType<typeof setTimeout> | undefined
  let input: HTMLInputElement | undefined = $state()
  let page: HTMLDivElement

  async function run(q: string) {
    q = q.trim()
    if (!q || q === lastQuery) return
    lastQuery = q
    error = null
    if (searchCache.has(q)) {
      results = searchCache.get(q)!
      searching = false
      return
    }
    searching = true
    try {
      const r = await api.search(q)
      capSet(searchCache, q, r, 30)
      if (q === lastQuery) results = r
    } catch {
      if (q === lastQuery) error = 'Search failed. Check your connection and try again.'
    } finally {
      if (q === lastQuery) searching = false
    }
  }

  // React to global TopBar or mobile Search input changes with debounce
  $effect(() => {
    const q = ui.query
    const trimmed = q.trim()
    clearTimeout(timer)
    if (!trimmed) {
      lastQuery = ''
      error = null
      searching = false
      results = { top: null, songs: [] }
      return
    }
    if (searchCache.has(trimmed)) {
      run(trimmed)
      return
    }
    searching = true
    timer = setTimeout(() => run(trimmed), 280)
    return () => clearTimeout(timer)
  })

  // Immediate trigger when pressing Enter in TopBar
  $effect(() => {
    if (!searchSubmit.n) return
    const q = untrack(() => ui.query.trim())
    clearTimeout(timer)
    if (q) run(q)
  })

  let recents = $state(untrack(() => searches.list))
  $effect(() => {
    if (!ui.query) recents = untrack(() => searches.list)
  })
  const shownRecents = $derived(recents.filter((r) => searches.list.some((x) => recentKey(x) === recentKey(r))))

  $effect(() => {
    if (!searchFocus.n) return
    untrack(() => {
      page?.scrollTo({ top: 0 })
      input?.focus()
      input?.select()
      recents = searches.list
    })
  })

  function clear() {
    ui.query = ''
    results = { top: null, songs: [] }
    lastQuery = ''
    input?.focus()
  }

  const top = $derived(results.top)
  const topSong = $derived(top ? null : (results.songs[0] ?? null))
  const listed = $derived(top ? results.songs : results.songs.slice(1))

  function playSong(t: Track) {
    rememberPick({ kind: 'song', track: t })
    playRadio(t)
  }

  function openRecent(r: Recent) {
    rememberPick(r)
    if (r.kind === 'song') playRadio(r.track)
    else if (r.kind === 'artist') openArtist(r.id)
    else openAlbum(r.id)
  }
  const recentTitle = (r: Recent) => (r.kind === 'song' ? r.track.title : r.kind === 'artist' ? r.name : r.title)
  const recentSub = (r: Recent) =>
    r.kind === 'song' ? `Song · ${r.track.artists.join(', ')}` : r.kind === 'artist' ? 'Artist' : `Album${r.detail ? ' · ' + r.detail : ''}`
  const recentThumb = (r: Recent) => (r.kind === 'song' ? r.track.thumb : r.thumb)
</script>

<div class="page scroll" bind:this={page}>
  <!-- Mobile search field (desktop uses the floating TopBar pill) -->
  <div class="field mobile-only">
    <Icon name="search" size={18} />
    <label for="q" class="sr">Search songs and artists</label>
    <input
      id="q"
      bind:this={input}
      bind:value={ui.query}
      onkeydown={(e) => e.key === 'Enter' && (clearTimeout(timer), run(ui.query))}
      placeholder="Songs, artists, albums"
      autocomplete="off"
      spellcheck="false"
    />
    {#if ui.query}
      <button class="clear" aria-label="Clear search" onclick={clear}>
        <Icon name="x" size={14} />
      </button>
    {/if}
  </div>

  {#if error}
    <p class="muted">{error}</p>
  {:else if !ui.query.trim()}
    {#if shownRecents.length}
      <section class="recents">
        <div class="rhead">
          <h2>Recent searches</h2>
          <button class="link" onclick={() => forgetPick(null)}>Clear all</button>
        </div>
        <div class="rlist">
          {#each shownRecents as r (recentKey(r))}
            <div class="rrow">
              <button class="ropen" use:prefetchOnHover={r.kind === 'song' ? r.track.id : null} onclick={() => openRecent(r)}>
                {#if recentThumb(r)}
                  <img class="cover rart" class:round={r.kind === 'artist'} src={img(recentThumb(r))} alt="" loading="lazy" decoding="async" width="48" height="48" />
                {:else}
                  <div class="cover rart" class:round={r.kind === 'artist'}></div>
                {/if}
                <span class="rtext"><span class="ellipsis rt">{recentTitle(r)}</span><span class="ellipsis rs">{recentSub(r)}</span></span>
              </button>
              <button class="x" aria-label={`Remove ${recentTitle(r)} from recent searches`} title="Remove" onclick={() => forgetPick(recentKey(r))}>
                <Icon name="x" size={14} />
              </button>
            </div>
          {/each}
        </div>
      </section>
    {:else}
      <section class="empty-search">
        <h1>Search YouTube Music</h1>
        <p class="muted">Find songs, artists, albums, or start endless radio from any track.</p>
      </section>
    {/if}
  {:else if searching && !results.songs.length && !top}
    <div class="grid" aria-busy="true">
      <section class="topcol">
        <h2>Top result</h2>
        <div class="top sk-card">
          <span class="skeleton topart"></span>
          <span class="skeleton sk-title"></span>
          <span class="skeleton sk-sub"></span>
        </div>
      </section>
      <section class="songs">
        <h2>Songs</h2>
        <div class="list">
          {#each Array(6) as _, idx (idx)}
            <div class="sk-row">
              <span class="skeleton sk-thumb"></span>
              <span class="sk-lines">
                <span class="skeleton sk-t"></span>
                <span class="skeleton sk-s"></span>
              </span>
            </div>
          {/each}
        </div>
      </section>
    </div>
  {:else if top || topSong}
    <div class="grid">
      <section class="topcol">
        <h2>Top result</h2>
        {#if top?.kind === 'artist'}
          {@const a = top}
          <div class="top">
            {#if a.thumb}<img class="cover topart round" src={img(a.thumb)} alt="" loading="lazy" decoding="async" />{:else}<div class="cover topart round"></div>{/if}
            <div class="titles">
              <button class="toptitle open" onclick={() => (rememberPick({ kind: 'artist', id: a.id, name: a.name, thumb: a.thumb }), openArtist(a.id))}>{a.name}</button>
              <div class="muted meta">Artist{#if a.detail}<span class="dot" aria-hidden="true">·</span>{a.detail}{/if}</div>
            </div>
            <div class="actions">
              <button class="primary" onclick={() => (rememberPick({ kind: 'artist', id: a.id, name: a.name, thumb: a.thumb }), playArtistTop(a.id))}><Icon name="play" size={16} /><span class="trim">Play</span></button>
              <button class="secondary" onclick={() => (rememberPick({ kind: 'artist', id: a.id, name: a.name, thumb: a.thumb }), playArtistRadio(a.id, a.name))}><Icon name="radio" size={16} /><span class="trim">Radio</span></button>
            </div>
          </div>
        {:else if top?.kind === 'album'}
          {@const al = top}
          <div class="top">
            {#if al.thumb}<img class="cover topart" src={img(al.thumb)} alt="" loading="lazy" decoding="async" />{:else}<div class="cover topart"></div>{/if}
            <div class="titles">
              <button class="toptitle open" onclick={() => (rememberPick(al), openAlbum(al.id))}>{al.title}</button>
              <div class="muted meta">Album{#if al.detail}<span class="dot" aria-hidden="true">·</span>{al.detail}{/if}</div>
            </div>
            <div class="actions">
              <button class="primary" onclick={() => (rememberPick(al), playAlbum(al.id))}><Icon name="play" size={16} /><span class="trim">Play</span></button>
              <button class="secondary" onclick={() => (rememberPick(al), playAlbum(al.id, true))}><Icon name="shuffle" size={16} /><span class="trim">Shuffle</span></button>
            </div>
          </div>
        {:else if topSong}
          {@const t = topSong}
          <div class="top" role="group" aria-label={t.title} onmouseenter={() => hoverPrefetch(t.id)} onmouseleave={hoverCancel}>
            {#if t.cover}<img class="cover topart" src={img(t.cover)} alt="" loading="lazy" decoding="async" />{:else}<div class="cover topart"></div>{/if}
            <div class="titles">
              <div class="toptitle">{t.title}</div>
              <div class="muted meta">
                <ArtistLinks artists={artistLinks(t)} />{#if t.album}<span class="dot" aria-hidden="true">·</span>{#if t.album_id}<button class="inline-link" onclick={() => openAlbum(t.album_id)}>{t.album}</button>{:else}{t.album}{/if}{/if}
              </div>
            </div>
            <div class="actions">
              <button class="primary" onclick={() => playSong(t)}><Icon name="play" size={16} /><span class="trim">Play</span></button>
            </div>
          </div>
        {/if}
      </section>
      <section class="songs">
        <h2>Songs</h2>
        <div class="list">
          {#each listed as t (t.id)}
            <TrackRow track={t} onplay={() => playSong(t)} />
          {/each}
        </div>
      </section>
    </div>
  {:else}
    <p class="muted">Nothing found for “{ui.query}”. Try fewer words or check the spelling.</p>
  {/if}
</div>

<style>
  .page {
    height: 100%;
    padding: 20px 24px 36px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .mobile-only {
    display: none;
  }

  @media (max-width: 640px) {
    .mobile-only {
      display: flex;
    }
  }

  .sr {
    position: absolute;
    left: -9999px;
  }

  .field {
    align-items: center;
    gap: 10px;
    height: 44px;
    padding: 0 14px;
    border-radius: 8px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    color: var(--text-muted);
    max-width: 720px;
    flex: none;
  }

  .field:focus-within {
    border-color: var(--accent);
  }

  .field input {
    flex: 1;
    border: 0;
    outline: none;
    background: transparent;
    font-size: 15px;
    color: var(--text-primary);
    user-select: text;
  }

  .clear {
    width: 28px;
    height: 28px;
    border-radius: 6px;
    background: var(--bg-elevated);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .empty-search h1 {
    font-size: 20px;
    font-weight: 700;
    margin-bottom: 6px;
  }

  .empty-search p {
    margin: 0;
  }

  .grid {
    display: flex;
    flex-wrap: wrap;
    gap: 28px;
  }

  h2 {
    font-size: 15px;
    font-weight: 700;
    margin-bottom: 10px;
  }

  .topcol {
    flex: 1 1 300px;
    max-width: 400px;
  }

  .top {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 20px;
    border-radius: 12px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
  }

  .topart {
    width: 128px;
    height: 128px;
    border-radius: 8px;
    border: 1px solid var(--border-subtle);
  }

  .topart.round {
    border-radius: 50%;
  }

  .titles {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .toptitle {
    font-size: 22px;
    font-weight: 700;
    line-height: 1.15;
  }

  .toptitle.open {
    padding: 0;
    text-align: left;
    color: inherit;
  }

  @media (hover: hover) {
    .toptitle.open:hover {
      text-decoration: underline;
    }
  }

  .toptitle.open:focus-visible {
    text-decoration: underline;
  }

  .meta {
    font-size: 13.5px;
  }

  .dot {
    margin: 0 6px;
  }

  .actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .primary,
  .secondary {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 38px;
    padding: 0 16px;
    border-radius: 8px;
    font-weight: 600;
    font-size: 13.5px;
    transition: opacity 0.14s var(--ease-out), background-color 0.14s var(--ease-out);
  }

  .primary {
    background: var(--accent);
    color: var(--on-accent);
  }

  .primary:hover {
    opacity: 0.92;
  }

  .secondary {
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    color: var(--text-primary);
  }

  .secondary:hover:not(:disabled) {
    border-color: var(--border-strong);
  }

  .rhead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    max-width: 720px;
    margin-bottom: 8px;
  }

  .rhead h2 {
    margin: 0;
  }

  .link {
    color: var(--text-muted);
    font-weight: 600;
    font-size: 12.5px;
    min-height: 32px;
    padding: 0 10px;
    border-radius: 6px;
  }

  .link:hover {
    color: var(--text-primary);
    background: var(--bg-elevated);
  }

  .rlist {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-width: 720px;
  }

  .rrow {
    display: flex;
    align-items: center;
    border-radius: 8px;
    padding-right: 6px;
  }

  .rrow:hover,
  .rrow:focus-within {
    background: var(--bg-surface);
  }

  .ropen {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 8px;
    text-align: left;
    border-radius: 8px;
  }

  .rart {
    width: 44px;
    height: 44px;
    border-radius: 6px;
    flex: none;
    border: 1px solid var(--border-subtle);
  }

  .rart.round {
    border-radius: 50%;
  }

  .rtext {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .rt {
    font-weight: 600;
  }

  .rs {
    color: var(--text-muted);
    font-size: 12.5px;
  }

  .x {
    width: 32px;
    height: 32px;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
    opacity: 0;
  }

  .rrow:hover .x,
  .x:focus-visible {
    opacity: 1;
  }

  .x:hover {
    color: var(--text-primary);
    background: var(--bg-elevated);
  }

  .inline-link {
    display: inline;
    padding: 0;
    font: inherit;
    color: inherit;
  }

  @media (hover: hover) {
    .inline-link:hover {
      text-decoration: underline;
    }
  }

  .inline-link:focus-visible {
    text-decoration: underline;
  }

  .songs {
    flex: 999 1 420px;
    min-width: 0;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .sk-title {
    width: 72%;
    height: 24px;
    border-radius: 6px;
  }

  .sk-sub {
    width: 48%;
    height: 15px;
    border-radius: 5px;
  }

  .sk-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 8px;
    min-height: 52px;
  }

  .sk-thumb {
    width: 40px;
    height: 40px;
    border-radius: 6px;
    flex: none;
  }

  .sk-lines {
    display: flex;
    flex-direction: column;
    gap: 6px;
    flex: 1;
  }

  .sk-t {
    width: 58%;
    height: 12px;
    border-radius: 4px;
  }

  .sk-s {
    width: 36%;
    height: 10px;
    border-radius: 4px;
  }
</style>
