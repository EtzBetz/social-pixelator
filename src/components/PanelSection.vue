<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{ title: string }>()

const storageKey = `panel-collapsed:${props.title}`
const isOpen = ref(!wasCollapsed())

/** Storage can be blocked by the browser. Sections then simply start open. */
function wasCollapsed(): boolean {
  try {
    return localStorage.getItem(storageKey) !== null
  } catch {
    return false
  }
}

function onToggle(event: Event) {
  isOpen.value = (event.target as HTMLDetailsElement).open
  try {
    if (isOpen.value) localStorage.removeItem(storageKey)
    else localStorage.setItem(storageKey, '1')
  } catch {
    // Not remembered, but still usable.
  }
}
</script>

<template>
  <details class="section" :open="isOpen" @toggle="onToggle">
    <summary class="section__header">
      <h2>{{ title }}</h2>
      <svg class="section__arrow" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4l4 4 4-4" /></svg>
    </summary>
    <div class="section__body">
      <slot />
    </div>
  </details>
</template>

<style scoped lang="scss">
.section {
  & + & {
    border-top: 1px solid var(--line);
  }

  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px;
    list-style: none;
    cursor: pointer;
    user-select: none;

    &::-webkit-details-marker {
      display: none;
    }

    &:focus-visible {
      outline-offset: -2px;
    }
  }

  &__arrow {
    width: 12px;
    height: 12px;
    fill: none;
    stroke: var(--ink-faint);
    stroke-width: 1.5;
    transform: rotate(-90deg);
    transition: transform 0.15s cubic-bezier(0.2, 0.8, 0.2, 1), stroke 0.15s;

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }

  &__header:hover &__arrow {
    stroke: var(--ink);
  }

  &[open] > &__header &__arrow {
    transform: none;
  }

  &__body {
    display: grid;
    gap: 12px;
    padding: 0 16px 20px;
  }
}
</style>
