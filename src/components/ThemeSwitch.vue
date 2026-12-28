<script setup lang="ts">
import { ref } from 'vue'

type Theme = 'light' | 'dark' | 'system'

// Also used in index.html, which applies the stored theme before the page is first drawn.
const STORAGE_KEY = 'social-pixelator:theme'

const options: { id: Theme; label: string; icon: string }[] = [
  {
    id: 'light',
    label: 'Light mode',
    icon: 'M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3.05 3.05l1.06 1.06M11.89 11.89l1.06 1.06M3.05 12.95l1.06-1.06M11.89 4.11l1.06-1.06',
  },
  { id: 'dark', label: 'Dark mode', icon: 'M13.5 9.6A6 6 0 1 1 6.4 2.5a4.8 4.8 0 0 0 7.1 7.1Z' },
  { id: 'system', label: 'Same as system', icon: 'M1.75 2.75h12.5v8.5H1.75ZM5.5 14h5M8 11.25V14' },
]

const root = document.documentElement
const theme = ref((root.dataset.theme as Theme | undefined) ?? 'system')

/** Without a theme on the root element, the styles follow the system. */
function choose(next: Theme) {
  theme.value = next
  if (next === 'system') delete root.dataset.theme
  else root.dataset.theme = next
  try {
    if (next === 'system') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // Storage can be blocked. The choice then lasts until the page is closed.
  }
}
</script>

<template>
  <div class="segments" role="group" aria-label="Theme">
    <button
      v-for="option in options" :key="option.id" class="theme" type="button"
      :aria-label="option.label" :title="option.label" :aria-pressed="theme === option.id"
      @click="choose(option.id)"
    >
      <svg class="theme__icon" viewBox="0 0 16 16" aria-hidden="true"><path :d="option.icon" /></svg>
    </button>
  </div>
</template>

<style scoped lang="scss">
.segments .theme {
  display: grid;
  place-items: center;
  width: 28px;
  padding: 0;
}

.theme__icon {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
