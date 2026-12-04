<script lang="ts">
  import { fade, fly } from 'svelte/transition'
  import { cubicOut } from 'svelte/easing'
  import { EQ_BANDS, EQ_PRESETS, isAudioFxActive } from '../audioFx'
  import {
    audioFx,
    resetAudioFx,
    setEqBand,
    setEqPreset,
    setPlaybackSpeed,
    toggleSlowedReverb,
    ui,
  } from '../state.svelte'
  import Icon from './Icon.svelte'

  const active = $derived(isAudioFxActive(audioFx))

  function close() {
    ui.audioFxOpen = false
  }
</script>

<svelte:window onkeydown={(e) => ui.audioFxOpen && e.key === 'Escape' && close()} />

{#if ui.audioFxOpen}
  <button class="backdrop" transition:fade={{ duration: 150 }} aria-label="Close Audio FX" onclick={close}></button>

  <div
    class="drawer"
    role="dialog"
    aria-label="Audio FX and Equalizer"
    transition:fly={{ y: 12, duration: 180, easing: cubicOut }}
  >
    <div class="head">
      <div class="head-left">
        <span class="badge-ico" class:on={active}><Icon name="sliders" size={15} /></span>
        <div>
          <h3>Audio FX & Equalizer</h3>
          <p class="sub">Real-time mpv filters & pitch engine</p>
        </div>
      </div>
      <div class="head-right">
        <button class="reset-btn" onclick={resetAudioFx} disabled={!active}>Reset All</button>
        <button class="close-btn" aria-label="Close" onclick={close}><Icon name="x" size={16} /></button>
      </div>
    </div>

    <!-- One-Click Slowed + Reverb + Playback Speed -->
    <div class="fx-grid">
      <button
        class="slowed-card"
        class:active={audioFx.slowedReverb}
        aria-pressed={audioFx.slowedReverb}
        onclick={toggleSlowedReverb}
      >
        <div class="slowed-top">
          <span class="slowed-title">Slowed + Reverb</span>
          <span class="pill-state">{audioFx.slowedReverb ? 'ON' : 'OFF'}</span>
        </div>
        <span class="slowed-desc">0.85x tape pitch + stereo room echo</span>
      </button>

      <div class="speed-card">
        <div class="speed-top">
          <span class="speed-label">Playback Speed</span>
          <div class="speed-right">
            <span class="speed-val">{audioFx.speed.toFixed(2)}x</span>
            <button
              class="speed-reset"
              onclick={() => setPlaybackSpeed(1.0)}
              disabled={Math.abs(audioFx.speed - 1.0) < 0.01 && !audioFx.slowedReverb}
            >
              1.0x
            </button>
          </div>
        </div>
        <input
          class="speed-range"
          type="range"
          min="0.5"
          max="2.0"
          step="0.05"
          value={audioFx.speed}
          oninput={(e) => setPlaybackSpeed(parseFloat(e.currentTarget.value))}
          aria-label="Playback speed"
        />
        <div class="speed-ticks">
          <span>0.5x</span>
          <span>1.0x</span>
          <span>1.5x</span>
          <span>2.0x</span>
        </div>
      </div>
    </div>

    <!-- 10-Band EQ Presets -->
    <div class="presets" role="tablist" aria-label="Equalizer presets">
      {#each EQ_PRESETS as p (p.id)}
        <button
          role="tab"
          aria-selected={audioFx.preset === p.id}
          class="preset-btn"
          class:active={audioFx.preset === p.id}
          onclick={() => setEqPreset(p.id)}
        >
          {p.label}
        </button>
      {/each}
    </div>

    <!-- 10-Band Vertical Sliders (32Hz - 16kHz) -->
    <div class="eq-box">
      <div class="eq-scale" aria-hidden="true">
        <span>+12</span>
        <span>0 dB</span>
        <span>-12</span>
      </div>
      <div class="eq-bands">
        {#each EQ_BANDS as band, i (band.freq)}
          {@const g = audioFx.gains[i] ?? 0}
          <div class="band">
            <span class="db" class:nonzero={Math.abs(g) >= 0.2}>{g > 0 ? `+${g.toFixed(0)}` : g.toFixed(0)}</span>
            <div class="slider-wrap">
              <input
                class="eq-slider"
                type="range"
                min="-12"
                max="12"
                step="0.5"
                value={g}
                oninput={(e) => setEqBand(i, parseFloat(e.currentTarget.value))}
                ondblclick={() => setEqBand(i, 0)}
                aria-label="{band.label} Hz equalizer band"
                title="{band.label} Hz (double-click to reset)"
              />
            </div>
            <span class="hz">{band.label}</span>
          </div>
        {/each}
      </div>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgba(0, 0, 0, 0.42);
    cursor: default;
  }

  .drawer {
    position: fixed;
    right: 20px;
    bottom: 84px;
    z-index: 61;
    width: min(560px, calc(100vw - 24px));
    padding: 16px;
    border-radius: 12px;
    background: var(--bg-surface);
    border: 1px solid var(--border-strong);
    box-shadow: 0 20px 48px rgba(0, 0, 0, 0.55);
    display: flex;
    flex-direction: column;
    gap: 14px;
    color: var(--text-primary);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .head-left {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .badge-ico {
    width: 32px;
    height: 32px;
    border-radius: 8px;
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
  }

  .badge-ico.on {
    color: var(--accent);
    border-color: color-mix(in srgb, var(--accent) 45%, transparent);
    background: var(--accent-soft);
  }

  h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    letter-spacing: -0.015em;
  }

  .sub {
    margin: 1px 0 0;
    font-size: 11.5px;
    color: var(--text-muted);
  }

  .head-right {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .reset-btn {
    height: 28px;
    padding: 0 10px;
    border-radius: 6px;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--text-muted);
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
  }

  .reset-btn:hover:not(:disabled) {
    color: var(--text-primary);
    border-color: var(--border-strong);
  }

  .reset-btn:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .close-btn {
    width: 28px;
    height: 28px;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-muted);
  }

  .close-btn:hover {
    color: var(--text-primary);
    background: var(--bg-elevated);
  }

  .fx-grid {
    display: grid;
    grid-template-columns: 1fr 1.25fr;
    gap: 10px;
  }

  .slowed-card,
  .speed-card {
    padding: 11px 12px;
    border-radius: 10px;
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 6px;
    text-align: left;
  }

  .slowed-card {
    justify-content: space-between;
    transition: border-color 0.14s var(--ease-out), background-color 0.14s var(--ease-out);
  }

  .slowed-card:hover {
    border-color: var(--border-strong);
  }

  .slowed-card.active {
    background: var(--accent-soft);
    border-color: color-mix(in srgb, var(--accent) 55%, transparent);
  }

  .slowed-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .slowed-title {
    font-size: 13px;
    font-weight: 700;
    color: var(--text-primary);
  }

  .pill-state {
    font-size: 10px;
    font-weight: 700;
    padding: 2px 6px;
    border-radius: 4px;
    background: var(--bg-surface);
    color: var(--text-muted);
    letter-spacing: 0.04em;
  }

  .slowed-card.active .pill-state {
    background: var(--accent);
    color: var(--on-accent);
  }

  .slowed-desc {
    font-size: 11.5px;
    color: var(--text-muted);
    line-height: 1.35;
  }

  .speed-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .speed-label {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted);
  }

  .speed-right {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .speed-val {
    font-size: 12.5px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--text-primary);
  }

  .speed-reset {
    height: 20px;
    padding: 0 6px;
    border-radius: 4px;
    font-size: 10.5px;
    font-weight: 600;
    color: var(--accent);
    background: var(--accent-soft);
  }

  .speed-reset:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .speed-range {
    width: 100%;
    accent-color: var(--accent);
    cursor: pointer;
    height: 18px;
  }

  .speed-ticks {
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .preset-btn {
    height: 27px;
    padding: 0 10px;
    border-radius: 6px;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--text-muted);
    background: var(--bg-elevated);
    border: 1px solid var(--border-subtle);
    transition: background-color 0.14s var(--ease-out), color 0.14s var(--ease-out), border-color 0.14s var(--ease-out);
  }

  .preset-btn:hover:not(.active) {
    color: var(--text-primary);
    border-color: var(--border-strong);
  }

  .preset-btn.active {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }

  .eq-box {
    display: flex;
    align-items: stretch;
    gap: 8px;
    padding: 12px 10px 10px;
    border-radius: 10px;
    background: var(--bg-app);
    border: 1px solid var(--border-subtle);
  }

  .eq-scale {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 18px 2px 20px 0;
    font-size: 10px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
    text-align: right;
    width: 26px;
    flex: none;
  }

  .eq-bands {
    flex: 1;
    display: grid;
    grid-template-columns: repeat(10, minmax(0, 1fr));
    gap: 4px;
  }

  .band {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }

  .db {
    font-size: 10px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--text-muted);
    height: 14px;
  }

  .db.nonzero {
    color: var(--accent);
  }

  .slider-wrap {
    height: 116px;
    width: 26px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .eq-slider {
    width: 110px;
    height: 20px;
    transform: rotate(-90deg);
    accent-color: var(--accent);
    cursor: pointer;
  }

  .hz {
    font-size: 10.5px;
    font-weight: 600;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 560px) {
    .fx-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
