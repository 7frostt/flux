<script lang="ts">
  import { api, img, onAccount, type AccountPlaylist, type Profile, type Quality } from '../api'
  import {
    clearListeningLog,
    downloads,
    layout,
    openLyrics,
    player,
    quickPicksCache,
    refreshDownloads,
    refreshPlaylists,
    refreshRecent,
    savedPicks,
    setAccountRadio,
    setAutoplay,
    setDiscordClientId,
    setDiscordRpc,
    setLyricsStyle,
    setMeteredDownloads,
    setNormalize,
    setQuality,
    setSongCacheLimit,
    setThemeId,
    showToast,
    ui,
    type LyricsStyle,
  } from '../state.svelte'
  import { THEMES } from '../themes'
  import Icon from '../components/Icon.svelte'

  type SectionId = 'account' | 'appearance' | 'lyrics' | 'quality' | 'playback' | 'usage' | 'storage'

  const groups: { label: string; items: { id: SectionId; label: string }[] }[] = [
    {
      label: 'ACCOUNT',
      items: [{ id: 'account', label: 'YouTube Music' }],
    },
    {
      label: 'PREFERENCES',
      items: [
        { id: 'appearance', label: 'Appearance & Themes' },
        { id: 'lyrics', label: 'Lyrics Defaults' },
      ],
    },
    {
      label: 'PLAYBACK & AUDIO',
      items: [
        { id: 'quality', label: 'Sound Quality' },
        { id: 'playback', label: 'Autoplay & Loudness' },
      ],
    },
    {
      label: 'DATA',
      items: [
        { id: 'usage', label: 'Data Usage' },
        { id: 'storage', label: 'History & Cache' },
      ],
    },
  ]

  let active = $state<SectionId>('appearance')

  let lists = $state<AccountPlaylist[] | null>(null)
  let profile = $state<Profile | null | undefined>(undefined)
  $effect(() => {
    void ui.synced
    if (profile) api.accountPlaylists().then((l) => (lists = l)).catch(() => (lists = null))
    else lists = null
  })
  let choosing = $state(false)
  let filter = $state('')
  const shownCount = $derived(lists?.filter((p) => p.shown).length ?? 0)
  const filtered = $derived((lists ?? []).filter((p) => p.name.toLowerCase().includes(filter.trim().toLowerCase())))
  async function setShown(p: AccountPlaylist, shown: boolean) {
    p.shown = shown
    await api.setPlaylistShown(p.id, p.name, shown).catch((e) => showToast(String(e)))
    refreshPlaylists()
  }

  $effect(() => {
    api.account().then((p) => (profile = p)).catch(() => (profile = null))
    const off = onAccount(
      (p) => (profile = p),
      (msg) => showToast(`Sign-in failed: ${msg}`),
    )
    return () => void off.then((fns) => fns.forEach((f) => f()))
  })

  let used = $state<{ month: number; total: number } | null>(null)
  $effect(() => {
    api
      .dataUsed()
      .then((d) => {
        used = d
        player.autoLow = d.auto_low
      })
      .catch(() => {})
  })
  let saved = $state<{ count: number; bytes: number } | null>(null)
  $effect(() => {
    api.savedSongs().then((s) => (saved = s)).catch(() => {})
  })
  let blocked = $state<{ key: string; name: string }[]>([])
  $effect(() => {
    api.blockedArtists().then((b) => (blocked = b)).catch(() => {})
  })
  async function unblock(key: string) {
    await api.unblockArtist(key).catch((e) => showToast(String(e)))
    blocked = blocked.filter((b) => b.key !== key)
    quickPicksCache.clear()
  }

  async function clearSaved() {
    await api.clearSavedSongs()
    saved = await api.savedSongs()
  }
  const limits = [
    { v: 0, label: 'Off' },
    { v: 2 ** 29, label: '500 MB' },
    { v: 2 ** 30, label: '1 GB' },
    { v: 2 ** 31, label: '2 GB' },
    { v: 5 * 2 ** 30, label: '5 GB' },
  ]
  $effect(() => {
    refreshDownloads()
  })
  let confirmRemove = $state(false)
  async function removeDownloads() {
    confirmRemove = false
    await api.removeAllDownloads().catch((e) => showToast(String(e)))
    refreshDownloads()
  }
  let confirmClear = $state(false)
  async function clearHistory() {
    confirmClear = false
    try {
      await api.clearHistory()
      clearListeningLog()
      quickPicksCache.clear()
      savedPicks.clear()
      await refreshRecent()
      showToast('History cleared. Quick picks and overview stats start fresh.')
    } catch (e) {
      showToast(String(e))
    }
  }
  function size(bytes: number): string {
    if (bytes < 1e6) return `${Math.round(bytes / 1e3)} KB`
    if (bytes < 1e9) return `${Math.round(bytes / 1e6)} MB`
    return `${(bytes / 1e9).toFixed(1)} GB`
  }
  const month = new Date().toLocaleDateString('en-GB', { month: 'long' })

  let discordIdDraft = $state(ui.discordClientId)
  $effect(() => {
    discordIdDraft = ui.discordClientId
  })

  function saveDiscordId() {
    setDiscordClientId(discordIdDraft)
    showToast(discordIdDraft.trim() ? 'Discord Application ID saved' : 'Discord Application ID cleared')
  }

  const qualities: { v: Quality; label: string; detail: string }[] = [
    { v: 'auto', label: 'Auto', detail: 'High quality, stepping down to Data saver if the connection stalls.' },
    { v: 'high', label: 'High', detail: 'About 130 kbps, roughly 1 MB per minute.' },
    { v: 'data_saver', label: 'Data saver', detail: 'About 50 kbps, roughly 0.4 MB per minute.' },
  ]

  const lyricModes: { v: LyricsStyle; label: string; detail: string }[] = [
    { v: 'karaoke', label: 'Karaoke', detail: 'Synced scrolling lyrics with active-line focus, dimmed surrounding lines, and click-to-seek.' },
    { v: 'mograph', label: 'Mograph', detail: 'Kinetic typography stage with staggered word entrance, depth-of-field blur, subtle 3D camera drift, and album color wash.' },
    { v: 'minimal', label: 'Minimal', detail: 'Centered single-line editorial view with a quiet preview of the next line and zero visual clutter.' },
  ]
</script>

<div class="settings-shell">
  <!-- Left Settings Sub-Navigation -->
  <aside class="subnav scroll" aria-label="Settings categories">
    {#each groups as g (g.label)}
      <div class="nav-group">
        <div class="group-title">{g.label}</div>
        {#each g.items as it (it.id)}
          <button
            class="nav-item"
            class:active={active === it.id}
            aria-current={active === it.id ? 'page' : undefined}
            onclick={() => (active = it.id)}
          >
            {it.label}
          </button>
        {/each}
      </div>
    {/each}
  </aside>

  <!-- Right Settings Detail Panel -->
  <div class="panel scroll">
    <div class="panel-inner">
      {#if active === 'account'}
        <header class="sec-head">
          <h2>YouTube Music Account</h2>
          <p class="sec-desc">Connect your account to sync liked songs and playlists both ways.</p>
        </header>

        {#if profile === undefined}
          <div class="skeleton sk-box"></div>
        {:else if profile}
          <div class="card-row">
            {#if profile.photo}<img class="avatar" src={img(profile.photo)} alt="" width="42" height="42" />{:else}<div class="avatar"></div>{/if}
            <div class="who">
              <span class="ol ellipsis">{profile.name}</span>
              {#if profile.email}<span class="od ellipsis">{profile.email}</span>{/if}
            </div>
            <button class="quiet" onclick={() => api.signOut()}>Sign out</button>
          </div>

          {#if lists?.length}
            <div class="card-row">
              <div class="who">
                <span class="ol">Playlists from YouTube Music</span>
                <span class="od">{shownCount} of {lists.length} shown in Flux. Hidden ones remain on your account.</span>
              </div>
              <button class="quiet" onclick={() => (choosing = !choosing)} aria-expanded={choosing}>
                {choosing ? 'Done' : 'Choose'}
              </button>
            </div>

            {#if choosing}
              <div class="picker">
                {#if lists.length > 8}
                  <input class="filter" placeholder="Filter playlists" bind:value={filter} aria-label="Filter playlists" />
                {/if}
                <div class="rows scroll">
                  {#each filtered as p (p.id)}
                    <label class="prow">
                      <input type="checkbox" checked={p.shown} onchange={(e) => setShown(p, e.currentTarget.checked)} />
                      <span class="ellipsis">{p.name}</span>
                      {#if p.count != null}<span class="od count">{p.count}</span>{/if}
                    </label>
                  {:else}
                    <p class="od none">No matching playlist.</p>
                  {/each}
                </div>
              </div>
            {/if}
          {/if}
        {:else}
          <div class="card-row">
            <div class="who">
              <span class="ol">Not signed in</span>
              <span class="od">Sign in to bring your YouTube Music likes and playlists into Flux.</span>
            </div>
            <button class="filled" onclick={() => api.signIn().catch((e) => showToast(String(e)))}>Sign in with Google</button>
          </div>
        {/if}

      {:else if active === 'appearance'}
        <header class="sec-head">
          <h2>Appearance & Themes</h2>
          <p class="sec-desc">Choose a surface palette and accent. Changes apply immediately and persist locally.</p>
        </header>

        <div class="theme-grid" role="radiogroup" aria-label="Theme templates">
          {#each THEMES as t (t.id)}
            {@const selected = ui.themeId === t.id}
            <button
              role="radio"
              aria-checked={selected}
              class="theme-card"
              class:selected
              onclick={() => setThemeId(t.id)}
            >
              <!-- Live mini workspace swatch preview -->
              <div
                class="swatch"
                style:background={t.tokens.bgApp}
                style:border-color={t.tokens.borderStrong}
              >
                <div class="sw-side" style:background={t.tokens.bgSurface} style:border-right-color={t.tokens.borderSubtle}>
                  <span class="sw-dot" style:background={t.tokens.accent}></span>
                  <span class="sw-line" style:background={t.tokens.bgElevated}></span>
                  <span class="sw-line short" style:background={t.tokens.bgElevated}></span>
                </div>
                <div class="sw-main">
                  <div class="sw-card" style:background={t.tokens.bgSurface} style:border-color={t.tokens.borderSubtle}>
                    <span class="sw-bar" style:background={t.tokens.accent}></span>
                    <span class="sw-txt" style:background={t.tokens.textPrimary}></span>
                    <span class="sw-txt muted" style:background={t.tokens.textMuted}></span>
                  </div>
                  <div class="sw-pills">
                    <span style:background={t.tokens.bgElevated}></span>
                    <span style:background={t.tokens.accent}></span>
                  </div>
                </div>
              </div>

              <div class="theme-meta">
                <div class="theme-top">
                  <span class="theme-name">{t.name}</span>
                  {#if selected}
                    <span class="theme-check" aria-hidden="true"><Icon name="check" size={12} /></span>
                  {/if}
                </div>
                <span class="theme-desc">{t.description}</span>
              </div>
            </button>
          {/each}
        </div>

      {:else if active === 'lyrics'}
        <header class="sec-head">
          <h2>Lyrics Defaults</h2>
          <p class="sec-desc">Pick the default visual mode when opening the Lyrics tab or Fullscreen stage.</p>
        </header>

        <div class="options" role="radiogroup" aria-label="Default lyrics style">
          {#each lyricModes as m (m.v)}
            <label class="opt" class:sel={ui.lyricsStyle === m.v}>
              <input type="radio" name="lyricsStyle" checked={ui.lyricsStyle === m.v} onchange={() => setLyricsStyle(m.v)} />
              <span>
                <span class="ol">{m.label}</span>
                <span class="od">{m.detail}</span>
              </span>
            </label>
          {/each}
        </div>

        <div class="card-row">
          <div class="who">
            <span class="ol">Fullscreen Stage Shortcut</span>
            <span class="od">Press F while viewing Lyrics to enter distraction-free fullscreen, and Esc to exit.</span>
          </div>
          {#if player.current}
            <button class="quiet" onclick={openLyrics}>Open Lyrics</button>
          {/if}
        </div>

      {:else if active === 'quality'}
        <header class="sec-head">
          <h2>Sound Quality</h2>
          <p class="sec-desc">Control streaming bitrate and bandwidth usage.</p>
        </header>

        <div class="options" role="radiogroup" aria-label="Sound quality">
          {#each qualities as q (q.v)}
            <label class="opt" class:sel={ui.quality === q.v}>
              <input type="radio" name="quality" checked={ui.quality === q.v} onchange={() => setQuality(q.v)} />
              <span>
                <span class="ol">
                  {q.label}
                  {#if q.v === 'auto' && ui.quality === 'auto' && player.autoLow}
                    <span class="pill">On Data saver now</span>
                  {/if}
                </span>
                <span class="od">
                  {q.v === 'auto' && ui.quality === 'auto' && player.autoLow
                    ? 'Your connection was too slow for High. Auto tries High again after 15 calm minutes.'
                    : q.detail}
                </span>
              </span>
            </label>
          {/each}
        </div>

      {:else if active === 'playback'}
        <header class="sec-head">
          <h2>Playback & Audio</h2>
          <p class="sec-desc">Configure radio behavior, loudness normalization, and artist filters.</p>
        </header>

        <div class="options">
          <label class="opt" class:sel={ui.autoplay}>
            <input class="switch" type="checkbox" checked={ui.autoplay} onchange={(e) => setAutoplay(e.currentTarget.checked)} />
            <span>
              <span class="ol">Autoplay radio</span>
              <span class="od">When your queue runs out, keep going with songs like the last one.</span>
            </span>
          </label>
          <label class="opt" class:sel={ui.normalize}>
            <input class="switch" type="checkbox" checked={ui.normalize} onchange={(e) => setNormalize(e.currentTarget.checked)} />
            <span>
              <span class="ol">Even out loudness</span>
              <span class="od">Normalizes louder masters so volume stays consistent across tracks.</span>
            </span>
          </label>
          <div class="discord-card" class:sel={ui.discordRpc}>
            <label class="discord-head">
              <span class="discord-copy">
                <span class="discord-title-row">
                  <span class="ol">Discord Rich Presence</span>
                  <span class="rpc-pill state-{ui.discordStatus.state}">
                    <span class="rpc-dot" aria-hidden="true"></span>
                    <span>{ui.discordStatus.message}</span>
                  </span>
                </span>
                <span class="od">Shows "Listening to Flux" with track title, artist, cover art, and live timestamps on Discord.</span>
              </span>
              <input class="switch" type="checkbox" checked={ui.discordRpc} onchange={(e) => setDiscordRpc(e.currentTarget.checked)} />
            </label>

            {#if ui.discordRpc}
              <form class="discord-id-row" onsubmit={(e) => (e.preventDefault(), saveDiscordId())}>
                <label class="sr" for="discord-client-id">Discord Application Client ID</label>
                <input
                  id="discord-client-id"
                  class="rpc-input"
                  type="text"
                  bind:value={discordIdDraft}
                  placeholder="Paste Discord Application ID (from discord.com/developers)"
                  autocomplete="off"
                  spellcheck="false"
                />
                <button type="submit" class="quiet rpc-save">Save ID</button>
              </form>
            {/if}
          </div>
          {#if profile}
            <label class="opt" class:sel={ui.accountRadio}>
              <input class="switch" type="checkbox" checked={ui.accountRadio} onchange={(e) => setAccountRadio(e.currentTarget.checked)} />
              <span>
                <span class="ol">Radio from my YouTube Music account</span>
                <span class="od">Uses your signed-in taste profile for radio tracks instead of anonymous radio.</span>
              </span>
            </label>
          {/if}
        </div>

        {#if blocked.length}
          <div class="sub-block">
            <h3>Blocked artists</h3>
            <p class="od">Excluded from radio queues and Quick Picks.</p>
            <div class="options">
              {#each blocked as b (b.key)}
                <div class="card-row">
                  <div class="who"><span class="ol">{b.name}</span></div>
                  <button class="quiet" onclick={() => unblock(b.key)}>Allow again</button>
                </div>
              {/each}
            </div>
          </div>
        {/if}

      {:else if active === 'usage'}
        <header class="sec-head">
          <h2>Data Usage</h2>
          <p class="sec-desc">Audio bandwidth streamed by Flux on this device.</p>
        </header>

        {#if used}
          <div class="usage">
            <div class="stat-box">
              <span class="num">{size(used.month)}</span>
              <span class="od">Used in {month}</span>
            </div>
            <div class="stat-box">
              <span class="num">{size(used.total)}</span>
              <span class="od">Total recorded</span>
            </div>
          </div>
        {:else}
          <p class="od">Usage data will appear after streaming audio.</p>
        {/if}

      {:else if active === 'storage'}
        <header class="sec-head">
          <h2>History & Cache</h2>
          <p class="sec-desc">Manage offline song cache, downloaded playlists, and local listening history.</p>
        </header>

        <div class="card-col">
          <div class="who">
            <span class="ol">Automatic song cache</span>
            <span class="od">Songs you play to the end stay cached for instant offline replay. Oldest entries are pruned first.</span>
          </div>
          <div class="pills" role="radiogroup" aria-label="Space for cached songs">
            {#each limits as l (l.v)}
              <button
                role="radio"
                aria-checked={ui.songCacheLimit === l.v}
                class:sel={ui.songCacheLimit === l.v}
                onclick={() => setSongCacheLimit(l.v)}
              >
                <span class="trim">{l.label}</span>
              </button>
            {/each}
          </div>
          {#if saved}
            <div class="line">
              <span class="od">{saved.count} {saved.count === 1 ? 'song' : 'songs'} kept, {size(saved.bytes)}</span>
              {#if saved.count}<button class="quiet" onclick={clearSaved}>Clear cache</button>{/if}
            </div>
          {/if}
        </div>

        {#if layout.phone}
          <label class="opt">
            <span>
              <span class="ol">Download over mobile data</span>
              <span class="od">When off, downloads wait for Wi-Fi.</span>
            </span>
            <input class="switch" type="checkbox" checked={ui.meteredDownloads} onchange={(e) => setMeteredDownloads(e.currentTarget.checked)} />
          </label>
        {/if}

        <div class="card-row">
          <div class="who">
            <span class="ol">Downloads</span>
            <span class="od">
              {downloads.status?.count ?? 0} {downloads.status?.count === 1 ? 'song' : 'songs'}, {size(downloads.status?.bytes ?? 0)} stored offline.
            </span>
          </div>
          {#if downloads.status?.count || downloads.status?.targets.length}
            {#if confirmRemove}
              <div class="btn-pair">
                <button class="quiet" onclick={() => (confirmRemove = false)}>Keep</button>
                <button class="danger" onclick={removeDownloads}>Remove all</button>
              </div>
            {:else}
              <button class="quiet" onclick={() => (confirmRemove = true)}>Remove all</button>
            {/if}
          {/if}
        </div>

        <div class="card-row">
          <div class="who">
            <span class="ol">Listening history</span>
            <span class="od">Clears Quick Picks learning, playback history, and Overview chart logs. Likes and playlists stay intact.</span>
          </div>
          {#if confirmClear}
            <div class="btn-pair">
              <button class="quiet" onclick={() => (confirmClear = false)}>Keep</button>
              <button class="danger" onclick={clearHistory}>Clear history</button>
            </div>
          {:else}
            <button class="quiet" onclick={() => (confirmClear = true)}>Clear</button>
          {/if}
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .settings-shell {
    height: 100%;
    display: grid;
    grid-template-columns: 224px minmax(0, 1fr);
    min-height: 0;
  }

  .subnav {
    padding: 20px 14px;
    border-right: 1px solid var(--border-subtle);
    background: var(--bg-app);
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .nav-group {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .group-title {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    color: var(--text-muted);
    padding: 0 10px 6px;
  }

  .nav-item {
    text-align: left;
    padding: 8px 10px;
    border-radius: 7px;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--text-muted);
    transition: background-color 0.14s var(--ease-out), color 0.14s var(--ease-out);
  }

  .nav-item:hover {
    color: var(--text-primary);
    background: var(--bg-surface);
  }

  .nav-item.active {
    background: var(--bg-elevated);
    color: var(--text-primary);
  }

  .panel {
    min-width: 0;
    min-height: 0;
    padding: 24px 32px 44px;
  }

  .panel-inner {
    max-width: 720px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .sec-head {
    padding-bottom: 12px;
    border-bottom: 1px solid var(--border-subtle);
  }

  .sec-head h2 {
    font-size: 20px;
    font-weight: 700;
    color: var(--text-primary);
  }

  .sec-desc {
    margin: 4px 0 0;
    font-size: 13px;
    color: var(--text-muted);
  }

  /* 7 Theme Preview Cards */
  .theme-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
    gap: 12px;
  }

  .theme-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px;
    border-radius: 10px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    text-align: left;
    transition: border-color 0.15s var(--ease-out), background-color 0.15s var(--ease-out);
  }

  .theme-card:hover {
    border-color: var(--border-strong);
    background: var(--bg-elevated);
  }

  .theme-card.selected {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  .swatch {
    height: 76px;
    border-radius: 7px;
    border: 1px solid transparent;
    display: grid;
    grid-template-columns: 36px 1fr;
    overflow: hidden;
  }

  .sw-side {
    padding: 8px 6px;
    border-right: 1px solid transparent;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .sw-dot {
    width: 10px;
    height: 10px;
    border-radius: 3px;
  }

  .sw-line {
    height: 5px;
    border-radius: 3px;
    width: 100%;
  }

  .sw-line.short {
    width: 70%;
  }

  .sw-main {
    padding: 8px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 6px;
  }

  .sw-card {
    padding: 6px;
    border-radius: 5px;
    border: 1px solid transparent;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .sw-bar {
    width: 24px;
    height: 4px;
    border-radius: 2px;
  }

  .sw-txt {
    width: 68%;
    height: 4px;
    border-radius: 2px;
    opacity: 0.85;
  }

  .sw-txt.muted {
    width: 45%;
    opacity: 0.55;
  }

  .sw-pills {
    display: flex;
    gap: 5px;
    align-items: center;
  }

  .sw-pills span {
    height: 7px;
    border-radius: 3px;
    flex: 1;
  }

  .sw-pills span:last-child {
    flex: 0 0 26px;
  }

  .theme-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .theme-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .theme-name {
    font-size: 13.5px;
    font-weight: 700;
    color: var(--text-primary);
  }

  .theme-check {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--on-accent);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .theme-desc {
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.35;
  }

  /* Option cards & rows */
  .options {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .opt {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 13px 16px;
    border-radius: 10px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    min-height: 54px;
    transition: border-color 0.14s var(--ease-out), background-color 0.14s var(--ease-out);
  }

  .opt:hover {
    background: var(--bg-elevated);
  }

  .opt.sel {
    border-color: var(--accent);
  }

  .discord-card {
    padding: 13px 16px;
    border-radius: 10px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .discord-card.sel {
    border-color: var(--accent);
  }

  .discord-head {
    display: flex;
    align-items: center;
    gap: 14px;
    cursor: pointer;
  }

  .discord-copy {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .discord-title-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .rpc-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    color: var(--text-muted);
  }

  .rpc-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--text-muted);
    flex: none;
  }

  .rpc-pill.state-connected {
    color: #4ade80;
    border-color: rgba(74, 222, 128, 0.35);
    background: rgba(74, 222, 128, 0.1);
  }

  .rpc-pill.state-connected .rpc-dot {
    background: #4ade80;
  }

  .rpc-pill.state-needs_id {
    color: #f59e0b;
    border-color: rgba(245, 158, 11, 0.35);
    background: rgba(245, 158, 11, 0.1);
  }

  .rpc-pill.state-needs_id .rpc-dot {
    background: #f59e0b;
  }

  .rpc-pill.state-error {
    color: #f87171;
    border-color: rgba(248, 113, 113, 0.35);
    background: rgba(248, 113, 113, 0.1);
  }

  .rpc-pill.state-error .rpc-dot {
    background: #f87171;
  }

  .discord-id-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .rpc-input {
    flex: 1;
    min-width: 0;
    height: 32px;
    padding: 0 10px;
    border-radius: 7px;
    background: var(--bg-app);
    border: 1px solid var(--border-subtle);
    color: var(--text-primary);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
    outline: none;
    user-select: text;
  }

  .rpc-input:focus {
    border-color: var(--accent);
  }

  .rpc-save {
    height: 32px;
    padding: 0 12px;
    flex: none;
  }

  .sr {
    position: absolute;
    left: -9999px;
  }

  .opt:has(.switch) > span {
    flex: 1;
  }

  .opt .switch {
    order: 2;
  }

  .opt input:not(.switch) {
    accent-color: var(--accent);
    width: 17px;
    height: 17px;
    flex: none;
  }

  .opt > span {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .ol {
    font-weight: 600;
    font-size: 13.5px;
    color: var(--text-primary);
  }

  .od {
    color: var(--text-muted);
    font-size: 12.5px;
  }

  .card-row {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px 16px;
    border-radius: 10px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    min-height: 62px;
  }

  .card-col {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px 16px;
    border-radius: 10px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
  }

  .who {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .avatar {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    background: var(--bg-elevated);
    flex: none;
  }

  .pill {
    margin-left: 8px;
    padding: 2px 7px;
    border-radius: 5px;
    background: var(--accent-soft);
    color: var(--accent);
    font-size: 11px;
    font-weight: 700;
  }

  .pills {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .pills button {
    height: 34px;
    padding: 0 13px;
    border-radius: 7px;
    font-size: 12.5px;
    font-weight: 600;
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    color: var(--text-muted);
  }

  .pills button:hover {
    color: var(--text-primary);
  }

  .pills button.sel {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }

  .line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .btn-pair {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: none;
  }

  .filled,
  .quiet,
  .danger {
    flex: none;
    height: 36px;
    padding: 0 14px;
    border-radius: 8px;
    font-size: 13px;
    font-weight: 600;
  }

  .filled {
    background: var(--accent);
    color: var(--on-accent);
  }

  .filled:hover {
    opacity: 0.92;
  }

  .quiet {
    color: var(--text-primary);
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
  }

  .quiet:hover {
    border-color: var(--border-strong);
  }

  .danger {
    background: #dc2626;
    color: #ffffff;
  }

  .usage {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }

  .stat-box {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 16px;
    border-radius: 10px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
  }

  .num {
    font-size: 24px;
    font-weight: 800;
    letter-spacing: -0.025em;
    font-variant-numeric: tabular-nums;
  }

  .picker {
    padding: 10px;
    border-radius: 10px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
  }

  .filter {
    width: 100%;
    height: 34px;
    padding: 0 10px;
    margin-bottom: 6px;
    border-radius: 7px;
    border: 1px solid var(--border-subtle);
    background: var(--bg-elevated);
    color: var(--text-primary);
  }

  .rows {
    max-height: 280px;
    overflow-y: auto;
  }

  .prow {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 36px;
    padding: 0 8px;
    border-radius: 6px;
  }

  .prow:hover {
    background: var(--bg-elevated);
  }

  .prow input {
    accent-color: var(--accent);
    width: 15px;
    height: 15px;
    flex: none;
  }

  .prow .ellipsis {
    flex: 1;
    min-width: 0;
  }

  .count {
    font-variant-numeric: tabular-nums;
  }

  .none {
    padding: 8px;
  }

  .sub-block {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 8px;
  }

  .sub-block h3 {
    font-size: 14px;
    font-weight: 700;
  }

  .sk-box {
    height: 64px;
    border-radius: 10px;
  }

  @media (max-width: 780px) {
    .settings-shell {
      grid-template-columns: 1fr;
      grid-template-rows: auto 1fr;
    }

    .subnav {
      flex-direction: row;
      overflow-x: auto;
      padding: 12px 16px;
      border-right: 0;
      border-bottom: 1px solid var(--border-subtle);
      gap: 6px;
    }

    .nav-group {
      flex-direction: row;
      gap: 4px;
      flex: none;
    }

    .group-title {
      display: none;
    }

    .nav-item {
      white-space: nowrap;
      padding: 6px 12px;
    }

    .panel {
      padding: 16px 16px 32px;
    }
  }
</style>
