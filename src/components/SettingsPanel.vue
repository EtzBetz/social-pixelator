<script setup lang="ts">
import { computed, inject } from 'vue'
import { pixelatorKey } from '../composables/usePixelator'
import { MAX_RESOLUTION, MIN_RESOLUTION } from '../engine/grid'
import { SETTING_RANGES as ranges } from '../engine/settings'
import BackgroundFields from './BackgroundFields.vue'
import ColorField from './ColorField.vue'
import { commitNumber } from './commitNumber'
import PanelSection from './PanelSection.vue'
import PixelSizeFields from './PixelSizeFields.vue'
import RangeField from './RangeField.vue'

const pixelator = inject(pixelatorKey)!
const { settings, hasEdits } = pixelator

const presets = [
  { label: 'Instagram square', width: 1080, height: 1080 },
  { label: 'Instagram portrait', width: 1080, height: 1350 },
  { label: 'Story / Reel', width: 1080, height: 1920 },
  { label: 'LinkedIn post', width: 1200, height: 627 },
  { label: 'LinkedIn banner', width: 1584, height: 396 },
  { label: 'X post', width: 1600, height: 900 },
  { label: 'YouTube thumbnail', width: 1280, height: 720 },
  { label: 'Full HD', width: 1920, height: 1080 },
]
const presetIndex = computed(() =>
  presets.findIndex(({ width, height }) => width === settings.width && height === settings.height),
)

function choosePreset(event: Event) {
  const preset = presets[Number((event.target as HTMLSelectElement).value)]
  if (preset) pixelator.setResolution(preset.width, preset.height)
}

const steps = (value: number) => (value === 1 ? '1 pixel' : `${value} pixels`)
</script>

<template>
  <aside class="panel" aria-label="Settings">
    <PanelSection title="Output size">
      <label class="panel__field">
        <span>Format</span>
        <select :value="presetIndex" @change="choosePreset">
          <option :value="-1" disabled>Custom</option>
          <option v-for="(preset, i) in presets" :key="preset.label" :value="i">
            {{ preset.label }} ({{ preset.width }} × {{ preset.height }})
          </option>
        </select>
      </label>
      <div class="panel__pair">
        <label class="panel__field">
          <span>Width (px)</span>
          <input
            type="number" :value="settings.width" :min="MIN_RESOLUTION" :max="MAX_RESOLUTION"
            @change="commitNumber($event, (v) => pixelator.setResolution(v, settings.height), () => settings.width)"
          />
        </label>
        <label class="panel__field">
          <span>Height (px)</span>
          <input
            type="number" :value="settings.height" :min="MIN_RESOLUTION" :max="MAX_RESOLUTION"
            @change="commitNumber($event, (v) => pixelator.setResolution(settings.width, v), () => settings.height)"
          />
        </label>
      </div>
    </PanelSection>

    <PanelSection title="Background">
      <BackgroundFields />
    </PanelSection>

    <PanelSection title="Pixel colors">
      <ColorField v-model="settings.neutral" label="Neutral color" />
      <button class="button" type="button" @click="pixelator.clearColors()">Clear color map</button>
    </PanelSection>

    <PanelSection title="Pixel size">
      <PixelSizeFields />
    </PanelSection>

    <PanelSection title="Groups">
      <RangeField v-model="settings.coverage" v-bind="ranges.coverage" label="Coverage" />
      <RangeField v-model="settings.groupSize" v-bind="ranges.groupSize" label="Group size" :format="steps" />
      <RangeField v-model="settings.cornerPull" v-bind="ranges.cornerPull" label="Pull to corners" />
      <RangeField v-model="settings.scatter" v-bind="ranges.scatter" label="Loose edges" />
      <div class="panel__pair">
        <button class="button" type="button" @click="pixelator.shuffle()">Shuffle</button>
        <button class="button" type="button" :disabled="!hasEdits" @click="pixelator.clearEdits()">Reset edits</button>
      </div>
    </PanelSection>

    <PanelSection title="Opacity">
      <RangeField v-model="settings.edge" v-bind="ranges.edge" label="Maximum at the edge" />
      <RangeField v-model="settings.core" v-bind="ranges.core" label="Maximum in the core" />
      <RangeField v-model="settings.falloff" v-bind="ranges.falloff" label="Fade distance" :format="steps" />
      <RangeField v-model="settings.variation" v-bind="ranges.variation" label="Variation" />
    </PanelSection>
  </aside>
</template>

<style scoped lang="scss">
.panel {
  overflow-y: auto;
  border-left: 1px solid var(--line);
  background: var(--surface);

  &__pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  &__field {
    display: grid;
    gap: 4px;
    min-width: 0;
  }

  @media (max-width: 820px) {
    border-top: 1px solid var(--line);
    border-left: 0;
  }
}
</style>
