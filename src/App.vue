<script setup lang="ts">
import { provide } from 'vue'
import SettingsPanel from './components/SettingsPanel.vue'
import StageCanvas from './components/StageCanvas.vue'
import ToolBar from './components/ToolBar.vue'
import { pixelatorKey, usePixelator } from './composables/usePixelator'
import { useShortcuts } from './composables/useShortcuts'

const pixelator = usePixelator()
provide(pixelatorKey, pixelator)
useShortcuts(pixelator)
</script>

<template>
  <div class="app">
    <main class="app__main">
      <ToolBar />
      <StageCanvas />
    </main>
    <SettingsPanel class="app__panel" />
  </div>
</template>

<style scoped lang="scss">
.app {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 312px;
  height: 100dvh;

  &__main {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    min-width: 0;
    min-height: 0;
  }

  @media (max-width: 820px) {
    grid-template-columns: minmax(0, 1fr);
    height: auto;

    &__main {
      height: 82dvh;
    }
  }
}
</style>
