<script lang="ts">
  import { back, ui } from '../state.svelte'
  import Icon from './Icon.svelte'
</script>

<!-- Mobile-only sticky back button (desktop uses TopBar's floating back pill). -->
<div class="bar">
  {#if ui.history.length}
    <button class="back" aria-label="Back" title="Back (Alt+Left)" onclick={back}>
      <Icon name="back" size={22} />
    </button>
  {/if}
</div>

<style>
  .bar {
    position: sticky;
    top: 0;
    height: 0;
    z-index: 5;
    flex: none;
  }
  .back {
    position: absolute;
    top: -10px;
    left: 0;
    width: 40px;
    height: 40px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    color: var(--text-primary);
    flex: none;
  }
  .back:hover {
    background: var(--bg-elevated);
  }
  @media (min-width: 641px) {
    .bar {
      display: none;
    }
  }
</style>
