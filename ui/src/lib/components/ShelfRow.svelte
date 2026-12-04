<script lang="ts">
  import type { Snippet } from 'svelte'
  import Icon from './Icon.svelte'

  let {
    title,
    subtitle,
    children,
  }: {
    title: string
    subtitle?: string
    children: Snippet
  } = $props()

  let scroller: HTMLDivElement | undefined = $state()
  let canPrev = $state(false)
  let canNext = $state(false)

  function syncButtons() {
    if (!scroller) return
    const { scrollLeft, scrollWidth, clientWidth } = scroller
    canPrev = scrollLeft > 4
    canNext = scrollLeft + clientWidth < scrollWidth - 4
  }

  $effect(() => {
    const el = scroller
    if (!el) return
    syncButtons()
    const ro = new ResizeObserver(syncButtons)
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    const mo = new MutationObserver(syncButtons)
    mo.observe(el, { childList: true })
    return () => {
      ro.disconnect()
      mo.disconnect()
    }
  })

  function scrollBy(dir: -1 | 1) {
    if (!scroller) return
    const step = Math.max(240, Math.round(scroller.clientWidth * 0.75))
    scroller.scrollBy({ left: dir * step, behavior: 'smooth' })
  }
</script>

<section class="shelf">
  <div class="head">
    <div class="titles">
      <h2>{title}</h2>
      {#if subtitle}<span class="sub">{subtitle}</span>{/if}
    </div>
    {#if canPrev || canNext}
      <div class="nav">
        <button
          class="scroll-btn"
          aria-label={`Scroll ${title} left`}
          disabled={!canPrev}
          onclick={() => scrollBy(-1)}
        >
          <Icon name="chevronLeft" size={15} />
        </button>
        <button
          class="scroll-btn"
          aria-label={`Scroll ${title} right`}
          disabled={!canNext}
          onclick={() => scrollBy(1)}
        >
          <Icon name="chevronRight" size={15} />
        </button>
      </div>
    {/if}
  </div>

  <div class="scroller" bind:this={scroller} onscroll={syncButtons}>
    {@render children()}
  </div>
</section>

<style>
  .shelf {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .titles {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
  }

  h2 {
    font-size: 15px;
    font-weight: 700;
    color: var(--text-primary);
  }

  .sub {
    font-size: 12.5px;
    color: var(--text-muted);
  }

  .nav {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: none;
  }

  .scroll-btn {
    width: 30px;
    height: 30px;
    border-radius: 7px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--text-primary);
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    transition:
      background-color 0.14s var(--ease-out),
      border-color 0.14s var(--ease-out);
  }

  .scroll-btn:hover:not(:disabled) {
    background: var(--bg-elevated);
    border-color: var(--border-strong);
  }

  .scroll-btn:disabled {
    opacity: 0.3;
  }

  .scroller {
    display: flex;
    gap: 14px;
    overflow-x: auto;
    scroll-snap-type: x proximity;
    scrollbar-width: none;
  }

  .scroller::-webkit-scrollbar {
    display: none;
  }

  .scroller > :global(*) {
    flex: 0 0 176px;
    scroll-snap-align: start;
  }

  @media (max-width: 640px) {
    .nav {
      display: none;
    }

    .scroller {
      gap: 12px;
      margin: 0 -16px;
      padding: 0 16px;
      scroll-padding-inline: 16px;
      scroll-snap-type: x mandatory;
    }

    .scroller > :global(*) {
      flex: 0 0 150px;
    }
  }
</style>
