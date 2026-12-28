<script setup lang="ts">
import { inject, ref, useTemplateRef } from 'vue'
import { pixelatorKey } from '../composables/usePixelator'
import { ProjectError } from '../engine/project'
import { BRUSH_RANGES as ranges, type Tool, type View } from '../engine/settings'
import RangeField from './RangeField.vue'
import ThemeSwitch from './ThemeSwitch.vue'

const pixelator = inject(pixelatorKey)!
const { brush, settings, view, isColorTool, brushDiameter, canUndo, canRedo } = pixelator

const tools: { id: Tool; label: string; hint: string }[] = [
  { id: 'color', label: 'Paint color', hint: 'Paint the color map (B)' },
  { id: 'uncolor', label: 'Erase color', hint: 'Return areas to the neutral color (E)' },
  { id: 'add', label: 'Add pixels', hint: 'Draw pixels into the pattern (A)' },
  { id: 'erase', label: 'Erase pixels', hint: 'Remove pixels from the pattern (X)' },
]
const views: { id: View; label: string }[] = [
  { id: 'pattern', label: 'Pattern' },
  { id: 'both', label: 'Both' },
  { id: 'map', label: 'Color map' },
]
const swatches = ['#f7a823', '#60c6f2', '#4b4b4b', '#ff5a36', '#ffb000', '#1fa971', '#1c7ff2', '#7a4df3', '#f252a5', '#14213d']

const projectInput = useTemplateRef('projectInput')
const error = ref('')

function pickColor(color: string) {
  brush.color = color
  brush.tool = 'color'
}

/** Runs a file action and shows what went wrong if it fails. */
async function run(action: () => Promise<void>, failure: string) {
  error.value = ''
  try {
    await action()
  } catch (reason) {
    error.value = reason instanceof ProjectError ? reason.message : failure
  }
}

const download = () =>
  run(pixelator.exportPng, 'The image could not be created. Try a smaller resolution.')
const save = () => run(pixelator.saveProject, 'The project could not be saved. Try a smaller background image.')

function open() {
  const input = projectInput.value!
  const file = input.files?.[0]
  if (file) run(() => pixelator.openProject(file), 'The project could not be opened.')
  // Lets the same file be opened again.
  input.value = ''
}
</script>

<template>
  <header class="toolbar">
    <div class="toolbar__row">
      <div class="segments" role="group" aria-label="Tool">
        <button
          v-for="tool in tools" :key="tool.id" type="button" :title="tool.hint"
          :aria-pressed="brush.tool === tool.id" @click="brush.tool = tool.id"
        >
          {{ tool.label }}
        </button>
      </div>
      <div class="toolbar__actions">
        <button class="button" type="button" :disabled="!canUndo" @click="pixelator.undo()">Undo</button>
        <button class="button" type="button" :disabled="!canRedo" @click="pixelator.redo()">Redo</button>
        <input ref="projectInput" type="file" accept=".json,application/json" aria-label="Project file" hidden @change="open" />
        <button class="button" type="button" title="Open a saved project file" @click="projectInput!.click()">
          Open project
        </button>
        <button class="button" type="button" title="Save everything to a file you can open again later" @click="save">
          Save project
        </button>
        <button class="button button--primary" type="button" @click="download">Download PNG</button>
        <ThemeSwitch />
      </div>
    </div>
    <p v-if="error" class="toolbar__error" role="alert">{{ error }}</p>

    <div class="toolbar__row">
      <div class="toolbar__brush">
        <template v-if="isColorTool">
          <RangeField
            v-model="brush.colorSize" v-bind="ranges.colorSize" class="toolbar__range" label="Brush size"
            :format="() => `${Math.round(brushDiameter)} px`"
          />
          <RangeField v-model="brush.softness" v-bind="ranges.softness" class="toolbar__range" label="Softness" />
          <div v-if="brush.tool === 'color'" class="swatches" role="group" aria-label="Paint color">
            <button
              v-for="color in swatches" :key="color" class="swatches__item" type="button"
              :aria-label="`Use ${color}`" :aria-pressed="brush.color === color"
              :style="{ background: color }" @click="pickColor(color)"
            />
            <input v-model="brush.color" class="swatches__custom" type="color" aria-label="Custom color" title="Custom color" />
          </div>
        </template>
        <template v-else>
          <RangeField
            v-model="brush.pixelSize" v-bind="ranges.pixelSize" class="toolbar__range" label="Brush size"
            :format="(value) => (value === 1 ? '1 pixel' : `${value} pixels`)"
          />
          <!-- Brushes of one or two pixels have no edge that could fray. -->
          <RangeField
            v-model="brush.pixelSoftness" v-bind="ranges.pixelSoftness" class="toolbar__range" label="Softness"
            :disabled="brush.pixelSize < 3" title="Loosens the edge of the brush"
          />
        </template>
      </div>
      <div class="segments" role="group" aria-label="View">
        <button
          v-for="option in views" :key="option.id" type="button"
          :aria-pressed="view === option.id" @click="view = option.id"
        >
          {{ option.label }}
        </button>
      </div>
    </div>
    <p class="visually-hidden" aria-live="polite">{{ settings.width }} by {{ settings.height }} px</p>
  </header>
</template>

<style scoped lang="scss">
.toolbar {
  display: grid;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);

  &__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  &__brush {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 20px;
    min-height: 42px;
  }

  &__range {
    width: 148px;
  }

  &__error {
    margin: 0;
    color: var(--error);
  }
}

.swatches {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;

  &__item {
    width: 26px;
    height: 26px;
    padding: 0;
    // Keeps dark swatches visible on a dark toolbar.
    border: 1px solid light-dark(transparent, rgb(255 255 255 / 0.22));
    cursor: pointer;

    &[aria-pressed='true'] {
      box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--ink);
      z-index: 1;
    }
  }

  &__custom {
    width: 40px;
    height: 26px;
    margin-left: 6px;
  }
}
</style>
