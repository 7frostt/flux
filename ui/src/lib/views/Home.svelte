<script lang="ts">
  import { api, artistLine, artistLinks, fmtTime, img, type HistoryEntry, type HomeCard, type QuickPicks, type Track } from '../api'
  import { untrack } from 'svelte'
  import {
    capSet,
    go,
    homeFeed,
    listeningLog,
    openAddMenu,
    openArtist,
    openArtistNamed,
    openLyrics,
    openNowPlaying,
    player,
    playList,
    playRadio,
    playYtPlaylist,
    prefetchOnHover,
    quickPicksCache as cache,
    savedPicks,
    setNpTab,
    setTimeframe,
    toggleLike,
    ui,
    type Timeframe,
  } from '../state.svelte'
  import AlbumCard from '../components/AlbumCard.svelte'
  import ArtistLinks from '../components/ArtistLinks.svelte'
  import Icon from '../components/Icon.svelte'
  import Progress from '../components/Progress.svelte'
  import ShelfRow from '../components/ShelfRow.svelte'

  // ---- Data sources --------------------------------------------------------
  let key = $state(untrack(() => ui.recent[0]?.id ?? ''))
  let recentShown = $state(untrack(() => ui.recent.slice(0, 12)))
  $effect(() => {
    const first = ui.recent[0]?.id ?? ''
    if (!key && first) key = first
    if (!recentShown.length && ui.recent.length) recentShown = ui.recent.slice(0, 12)
  })

  let qp = $state<QuickPicks | null>(null)
  let loadingPicks = $state(false)
  $effect(() => {
    const k = key
    if (cache.has(k)) {
      qp = cache.get(k)!
      return
    }
    const saved = untrack(() => qp) ?? savedPicks.get()
    if (saved) qp = saved
    loadingPicks = !saved
    api
      .quickPicks()
      .then((r) => {
        capSet(cache, k, r, 10)
        savedPicks.set(r)
        if (key === k) qp = r
      })
      .catch(() => {})
      .finally(() => (loadingPicks = false))
  })

  let dbHistory = $state<HistoryEntry[]>([])
  let loadingHistory = $state(true)
  $effect(() => {
    void player.current?.id
    void ui.synced
    api
      .history(500)
      .then((h) => (dbHistory = h))
      .catch(() => {})
      .finally(() => (loadingHistory = false))
  })

  $effect(() => {
    if (homeFeed.shelves && Date.now() - homeFeed.at < 3600_000) return
    api.homeFeed().then((s) => Object.assign(homeFeed, { shelves: s, at: Date.now() })).catch(() => {})
  })

  const fresh = $derived(ui.recent.length === 0)
  const shelves = $derived(
    (homeFeed.shelves ?? []).filter(
      (s) => fresh || (!s.songs.length && s.cards.length && !/community|from your library/i.test(s.title)),
    ),
  )

  const asCard = (c: Extract<HomeCard, { type: 'playlist' }>) =>
    ({ id: c.id, title: c.title, kind: 'Playlist', year: null, artists: [], thumb: c.thumb })

  // ---- Combined real play records (SQLite history + local 30s+ log) --------
  interface PlayRecord {
    id: string
    title: string
    artist: string
    artistId: string | null
    duration: number
    playedAt: number
  }

  const allPlays = $derived.by((): PlayRecord[] => {
    const combined: PlayRecord[] = []
    for (const h of dbHistory) {
      if (h.outcome === 'skipped_early') continue
      combined.push({
        id: h.track.id,
        title: h.track.title,
        artist: h.track.artists[0] ?? 'Unknown artist',
        artistId: h.track.artist_id ?? null,
        duration: h.track.duration && h.track.duration > 0 ? h.track.duration : 180,
        playedAt: h.played_at,
      })
    }
    for (const e of listeningLog.entries) {
      const dup = combined.some((x) => x.id === e.id && Math.abs(x.playedAt - e.playedAt) < 90)
      if (!dup) combined.push(e)
    }
    return combined.sort((a, b) => b.playedAt - a.playedAt)
  })

  const filteredPlays = $derived.by(() => {
    const nowSec = Math.floor(Date.now() / 1000)
    if (ui.timeframe === '7d') return allPlays.filter((p) => nowSec - p.playedAt <= 7 * 86400)
    if (ui.timeframe === '30d') return allPlays.filter((p) => nowSec - p.playedAt <= 30 * 86400)
    return allPlays
  })

  const totalPlays = $derived(filteredPlays.length)
  const totalSeconds = $derived(filteredPlays.reduce((acc, p) => acc + p.duration, 0))
  const formattedHours = $derived.by(() => {
    if (totalSeconds === 0) return '0 min'
    const mins = Math.round(totalSeconds / 60)
    if (mins < 60) return `${mins} min`
    return `${(totalSeconds / 3600).toFixed(1)} hrs`
  })

  // ---- Curved SVG Activity Chart series ------------------------------------
  interface ChartPoint {
    label: string
    plays: number
    minutes: number
  }

  const chartSeries = $derived.by((): ChartPoint[] => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const dayMs = 86400_000

    if (ui.timeframe === '7d') {
      const pts: ChartPoint[] = []
      for (let i = 6; i >= 0; i--) {
        const start = today.getTime() - i * dayMs
        const end = start + dayMs
        const slice = filteredPlays.filter((p) => p.playedAt * 1000 >= start && p.playedAt * 1000 < end)
        const d = new Date(start)
        pts.push({
          label: d.toLocaleDateString('en-US', { weekday: 'short' }),
          plays: slice.length,
          minutes: Math.round(slice.reduce((s, p) => s + p.duration, 0) / 60),
        })
      }
      return pts
    }

    if (ui.timeframe === '30d') {
      const buckets = 10
      const spanDays = 3
      const pts: ChartPoint[] = []
      for (let i = buckets - 1; i >= 0; i--) {
        const end = today.getTime() + dayMs - i * spanDays * dayMs
        const start = end - spanDays * dayMs
        const slice = filteredPlays.filter((p) => p.playedAt * 1000 >= start && p.playedAt * 1000 < end)
        const d = new Date(start)
        pts.push({
          label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          plays: slice.length,
          minutes: Math.round(slice.reduce((s, p) => s + p.duration, 0) / 60),
        })
      }
      return pts
    }

    // All Time: 8 evenly spaced buckets from oldest play to today (or last 7 days if sparse)
    const buckets = 8
    const endMs = today.getTime() + dayMs
    const oldestSec = filteredPlays.length ? filteredPlays[filteredPlays.length - 1].playedAt : Math.floor((endMs - 7 * dayMs) / 1000)
    const minSpan = 7 * dayMs
    const startBase = Math.min(endMs - minSpan, oldestSec * 1000)
    const step = Math.max(dayMs, (endMs - startBase) / buckets)
    const pts: ChartPoint[] = []
    for (let i = 0; i < buckets; i++) {
      const start = startBase + i * step
      const end = start + step
      const slice = filteredPlays.filter((p) => p.playedAt * 1000 >= start && p.playedAt * 1000 < end)
      const d = new Date(start)
      pts.push({
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        plays: slice.length,
        minutes: Math.round(slice.reduce((s, p) => s + p.duration, 0) / 60),
      })
    }
    return pts
  })

  const CHART_W = 460
  const CHART_H = 128
  const PAD_X = 14
  const PAD_TOP = 16
  const PAD_BOT = 14

  const chartCoords = $derived.by(() => {
    const maxVal = Math.max(1, ...chartSeries.map((p) => p.minutes))
    const n = chartSeries.length
    const usableW = CHART_W - PAD_X * 2
    const usableH = CHART_H - PAD_TOP - PAD_BOT
    return chartSeries.map((pt, i) => ({
      ...pt,
      x: PAD_X + (n > 1 ? (i / (n - 1)) * usableW : usableW / 2),
      y: PAD_TOP + usableH - (pt.minutes / maxVal) * usableH,
    }))
  })

  function smoothLinePath(pts: { x: number; y: number }[]): string {
    if (pts.length === 0) return ''
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i]
      const p1 = pts[i + 1]
      const cx = ((p0.x + p1.x) / 2).toFixed(1)
      d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`
    }
    return d
  }

  const linePath = $derived(smoothLinePath(chartCoords))
  const areaPath = $derived.by(() => {
    if (!chartCoords.length) return ''
    const last = chartCoords[chartCoords.length - 1]
    const first = chartCoords[0]
    const base = CHART_H - PAD_BOT
    return `${linePath} L ${last.x.toFixed(1)} ${base} L ${first.x.toFixed(1)} ${base} Z`
  })

  let hoveredPoint = $state<number | null>(null)
  const activePointIdx = $derived.by(() => {
    if (hoveredPoint !== null && hoveredPoint < chartCoords.length) return hoveredPoint
    for (let i = chartCoords.length - 1; i >= 0; i--) {
      if (chartCoords[i].minutes > 0) return i
    }
    return Math.max(0, chartCoords.length - 1)
  })
  const activePoint = $derived(chartCoords[activePointIdx] ?? null)

  // ---- Top 4 Artists breakdown ---------------------------------------------
  const topArtists = $derived.by(() => {
    const map = new Map<string, { name: string; artistId: string | null; plays: number; minutes: number }>()
    for (const p of filteredPlays) {
      const keyName = p.artist.toLowerCase()
      const existing = map.get(keyName)
      if (existing) {
        existing.plays += 1
        existing.minutes += Math.round(p.duration / 60)
        if (!existing.artistId && p.artistId) existing.artistId = p.artistId
      } else {
        map.set(keyName, { name: p.artist, artistId: p.artistId, plays: 1, minutes: Math.round(p.duration / 60) })
      }
    }
    const sorted = [...map.values()].sort((a, b) => b.plays - a.plays || b.minutes - a.minutes).slice(0, 4)
    const maxPlays = sorted[0]?.plays ?? 1
    const total = filteredPlays.length || 1
    return sorted.map((a) => ({
      ...a,
      pctOfTop: Math.max(8, Math.round((a.plays / maxPlays) * 100)),
      share: Math.round((a.plays / total) * 100),
    }))
  })

  // ---- Weekly Activity (Mon..Sun vertical pill bars) -----------------------
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const todayMonIndex = (new Date().getDay() + 6) % 7 // Mon=0 .. Sun=6

  const weeklyBars = $derived.by(() => {
    const mins = [0, 0, 0, 0, 0, 0, 0]
    const counts = [0, 0, 0, 0, 0, 0, 0]
    for (const p of filteredPlays) {
      const idx = (new Date(p.playedAt * 1000).getDay() + 6) % 7
      mins[idx] += p.duration / 60
      counts[idx] += 1
    }
    const maxMin = Math.max(1, ...mins)
    return DAYS.map((day, idx) => ({
      day,
      isToday: idx === todayMonIndex,
      minutes: Math.round(mins[idx]),
      plays: counts[idx],
      heightPct: mins[idx] > 0 ? Math.max(14, Math.round((mins[idx] / maxMin) * 100)) : 8,
    }))
  })

  // ---- Quick Picks / Recently Played 2-col numbered list (01..08) ----------
  let listMode = $state<'picks' | 'recent'>('picks')
  const picks = $derived(qp?.picks ?? [])
  const numberedTracks = $derived.by((): Track[] => {
    if (listMode === 'recent' || (!picks.length && recentShown.length)) {
      return recentShown.slice(0, 8)
    }
    return picks.slice(0, 8)
  })

  const upNextSlice = $derived(player.queue.slice(player.index + 1, player.index + 6))

  const tfOptions: { id: Timeframe; label: string }[] = [
    { id: '7d', label: '7D' },
    { id: '30d', label: '30D' },
    { id: 'all', label: 'All' },
  ]
  const tfLabel = $derived(
    ui.timeframe === '7d' ? 'Last 7 days' : ui.timeframe === '30d' ? 'Last 30 days' : 'All time',
  )

  function openQueueView() {
    setNpTab('next')
    openNowPlaying()
  }
</script>

<div class="page scroll">
  <!-- Compact mobile/tablet header controls -->
  <div class="compact-bar">
    <h1 class="compact-title">Overview</h1>
    <div class="tf-mini" role="tablist" aria-label="Timeframe">
      {#each tfOptions as tf (tf.id)}
        <button
          role="tab"
          aria-selected={ui.timeframe === tf.id}
          class:active={ui.timeframe === tf.id}
          onclick={() => setTimeframe(tf.id)}
        >
          {tf.label}
        </button>
      {/each}
    </div>
  </div>

  <div class="dashboard">
    <!-- Main 2-column Bento Grid -->
    <div class="bento">
      <!-- 1. Listening Stats Card (Top-Left, wide) -->
      <section class="card stats-card" aria-label="Listening statistics">
        <div class="card-head">
          <div>
            <h2>Listening Activity</h2>
            <p class="card-sub">{tfLabel}</p>
          </div>
          {#if activePoint}
            <div class="point-readout">
              <span class="pr-label">{activePoint.label}</span>
              <span class="pr-val">{activePoint.minutes} min · {activePoint.plays} {activePoint.plays === 1 ? 'play' : 'plays'}</span>
            </div>
          {/if}
        </div>

        <div class="metric-row">
          <div class="metric">
            <span class="m-num">{totalPlays}</span>
            <span class="m-label">{totalPlays === 1 ? 'track played' : 'tracks played'}</span>
          </div>
          <div class="metric-sep" aria-hidden="true"></div>
          <div class="metric">
            <span class="m-num">{formattedHours}</span>
            <span class="m-label">listening time</span>
          </div>
        </div>

        <div class="chart-wrap">
          <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} class="chart" role="img" aria-label="Listening activity chart">
            <defs>
              <linearGradient id="fluxAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.22" />
                <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.0" />
              </linearGradient>
            </defs>
            <!-- Subtle horizontal guide lines -->
            <line x1={PAD_X} y1={PAD_TOP} x2={CHART_W - PAD_X} y2={PAD_TOP} class="grid-line" />
            <line x1={PAD_X} y1={CHART_H / 2} x2={CHART_W - PAD_X} y2={CHART_H / 2} class="grid-line" />
            <line x1={PAD_X} y1={CHART_H - PAD_BOT} x2={CHART_W - PAD_X} y2={CHART_H - PAD_BOT} class="grid-line" />

            {#if areaPath}
              <path d={areaPath} fill="url(#fluxAreaGrad)" />
            {/if}
            {#if linePath}
              <path d={linePath} fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" />
            {/if}

            {#each chartCoords as pt, idx (idx)}
              {@const isActive = idx === activePointIdx}
              {#if isActive}
                <line x1={pt.x} y1={pt.y} x2={pt.x} y2={CHART_H - PAD_BOT} class="guide-active" />
                <circle cx={pt.x} cy={pt.y} r="7" fill="var(--accent-soft)" />
                <circle cx={pt.x} cy={pt.y} r="3.5" fill="var(--accent)" stroke="var(--bg-surface)" stroke-width="1.5" />
              {/if}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <circle
                cx={pt.x}
                cy={pt.y}
                r="14"
                fill="transparent"
                class="hit-pt"
                onmouseenter={() => (hoveredPoint = idx)}
                onmouseleave={() => (hoveredPoint = null)}
              />
            {/each}
          </svg>
          <div class="x-labels">
            {#each chartCoords as pt, idx (idx)}
              {#if chartCoords.length <= 7 || idx === 0 || idx === chartCoords.length - 1 || idx % 3 === 0}
                <span class:active={idx === activePointIdx}>{pt.label}</span>
              {/if}
            {/each}
          </div>
        </div>
        {#if !loadingHistory && totalPlays === 0}
          <p class="empty-note">Play songs past 30 seconds to log listening activity in this window.</p>
        {/if}
      </section>

      <!-- 2. Top Artists Breakdown Card (Top-Middle) -->
      <section class="card artists-card" aria-label="Top artists">
        <div class="card-head">
          <div>
            <h2>Top Artists</h2>
            <p class="card-sub">By play share</p>
          </div>
        </div>

        {#if topArtists.length}
          <div class="artist-bars">
            {#each topArtists as a (a.name)}
              <div class="abar-item">
                <div class="abar-top">
                  <button
                    class="abar-name ellipsis"
                    onclick={() => (a.artistId ? openArtist(a.artistId) : openArtistNamed(a.name))}
                  >
                    {a.name}
                  </button>
                  <span class="abar-meta">{a.plays} {a.plays === 1 ? 'play' : 'plays'} · {a.share}%</span>
                </div>
                <div class="abar-track">
                  <div class="abar-fill" style:width={`${a.pctOfTop}%`}></div>
                </div>
              </div>
            {/each}
          </div>
        {:else if loadingHistory}
          <div class="sk-stack" aria-busy="true">
            {#each Array(4) as _, i (i)}
              <div class="skeleton sk-bar"></div>
            {/each}
          </div>
        {:else}
          <div class="card-empty">
            <p>No artist plays recorded yet for {tfLabel.toLowerCase()}.</p>
          </div>
        {/if}
      </section>

      <!-- 3. Weekly Activity Card (Bottom-Left) -->
      <section class="card weekly-card" aria-label="Weekly activity">
        <div class="card-head">
          <div>
            <h2>Weekly Activity</h2>
            <p class="card-sub">Minutes by day</p>
          </div>
        </div>

        <div class="week-grid">
          {#each weeklyBars as b (b.day)}
            <div class="day-col" class:today={b.isToday} title={`${b.day}: ${b.minutes} min (${b.plays} plays)`}>
              <span class="day-val">{b.minutes > 0 ? `${b.minutes}m` : ''}</span>
              <div class="pill-track">
                <div class="pill-fill" style:height={`${b.heightPct}%`}></div>
              </div>
              <span class="day-lbl">{b.day}</span>
            </div>
          {/each}
        </div>
      </section>

      <!-- 4. Quick Picks / Recently Played Card (Bottom-Middle, wide) -->
      <section class="card picks-card" aria-label="Quick picks and recently played">
        <div class="card-head">
          <div>
            <h2>{listMode === 'recent' ? 'Recently Played' : 'Quick Picks'}</h2>
            <p class="card-sub">Click any track to play immediately</p>
          </div>
          <div class="seg" role="tablist" aria-label="Track list source">
            <button
              role="tab"
              aria-selected={listMode === 'picks'}
              class:active={listMode === 'picks'}
              onclick={() => (listMode = 'picks')}
            >
              Quick Picks
            </button>
            <button
              role="tab"
              aria-selected={listMode === 'recent'}
              class:active={listMode === 'recent'}
              onclick={() => (listMode = 'recent')}
            >
              Recent
            </button>
          </div>
        </div>

        {#if loadingPicks && !numberedTracks.length}
          <div class="num-grid" aria-busy="true">
            {#each Array(8) as _, idx (idx)}
              <div class="sk-numrow">
                <span class="skeleton sk-sq"></span>
                <span class="sk-lines">
                  <span class="skeleton sk-l1"></span>
                  <span class="skeleton sk-l2"></span>
                </span>
              </div>
            {/each}
          </div>
        {:else if numberedTracks.length}
          <div class="num-grid">
            {#each numberedTracks as t, i (t.id)}
              {@const isCurrent = player.current?.id === t.id}
              <button
                class="num-item"
                class:playing={isCurrent}
                use:prefetchOnHover={t.id}
                onclick={() => (listMode === 'recent' ? playRadio(t) : playList(picks.length ? picks : numberedTracks, i))}
                oncontextmenu={(e) => openAddMenu([t], e)}
              >
                <span class="idx">{String(i + 1).padStart(2, '0')}</span>
                {#if t.thumb}
                  <img class="cover sq" src={img(t.thumb)} alt="" width="38" height="38" loading="lazy" decoding="async" />
                {:else}
                  <div class="cover sq"></div>
                {/if}
                <span class="ntext">
                  <span class="ntitle ellipsis">{t.title}</span>
                  <span class="nartist ellipsis">{artistLine(t)}</span>
                </span>
              </button>
            {/each}
          </div>
        {:else}
          <div class="card-empty">
            <p>Start with a song you like. Flux queues matching tracks automatically.</p>
            <button class="accent-btn" onclick={() => go('search')}>
              <Icon name="search" size={14} /><span>Search music</span>
            </button>
          </div>
        {/if}
      </section>
    </div>

    <!-- 5. Right Sidebar Panel (Up Next + Now Playing Card) -->
    <aside class="right-panel" aria-label="Queue and now playing">
      <section class="card upnext-card">
        <div class="card-head compact">
          <div class="un-head">
            <h2>Up Next</h2>
            <span class="count-pill">{player.upNext.length}</span>
          </div>
          {#if player.current}
            <button class="text-link" onclick={openQueueView}>Queue</button>
          {/if}
        </div>

        {#if upNextSlice.length}
          <div class="un-list">
            {#each upNextSlice as q, i (q.id + '-' + i)}
              <button
                class="un-row"
                use:prefetchOnHover={q.id}
                onclick={() => api.jump(player.index + 1 + i)}
                oncontextmenu={(e) => openAddMenu([q], e)}
              >
                {#if q.thumb}
                  <img class="cover un-art" src={img(q.thumb)} alt="" width="36" height="36" loading="lazy" decoding="async" />
                {:else}
                  <div class="cover un-art"></div>
                {/if}
                <span class="un-text">
                  <span class="un-title ellipsis">{q.title}</span>
                  <span class="un-artist ellipsis">{artistLine(q)}</span>
                </span>
                <span class="un-dur">{fmtTime(q.duration)}</span>
              </button>
            {/each}
          </div>
        {:else}
          <p class="empty-note">Nothing queued yet. Play a track to populate Up Next.</p>
        {/if}
      </section>

      <section class="card np-card" aria-label="Now playing card">
        <div class="card-head compact">
          <h2>Now Playing</h2>
          {#if player.current}
            <button class="text-link" onclick={openLyrics}>Lyrics</button>
          {/if}
        </div>

        {#if player.current}
          {@const cur = player.current}
          <button class="np-art-btn" onclick={openNowPlaying} aria-label={`Open full Now Playing view for ${cur.title}`}>
            {#if cur.cover || cur.thumb}
              <img class="cover np-art" src={img(cur.cover ?? cur.thumb, true)} alt={`${cur.title} cover`} decoding="async" />
            {:else}
              <div class="cover np-art"></div>
            {/if}
          </button>

          <div class="np-meta">
            <div class="np-titles">
              <button class="np-title ellipsis" onclick={openNowPlaying}>{cur.title}</button>
              <span class="np-artist ellipsis"><ArtistLinks artists={artistLinks(cur)} /></span>
            </div>
            <button
              class="icon-btn"
              class:on={player.liked}
              aria-pressed={player.liked}
              aria-label={player.liked ? 'Remove from Liked songs' : 'Add to Liked songs'}
              onclick={toggleLike}
            >
              <Icon name={player.liked ? 'heart' : 'heartOutline'} size={17} />
            </button>
          </div>

          <div class="np-scrub">
            <Progress />
            <div class="np-times">
              <span>{fmtTime(player.position)}</span>
              <span>{fmtTime(player.duration)}</span>
            </div>
          </div>

          <div class="np-controls">
            <button class="icon-btn" aria-label="Previous" onclick={() => api.previous()}>
              <Icon name="prev" size={18} />
            </button>
            <button
              class="np-play"
              aria-label={player.paused ? 'Play' : 'Pause'}
              onclick={() => api.togglePause()}
            >
              <Icon name={player.paused ? 'play' : 'pause'} size={19} />
            </button>
            <button class="icon-btn" aria-label="Next" onclick={() => api.next()}>
              <Icon name="next" size={18} />
            </button>
          </div>
        {:else}
          <div class="np-empty">
            <div class="np-placeholder" aria-hidden="true">
              <Icon name="disc" size={28} />
            </div>
            <p>Pick a track from Quick Picks or Search to start playing.</p>
          </div>
        {/if}
      </section>
    </aside>
  </div>

  <!-- YouTube Music Discover Shelves below the Overview Dashboard -->
  {#if shelves.length}
    <div class="shelves">
      {#each shelves as shelf (shelf.title)}
        {#if shelf.cards.length}
          <ShelfRow title={shelf.title}>
            {#each shelf.cards as c (c.id)}
              {#if c.type === 'album'}
                <AlbumCard album={c} showArtist />
              {:else}
                <AlbumCard
                  album={asCard(c)}
                  subtitle={c.subtitle}
                  badge={/mix/i.test(c.title) ? 'Mix' : 'Playlist'}
                  onplay={() => playYtPlaylist(c.id)}
                  onopen={() => playYtPlaylist(c.id)}
                />
              {/if}
            {/each}
          </ShelfRow>
        {/if}
      {/each}
    </div>
  {/if}
</div>

<style>
  .page {
    height: 100%;
    padding: 20px 24px 36px;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .compact-bar {
    display: none;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .compact-title {
    font-size: 20px;
    font-weight: 700;
  }

  .tf-mini {
    display: inline-flex;
    gap: 2px;
    padding: 3px;
    border-radius: 8px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
  }

  .tf-mini button {
    height: 26px;
    padding: 0 9px;
    border-radius: 6px;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--text-muted);
  }

  .tf-mini button.active {
    background: var(--bg-elevated);
    color: var(--text-primary);
  }

  @media (max-width: 960px) {
    .compact-bar {
      display: flex;
    }
  }

  /* Main Dashboard Split: Bento Grid + Right Panel */
  .dashboard {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 304px;
    gap: 16px;
    align-items: start;
  }

  .bento {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 16px;
    min-width: 0;
  }

  .stats-card {
    grid-column: span 7;
  }

  .artists-card {
    grid-column: span 5;
  }

  .weekly-card {
    grid-column: span 5;
  }

  .picks-card {
    grid-column: span 7;
  }

  .card {
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-radius: 12px;
    padding: 18px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: 0;
  }

  .card-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .card-head.compact {
    align-items: center;
  }

  .card h2 {
    font-size: 14.5px;
    font-weight: 700;
    color: var(--text-primary);
    letter-spacing: -0.015em;
  }

  .card-sub {
    margin: 2px 0 0;
    font-size: 12px;
    color: var(--text-muted);
  }

  /* 1. Listening Stats */
  .point-readout {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 1px;
    text-align: right;
  }

  .pr-label {
    font-size: 11px;
    font-weight: 700;
    color: var(--accent);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .pr-val {
    font-size: 12px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .metric-row {
    display: flex;
    align-items: center;
    gap: 20px;
  }

  .metric {
    display: flex;
    align-items: baseline;
    gap: 7px;
  }

  .m-num {
    font-size: 26px;
    font-weight: 800;
    letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums;
    color: var(--text-primary);
  }

  .m-label {
    font-size: 12.5px;
    color: var(--text-muted);
  }

  .metric-sep {
    width: 1px;
    height: 22px;
    background: var(--border-subtle);
  }

  .chart-wrap {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .chart {
    width: 100%;
    height: 128px;
    display: block;
    overflow: visible;
  }

  .grid-line {
    stroke: var(--border-subtle);
    stroke-width: 1;
  }

  .guide-active {
    stroke: var(--accent);
    stroke-width: 1;
    stroke-dasharray: 3 3;
    opacity: 0.6;
  }

  .hit-pt {
    cursor: pointer;
  }

  .x-labels {
    display: flex;
    justify-content: space-between;
    padding: 0 8px;
    font-size: 11px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .x-labels .active {
    color: var(--text-primary);
    font-weight: 700;
  }

  /* 2. Top Artists */
  .artist-bars {
    display: flex;
    flex-direction: column;
    gap: 14px;
    flex: 1;
    justify-content: center;
  }

  .abar-item {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .abar-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .abar-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
    text-align: left;
    min-width: 0;
  }

  .abar-name:hover {
    color: var(--accent);
  }

  .abar-meta {
    font-size: 11.5px;
    color: var(--text-muted);
    flex: none;
    font-variant-numeric: tabular-nums;
  }

  .abar-track {
    height: 6px;
    border-radius: 999px;
    background: var(--bg-elevated);
    overflow: hidden;
  }

  .abar-fill {
    height: 100%;
    border-radius: 999px;
    background: var(--accent);
    transition: width 0.35s var(--ease-out);
  }

  /* 3. Weekly Activity */
  .week-grid {
    flex: 1;
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 8px;
    align-items: end;
    min-height: 158px;
    padding-top: 6px;
  }

  .day-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    height: 100%;
  }

  .day-val {
    font-size: 10.5px;
    color: var(--text-muted);
    height: 14px;
    font-variant-numeric: tabular-nums;
  }

  .pill-track {
    flex: 1;
    width: 14px;
    border-radius: 999px;
    background: var(--bg-elevated);
    display: flex;
    align-items: flex-end;
    overflow: hidden;
    padding: 2px;
  }

  .pill-fill {
    width: 100%;
    border-radius: 999px;
    background: var(--border-strong);
    transition: height 0.35s var(--ease-out), background-color 0.2s var(--ease-out);
  }

  .day-col:hover .pill-fill {
    background: var(--text-muted);
  }

  .day-col.today .pill-fill {
    background: var(--accent);
  }

  .day-lbl {
    font-size: 11px;
    font-weight: 600;
    color: var(--text-muted);
  }

  .day-col.today .day-lbl {
    color: var(--accent);
    font-weight: 700;
  }

  /* 4. Quick Picks / Recent 2-column numbered track list */
  .seg {
    display: inline-flex;
    gap: 2px;
    padding: 3px;
    border-radius: 8px;
    background: var(--bg-app);
    border: 1px solid var(--border-subtle);
    flex: none;
  }

  .seg button {
    height: 26px;
    padding: 0 10px;
    border-radius: 6px;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--text-muted);
  }

  .seg button.active {
    background: var(--bg-elevated);
    color: var(--text-primary);
  }

  .num-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 12px;
  }

  .num-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 8px;
    border-radius: 8px;
    border: 1px solid transparent;
    text-align: left;
    min-width: 0;
    transition: background-color 0.14s var(--ease-out), border-color 0.14s var(--ease-out);
  }

  .num-item:hover {
    background: var(--bg-elevated);
  }

  .num-item.playing {
    background: var(--accent-soft);
    border-color: color-mix(in srgb, var(--accent) 28%, transparent);
  }

  .idx {
    font-size: 11.5px;
    font-weight: 700;
    color: var(--text-muted);
    width: 18px;
    flex: none;
    font-variant-numeric: tabular-nums;
  }

  .num-item.playing .idx,
  .num-item.playing .ntitle {
    color: var(--accent);
  }

  .sq {
    width: 38px;
    height: 38px;
    border-radius: 6px;
    flex: none;
    border: 1px solid var(--border-subtle);
  }

  .ntext {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
  }

  .ntitle {
    font-size: 13px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .nartist {
    font-size: 11.5px;
    color: var(--text-muted);
  }

  /* 5. Right Panel: Up Next + Now Playing */
  .right-panel {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
  }

  .un-head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .count-pill {
    font-size: 11px;
    font-weight: 700;
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--bg-elevated);
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .text-link {
    font-size: 12px;
    font-weight: 600;
    color: var(--accent);
  }

  .text-link:hover {
    text-decoration: underline;
  }

  .un-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .un-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 5px 6px;
    margin: 0 -6px;
    border-radius: 7px;
    text-align: left;
    min-width: 0;
    transition: background-color 0.14s var(--ease-out);
  }

  .un-row:hover {
    background: var(--bg-elevated);
  }

  .un-art {
    width: 36px;
    height: 36px;
    border-radius: 6px;
    flex: none;
    border: 1px solid var(--border-subtle);
  }

  .un-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
  }

  .un-title {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .un-artist {
    font-size: 11.5px;
    color: var(--text-muted);
  }

  .un-dur {
    font-size: 11.5px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
    flex: none;
  }

  /* Now Playing Vertical Card */
  .np-art-btn {
    display: block;
    width: 100%;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid var(--border-subtle);
  }

  .np-art {
    width: 100%;
    aspect-ratio: 1;
    display: block;
    object-fit: cover;
    transition: transform 0.28s var(--ease-out);
  }

  .np-art-btn:hover .np-art {
    transform: scale(1.02);
  }

  .np-meta {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .np-titles {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
  }

  .np-title {
    text-align: left;
    font-size: 14.5px;
    font-weight: 700;
    color: var(--text-primary);
  }

  .np-title:hover {
    text-decoration: underline;
  }

  .np-artist {
    font-size: 12.5px;
    color: var(--text-muted);
  }

  .np-scrub {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .np-times {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .np-controls {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
  }

  .np-controls .icon-btn {
    color: var(--text-primary);
  }

  .np-play {
    width: 42px;
    height: 42px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--on-accent);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: opacity 0.14s var(--ease-out), transform 0.12s var(--ease-out);
  }

  .np-play:hover {
    opacity: 0.92;
  }

  .np-play:active {
    transform: scale(0.94);
  }

  .np-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 10px;
    padding: 20px 8px;
    color: var(--text-muted);
    font-size: 12.5px;
  }

  .np-empty p {
    margin: 0;
  }

  .np-placeholder {
    width: 60px;
    height: 60px;
    border-radius: 10px;
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
  }

  /* Shared empty / loading states */
  .empty-note {
    margin: 0;
    font-size: 12.5px;
    color: var(--text-muted);
  }

  .card-empty {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
    padding: 8px 0;
    color: var(--text-muted);
    font-size: 13px;
  }

  .card-empty p {
    margin: 0;
  }

  .accent-btn {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 36px;
    padding: 0 14px;
    border-radius: 8px;
    background: var(--accent);
    color: var(--on-accent);
    font-size: 13px;
    font-weight: 600;
  }

  .sk-stack {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .sk-bar {
    height: 22px;
    border-radius: 6px;
  }

  .sk-numrow {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 8px;
  }

  .sk-sq {
    width: 38px;
    height: 38px;
    border-radius: 6px;
    flex: none;
  }

  .sk-lines {
    display: flex;
    flex-direction: column;
    gap: 5px;
    flex: 1;
  }

  .sk-l1 {
    height: 12px;
    width: 70%;
    border-radius: 4px;
  }

  .sk-l2 {
    height: 10px;
    width: 45%;
    border-radius: 4px;
  }

  .shelves {
    display: flex;
    flex-direction: column;
    gap: 24px;
    padding-top: 4px;
  }

  /* Responsive breakpoints */
  @media (max-width: 1140px) {
    .dashboard {
      grid-template-columns: 1fr;
    }

    .right-panel {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 900px) {
    .stats-card,
    .artists-card,
    .weekly-card,
    .picks-card {
      grid-column: span 12;
    }
  }

  @media (max-width: 640px) {
    .right-panel {
      grid-template-columns: 1fr;
    }

    .num-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
