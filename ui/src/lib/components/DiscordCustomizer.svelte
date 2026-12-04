<script lang="ts">
  import { artistLine, fmtTime, img, type DiscordStatusDisplay } from '../api'
  import {
    DEFAULT_DISCORD_CONFIG,
    discordConfig,
    player,
    resetDiscordConfig,
    ui,
    updateDiscordConfig,
  } from '../state.svelte'

  // Local draft inputs so typing a Client ID doesn't trigger IPC reconnects per keystroke.
  let clientIdDraft = $state(discordConfig.customClientId)
  let appNameDraft = $state(discordConfig.customAppName)
  let clientIdError = $state<string | null>(null)
  let samplePaused = $state(false)

  $effect(() => {
    clientIdDraft = discordConfig.customClientId
  })

  $effect(() => {
    appNameDraft = discordConfig.customAppName
  })

  function applyClientId() {
    const trimmed = clientIdDraft.trim()
    if (trimmed.length > 0 && (!/^\d{15,22}$/.test(trimmed))) {
      clientIdError = 'Client ID should be a 15 to 22 digit number from the Discord Developer Portal.'
      return
    }
    clientIdError = null
    if (trimmed !== discordConfig.customClientId) {
      updateDiscordConfig({ customClientId: trimmed })
    }
  }

  function clearClientId() {
    clientIdDraft = ''
    clientIdError = null
    if (discordConfig.customClientId !== '') {
      updateDiscordConfig({ customClientId: '' })
    }
  }

  function commitAppName() {
    const trimmed = appNameDraft.trim()
    if (trimmed !== discordConfig.customAppName) {
      updateDiscordConfig({ customAppName: trimmed })
    }
  }

  function onStatusDisplayChange(e: Event) {
    const v = (e.currentTarget as HTMLSelectElement).value as DiscordStatusDisplay
    updateDiscordConfig({ statusDisplay: v })
  }

  const hasLiveTrack = $derived(player.current !== null)
  const previewPaused = $derived(hasLiveTrack ? player.paused : samplePaused)
  const previewTitle = $derived(player.current?.title || 'Midnight City')
  const previewArtist = $derived(
    player.current ? artistLine(player.current) || 'Unknown Artist' : 'M83',
  )
  const previewAlbum = $derived(
    player.current ? player.current.album : "Hurry Up, We're Dreaming",
  )
  const previewCover = $derived(
    player.current ? img(player.current.cover ?? player.current.thumb) : undefined,
  )
  const previewPos = $derived(hasLiveTrack ? player.position : 84)
  const previewDur = $derived(
    hasLiveTrack ? (player.duration || player.current?.duration || 0) : 243,
  )
  const previewPct = $derived(
    previewDur > 0 ? Math.max(0, Math.min(100, (previewPos / previewDur) * 100)) : 0,
  )

  const previewAppName = $derived(appNameDraft.trim() || 'Flux')

  const isVisible = $derived(
    discordConfig.enabled && (!previewPaused || discordConfig.showWhenPaused),
  )

  const previewBadge = $derived(
    !isVisible ? 'hidden' : previewPaused ? 'paused' : 'playing',
  )

  const previewBadgeLabel = $derived(
    previewBadge === 'playing'
      ? 'Now playing'
      : previewBadge === 'paused'
        ? 'Paused'
        : 'Hidden',
  )

  const memberStatusTarget = $derived.by(() => {
    if (discordConfig.hideDetails) return previewAppName
    switch (discordConfig.statusDisplay) {
      case 'name':
        return previewAppName
      case 'details':
        return previewTitle
      case 'state':
      default:
        return previewArtist
    }
  })

  const cardDetailsDimmed = $derived(!discordConfig.enabled || discordConfig.hideDetails)
  const clientIdDirty = $derived(clientIdDraft.trim() !== discordConfig.customClientId)

  const isDefault = $derived(
    discordConfig.enabled === DEFAULT_DISCORD_CONFIG.enabled &&
      discordConfig.showWhenPaused === DEFAULT_DISCORD_CONFIG.showWhenPaused &&
      discordConfig.hideDetails === DEFAULT_DISCORD_CONFIG.hideDetails &&
      discordConfig.statusDisplay === DEFAULT_DISCORD_CONFIG.statusDisplay &&
      discordConfig.customClientId === DEFAULT_DISCORD_CONFIG.customClientId &&
      discordConfig.customAppName === DEFAULT_DISCORD_CONFIG.customAppName &&
      discordConfig.showTimestamps === DEFAULT_DISCORD_CONFIG.showTimestamps &&
      discordConfig.showArtwork === DEFAULT_DISCORD_CONFIG.showArtwork &&
      discordConfig.showButton === DEFAULT_DISCORD_CONFIG.showButton,
  )
</script>

<div class="rpc-layout">
  <!-- Left Column: Controls -->
  <div class="rpc-controls">
    <!-- Primary Presence Controls -->
    <div class="control-stack">
      <label class="toggle-card" class:active={discordConfig.enabled}>
        <span class="toggle-copy">
          <span class="title-row">
            <span class="row-title">Rich Presence</span>
            <span class="rpc-pill state-{ui.discordStatus.state}">
              <span class="rpc-dot" aria-hidden="true"></span>
              <span>{ui.discordStatus.message}</span>
            </span>
          </span>
          <span class="row-desc">Show the currently playing song on your Discord profile.</span>
        </span>
        <input
          class="switch"
          type="checkbox"
          checked={discordConfig.enabled}
          onchange={(e) => updateDiscordConfig({ enabled: e.currentTarget.checked })}
        />
      </label>

      <label class="toggle-card" class:dimmed={!discordConfig.enabled}>
        <span class="toggle-copy">
          <span class="row-title">Show when paused</span>
          <span class="row-desc">Keep the card up while the track is paused. The progress bar is dropped rather than left running.</span>
        </span>
        <input
          class="switch"
          type="checkbox"
          checked={discordConfig.showWhenPaused}
          disabled={!discordConfig.enabled}
          onchange={(e) => updateDiscordConfig({ showWhenPaused: e.currentTarget.checked })}
        />
      </label>

      <label class="toggle-card" class:dimmed={!discordConfig.enabled}>
        <span class="toggle-copy">
          <span class="row-title">Hide details</span>
          <span class="row-desc">Say only that music is playing. No title, artist, album, artwork, progress bar, or buttons leave your machine.</span>
        </span>
        <input
          class="switch"
          type="checkbox"
          checked={discordConfig.hideDetails}
          disabled={!discordConfig.enabled}
          onchange={(e) => updateDiscordConfig({ hideDetails: e.currentTarget.checked })}
        />
      </label>
    </div>

    <!-- STATUS Section -->
    <section class="group-section" class:dimmed={!discordConfig.enabled}>
      <h3 class="section-label">STATUS</h3>

      <div class="field-card">
        <div class="field-row">
          <label class="field-copy" for="discord-status-display">
            <span class="row-title">Status text</span>
            <span class="row-desc">Chooses what appears next to "Listening to" in Discord member lists and DMs.</span>
          </label>
          <select
            id="discord-status-display"
            class="rpc-select"
            value={discordConfig.statusDisplay}
            disabled={!discordConfig.enabled || discordConfig.hideDetails}
            onchange={onStatusDisplayChange}
          >
            <option value="name">App Name</option>
            <option value="details">Line 1 · Track Title</option>
            <option value="state">Line 2 · Artist</option>
          </select>
        </div>

        <div class="field-divider"></div>

        <div class="custom-app-block">
          <div class="custom-inputs">
            <label class="input-group">
              <span class="input-label">Custom Client ID <span class="opt-tag">Optional</span></span>
              <div class="id-input-row">
                <input
                  type="text"
                  inputmode="numeric"
                  class="rpc-input"
                  placeholder="Default (Flux built-in)"
                  bind:value={clientIdDraft}
                  disabled={!discordConfig.enabled}
                  onkeydown={(e) => e.key === 'Enter' && applyClientId()}
                  onblur={applyClientId}
                />
                {#if clientIdDirty}
                  <button type="button" class="mini-btn accent" onclick={applyClientId}>Apply</button>
                {:else if discordConfig.customClientId}
                  <button type="button" class="mini-btn" onclick={clearClientId}>Clear</button>
                {/if}
              </div>
            </label>

            <label class="input-group">
              <span class="input-label">Preview App Name <span class="opt-tag">Optional</span></span>
              <input
                type="text"
                class="rpc-input"
                maxlength="40"
                placeholder="Flux"
                bind:value={appNameDraft}
                disabled={!discordConfig.enabled}
                onblur={commitAppName}
                onkeydown={(e) => e.key === 'Enter' && commitAppName()}
              />
            </label>
          </div>

          {#if clientIdError}
            <p class="field-error">{clientIdError}</p>
          {:else}
            <p class="row-desc">
              Leave Client ID blank to use Flux's built-in Discord app. To display a custom app name on Discord, create an application in the Discord Developer Portal and paste its Application ID here.
            </p>
          {/if}
        </div>
      </div>
    </section>

    <!-- CARD DETAILS Section -->
    <section class="group-section" class:dimmed={cardDetailsDimmed}>
      <h3 class="section-label">CARD DETAILS</h3>

      <div class="control-stack">
        <label class="toggle-card">
          <span class="toggle-copy">
            <span class="row-title">Show progress bar (timestamps)</span>
            <span class="row-desc">Display elapsed and remaining track time while playing.</span>
          </span>
          <input
            class="switch"
            type="checkbox"
            checked={discordConfig.showTimestamps}
            disabled={cardDetailsDimmed}
            onchange={(e) => updateDiscordConfig({ showTimestamps: e.currentTarget.checked })}
          />
        </label>

        <label class="toggle-card">
          <span class="toggle-copy">
            <span class="row-title">Show album artwork</span>
            <span class="row-desc">Send the track's cover image to Discord. When off, only the app icon is shown.</span>
          </span>
          <input
            class="switch"
            type="checkbox"
            checked={discordConfig.showArtwork}
            disabled={cardDetailsDimmed}
            onchange={(e) => updateDiscordConfig({ showArtwork: e.currentTarget.checked })}
          />
        </label>

        <label class="toggle-card">
          <span class="toggle-copy">
            <span class="row-title">Show "Listen on YouTube Music" button</span>
            <span class="row-desc">Attach a clickable link button to the current track on YouTube Music.</span>
          </span>
          <input
            class="switch"
            type="checkbox"
            checked={discordConfig.showButton}
            disabled={cardDetailsDimmed}
            onchange={(e) => updateDiscordConfig({ showButton: e.currentTarget.checked })}
          />
        </label>
      </div>
    </section>
  </div>

  <!-- Right Column: Sticky Live Preview -->
  <aside class="rpc-preview" aria-label="Live Discord Rich Presence preview">
    <div class="preview-shell">
      <div class="preview-head">
        <span class="section-label">PREVIEW</span>
        <div class="preview-head-right">
          {#if !hasLiveTrack}
            <button
              type="button"
              class="sim-btn"
              title="Toggle sample playback state"
              onclick={() => (samplePaused = !samplePaused)}
            >
              {samplePaused ? 'Simulate playing' : 'Simulate paused'}
            </button>
          {/if}
          <span class="live-badge state-{previewBadge}">
            <span class="live-dot" aria-hidden="true"></span>
            <span>{previewBadgeLabel}</span>
          </span>
        </div>
      </div>

      <!-- Discord Profile Card Preview -->
      <div class="preview-block">
        <span class="sub-label">Profile card</span>
        <div class="dc-card">
          {#if !isVisible}
            <div class="dc-hidden">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
              <span class="dc-hidden-title">Activity hidden</span>
              <span class="dc-hidden-sub">
                {!discordConfig.enabled
                  ? 'Rich Presence is turned off.'
                  : 'Card is cleared while paused.'}
              </span>
            </div>
          {:else}
            <div class="dc-top">
              <span class="dc-listening">Listening to <strong>{previewAppName}</strong></span>
              <svg class="dc-eq" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M9 18V5l12-2v13" />
                <circle cx="6" cy="18" r="3" />
                <circle cx="18" cy="16" r="3" />
              </svg>
            </div>

            <div class="dc-body">
              <div class="dc-art">
                {#if discordConfig.showArtwork && !discordConfig.hideDetails}
                  {#if previewCover}
                    <img src={previewCover} alt="" width="64" height="64" loading="lazy" decoding="async" />
                  {:else}
                    <div class="dc-sample-art" aria-hidden="true">
                      <span class="dc-sample-glow"></span>
                      <span class="dc-sample-monogram">M83</span>
                    </div>
                  {/if}
                {:else}
                  <div class="dc-flux-mark" aria-hidden="true">
                    <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
                      <path d="M7 8h18l-3 5.5H12.5L10.5 17h9.5l-3 5.5H7.5L13 13.5H7V8z" fill="#f59e0b" />
                      <path d="M19.5 17h6l-3.5 7h-6l3.5-7z" fill="#f4f4f6" />
                    </svg>
                  </div>
                {/if}
              </div>

              <div class="dc-meta">
                {#if discordConfig.hideDetails}
                  <div class="dc-title ellipsis">Listening to music</div>
                  <div class="dc-line ellipsis">Private mode active</div>
                {:else}
                  <div class="dc-title ellipsis">{previewTitle}</div>
                  <div class="dc-line ellipsis">
                    {#if previewPaused}
                      Paused · {previewArtist}
                    {:else}
                      {previewArtist}
                    {/if}
                  </div>
                  {#if previewAlbum}
                    <div class="dc-line muted ellipsis">{previewAlbum}</div>
                  {/if}
                {/if}
              </div>
            </div>

            {#if !discordConfig.hideDetails && !previewPaused && discordConfig.showTimestamps && previewDur > 0}
              <div class="dc-progress">
                <span class="dc-time">{fmtTime(previewPos)}</span>
                <div class="dc-track">
                  <div class="dc-fill" style:width="{previewPct}%"></div>
                </div>
                <span class="dc-time">{fmtTime(previewDur)}</span>
              </div>
            {/if}

            {#if !discordConfig.hideDetails && discordConfig.showButton}
              <div class="dc-btn" aria-hidden="true">
                <span>Listen on YouTube Music</span>
              </div>
            {/if}
          {/if}
        </div>
      </div>

      <!-- Discord Member List Preview -->
      <div class="preview-block">
        <span class="sub-label">Member list</span>
        <div class="dc-member">
          <div class="dc-avatar" aria-hidden="true">
            <span>Y</span>
            <span class="dc-online-dot"></span>
          </div>
          <div class="dc-member-copy">
            <span class="dc-user">You</span>
            {#if isVisible}
              <span class="dc-status ellipsis">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
                  <path d="M9 18V5l12-2v13" />
                  <circle cx="6" cy="18" r="3" />
                  <circle cx="18" cy="16" r="3" />
                </svg>
                <span class="ellipsis">Listening to <strong>{memberStatusTarget}</strong></span>
              </span>
            {:else}
              <span class="dc-status muted">Online</span>
            {/if}
          </div>
        </div>
      </div>

      <div class="preview-foot">
        <button
          type="button"
          class="reset-btn"
          disabled={isDefault}
          onclick={resetDiscordConfig}
        >
          Reset to defaults
        </button>
      </div>
    </div>
  </aside>
</div>

<style>
  .rpc-layout {
    display: grid;
    grid-template-columns: minmax(0, 1.18fr) 334px;
    gap: 20px;
    align-items: start;
  }

  .rpc-controls {
    display: flex;
    flex-direction: column;
    gap: 18px;
    min-width: 0;
  }

  .control-stack {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .group-section {
    display: flex;
    flex-direction: column;
    gap: 8px;
    transition: opacity 0.16s var(--ease-out);
  }

  .group-section.dimmed,
  .toggle-card.dimmed {
    opacity: 0.52;
  }

  .section-label {
    margin: 0;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.07em;
    color: var(--text-muted);
    text-transform: uppercase;
  }

  .toggle-card {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 13px 16px;
    border-radius: 10px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    min-height: 56px;
    transition: border-color 0.14s var(--ease-out), background-color 0.14s var(--ease-out), opacity 0.14s var(--ease-out);
  }

  .toggle-card:hover:not(.dimmed) {
    background: var(--bg-elevated);
    border-color: var(--border-strong);
  }

  .toggle-card.active {
    border-color: var(--accent);
  }

  .toggle-copy {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .title-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .row-title {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .row-desc {
    margin: 0;
    font-size: 12.2px;
    line-height: 1.42;
    color: var(--text-muted);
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

  /* Field Card (Status text + Custom ID) */
  .field-card {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 15px 16px;
    border-radius: 10px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
  }

  .field-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
  }

  .field-copy {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    flex: 1;
  }

  .rpc-select {
    flex: none;
    min-width: 176px;
    height: 36px;
    padding: 0 10px;
    border-radius: 8px;
    border: 1px solid var(--border-strong);
    background: var(--bg-elevated);
    color: var(--text-primary);
    font: inherit;
    font-size: 13px;
    font-weight: 600;
  }

  .rpc-select:focus-visible,
  .rpc-input:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .field-divider {
    height: 1px;
    background: var(--border-subtle);
  }

  .custom-app-block {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .custom-inputs {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
    gap: 10px;
  }

  .input-group {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
  }

  .input-label {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-primary);
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .opt-tag {
    font-size: 10.5px;
    font-weight: 600;
    color: var(--text-muted);
  }

  .id-input-row {
    display: flex;
    gap: 6px;
    min-width: 0;
  }

  .rpc-input {
    width: 100%;
    min-width: 0;
    height: 34px;
    padding: 0 10px;
    border-radius: 7px;
    border: 1px solid var(--border-strong);
    background: var(--bg-elevated);
    color: var(--text-primary);
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
  }

  .rpc-input::placeholder {
    color: var(--text-muted);
    opacity: 0.72;
  }

  .mini-btn {
    flex: none;
    height: 34px;
    padding: 0 10px;
    border-radius: 7px;
    font-size: 12px;
    font-weight: 600;
    background: var(--bg-elevated);
    border: 1px solid var(--border-strong);
    color: var(--text-primary);
  }

  .mini-btn.accent {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }

  .field-error {
    margin: 0;
    font-size: 12px;
    color: #f87171;
  }

  /* Right Column: Sticky Live Preview */
  .rpc-preview {
    position: sticky;
    top: 0;
    min-width: 0;
  }

  .preview-shell {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 16px;
    border-radius: 12px;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
  }

  .preview-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .preview-head-right {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .sim-btn {
    padding: 2px 7px;
    border-radius: 6px;
    font-size: 10.5px;
    font-weight: 600;
    color: var(--text-muted);
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
  }

  .sim-btn:hover {
    color: var(--text-primary);
    border-color: var(--border-strong);
  }

  .live-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    color: var(--text-muted);
  }

  .live-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--text-muted);
  }

  .live-badge.state-playing {
    color: #4ade80;
    border-color: rgba(74, 222, 128, 0.35);
    background: rgba(74, 222, 128, 0.1);
  }

  .live-badge.state-playing .live-dot {
    background: #4ade80;
  }

  .live-badge.state-paused {
    color: #f59e0b;
    border-color: rgba(245, 158, 11, 0.35);
    background: rgba(245, 158, 11, 0.1);
  }

  .live-badge.state-paused .live-dot {
    background: #f59e0b;
  }

  .preview-block {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .sub-label {
    font-size: 11px;
    font-weight: 600;
    color: var(--text-muted);
  }

  /* Authentic Discord Dark Card Preview */
  .dc-card {
    padding: 12px;
    border-radius: 10px;
    background: #111214;
    border: 1px solid rgba(255, 255, 255, 0.08);
    color: #f2f3f5;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .dc-hidden {
    padding: 20px 10px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    text-align: center;
    color: #949ba4;
  }

  .dc-hidden-title {
    margin-top: 4px;
    font-size: 13px;
    font-weight: 700;
    color: #dbdee1;
  }

  .dc-hidden-sub {
    font-size: 11.5px;
    color: #949ba4;
  }

  .dc-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .dc-listening {
    font-size: 11.5px;
    color: #b5bac1;
  }

  .dc-listening strong {
    color: #f2f3f5;
    font-weight: 700;
  }

  .dc-eq {
    color: #b5bac1;
    flex: none;
  }

  .dc-body {
    display: flex;
    align-items: center;
    gap: 11px;
    min-width: 0;
  }

  .dc-art {
    width: 60px;
    height: 60px;
    border-radius: 8px;
    overflow: hidden;
    flex: none;
    background: #1e1f22;
    border: 1px solid rgba(255, 255, 255, 0.06);
  }

  .dc-art img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .dc-sample-art {
    width: 100%;
    height: 100%;
    position: relative;
    display: grid;
    place-items: center;
    background: linear-gradient(135deg, #1b1530 0%, #3d1b4d 55%, #161822 100%);
  }

  .dc-sample-glow {
    position: absolute;
    inset: 10px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(244, 114, 182, 0.45), transparent 72%);
  }

  .dc-sample-monogram {
    position: relative;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: #f8fafc;
  }

  .dc-flux-mark {
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    background: #1a1816;
  }

  .dc-meta {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .dc-title {
    font-size: 13.5px;
    font-weight: 700;
    color: #f2f3f5;
    line-height: 1.3;
  }

  .dc-line {
    font-size: 12px;
    color: #dbdee1;
    line-height: 1.3;
  }

  .dc-line.muted {
    color: #949ba4;
  }

  .dc-progress {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .dc-time {
    font-size: 10.5px;
    font-variant-numeric: tabular-nums;
    color: #b5bac1;
    flex: none;
  }

  .dc-track {
    flex: 1;
    height: 4px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.14);
    overflow: hidden;
  }

  .dc-fill {
    height: 100%;
    border-radius: 999px;
    background: #f2f3f5;
    transition: width 0.15s linear;
  }

  .dc-btn {
    height: 30px;
    border-radius: 6px;
    background: #2b2d31;
    border: 1px solid rgba(255, 255, 255, 0.07);
    color: #f2f3f5;
    font-size: 12px;
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* Member List Preview */
  .dc-member {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 10px;
    border-radius: 10px;
    background: #111214;
    border: 1px solid rgba(255, 255, 255, 0.08);
    color: #f2f3f5;
  }

  .dc-avatar {
    position: relative;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--accent) 82%, #111214);
    color: var(--on-accent);
    display: grid;
    place-items: center;
    font-size: 13px;
    font-weight: 700;
    flex: none;
  }

  .dc-online-dot {
    position: absolute;
    right: -1px;
    bottom: -1px;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: #23a55a;
    border: 2px solid #111214;
  }

  .dc-member-copy {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .dc-user {
    font-size: 13px;
    font-weight: 700;
    color: #f2f3f5;
    line-height: 1.25;
  }

  .dc-status {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11.5px;
    color: #b5bac1;
    min-width: 0;
  }

  .dc-status svg {
    flex: none;
    color: #b5bac1;
  }

  .dc-status strong {
    color: #dbdee1;
    font-weight: 600;
  }

  .dc-status.muted {
    color: #949ba4;
  }

  .preview-foot {
    padding-top: 2px;
  }

  .reset-btn {
    width: 100%;
    height: 34px;
    border-radius: 8px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text-primary);
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    transition: border-color 0.14s var(--ease-out), opacity 0.14s var(--ease-out);
  }

  .reset-btn:hover:not(:disabled) {
    border-color: var(--border-strong);
  }

  .reset-btn:disabled {
    opacity: 0.45;
  }

  @media (max-width: 1020px) {
    .rpc-layout {
      grid-template-columns: minmax(0, 1fr);
    }

    .rpc-preview {
      position: static;
    }
  }

  @media (max-width: 640px) {
    .field-row {
      flex-direction: column;
      align-items: stretch;
    }

    .rpc-select {
      width: 100%;
    }

    .custom-inputs {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
