<script lang="ts">
  // The fill moves once a second, on the engine's position reports. No CSS transition on transform:
  // a transition restarted every second keeps the webview drawing 60fps for the whole song.
  import { player, seekPlayback } from '../state.svelte'

  let { tone = 'bar' }: { tone?: 'bar' | 'np' } = $props()

  let scrub = $state<number | null>(null)
  const fraction = $derived(
    scrub ?? (player.duration ? Math.min(1, Math.max(0, player.position / player.duration)) : 0),
  )

  let el: HTMLDivElement
  const at = (x: number) => {
    const r = el.getBoundingClientRect()
    return Math.min(1, Math.max(0, (x - r.left) / r.width))
  }
  function seekTo(secs: number) {
    seekPlayback(secs)
  }
  function down(e: PointerEvent) {
    if (!player.duration) return
    try {
      el.setPointerCapture(e.pointerId)
    } catch {}
    scrub = at(e.clientX)
  }
  function move(e: PointerEvent) {
    if (scrub !== null) scrub = at(e.clientX)
  }
  function up(e: PointerEvent) {
    if (scrub === null) return
    seekTo(at(e.clientX) * player.duration)
    scrub = null
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') seekTo(Math.min(player.duration, player.position + 5))
    if (e.key === 'ArrowLeft') seekTo(Math.max(0, player.position - 5))
  }
</script>

<div
  class="track {tone}"
  class:scrubbing={scrub !== null}
  bind:this={el}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={() => (scrub = null)}
  onkeydown={key}
  role="slider"
  tabindex="0"
  aria-label="Seek"
  aria-valuemin="0"
  aria-valuemax={Math.round(player.duration)}
  aria-valuenow={Math.round(player.position)}
>
  <div class="fill" style="transform: scaleX({fraction})"></div>
  <div class="knob" class:held={scrub !== null} style:left={`${fraction * 100}%`}></div>
</div>

<style>
  .track {
    flex: 1;
    height: 16px;
    display: flex;
    align-items: center;
    cursor: pointer;
    position: relative;
  }

  .track::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    height: 3px;
    border-radius: 999px;
    background: var(--border-strong);
    transition: height 0.14s var(--ease-out);
  }

  .np {
    height: 22px;
    touch-action: none;
  }

  .np::before {
    background: color-mix(in srgb, var(--np-text) 20%, transparent);
  }

  .fill {
    position: absolute;
    left: 0;
    right: 0;
    height: 3px;
    border-radius: 999px;
    background: var(--accent);
    transform-origin: left center;
    transition: height 0.14s var(--ease-out);
  }

  .track:hover::before,
  .track:hover .fill,
  .track.scrubbing::before,
  .track.scrubbing .fill {
    height: 4px;
  }

  .knob {
    position: absolute;
    top: 50%;
    width: 10px;
    height: 10px;
    margin: -5px 0 0 -5px;
    border-radius: 50%;
    background: var(--text-primary);
    opacity: 0;
    transform: scale(0.75);
    transition:
      opacity 0.14s var(--ease-out),
      transform 0.14s var(--ease-out);
    pointer-events: none;
  }

  .track.np .knob {
    background: var(--np-text);
  }

  .track.np .knob,
  .track:hover .knob,
  .track:focus-visible .knob,
  .track.scrubbing .knob {
    opacity: 1;
    transform: scale(1);
  }

  .knob.held {
    transform: scale(1.3);
  }
</style>
