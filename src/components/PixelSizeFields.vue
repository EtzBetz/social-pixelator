<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import { pixelatorKey } from '../composables/usePixelator'
import { commitNumber } from './commitNumber'

const { settings, grid, sizeRange, suggestions, previewScale, setPixelSize } = inject(pixelatorKey)!

/** Links a number with its square while either of them is pointed at. */
const highlighted = ref<number | null>(null)

const describe = ({ size, exact }: { size: number; exact: boolean }) =>
  `${size} px, ${exact ? 'fits exactly' : 'almost fits'}`

const dimensions = (side: number) => ({ width: `${side}px`, height: `${side}px` })
/** A square that is as big as such a pixel in the preview. */
const square = (size: number) => dimensions(size * previewScale.value)

/** Large to small, so that every square stays reachable on top of the bigger ones. */
const squares = computed(() => [...suggestions.value].reverse())

/** Screen px that a custom size may extend past the largest suggestion before it is faded out. */
const OVERHANG = 24
const chart = computed(() => {
  const largest = Math.max(...suggestions.value.map(({ size }) => size)) * previewScale.value
  const current = settings.pixelSize * previewScale.value
  const side = Math.max(largest, Math.min(current, largest + OVERHANG))
  return { style: dimensions(side), cropped: current > side }
})

const fitText = computed(() => {
  const { cols, rows, shiftX, shiftY } = grid.value
  if (!shiftX && !shiftY) return `This size fits exactly ${cols} times across and ${rows} times down.`
  const across = Math.round(settings.width / settings.pixelSize)
  const down = Math.round(settings.height / settings.pixelSize)
  return `This size fits about ${across} times across and ${down} times down. ` +
    'That is not an exact fit, so each group lines up with its nearest corner.'
})
</script>

<template>
  <div class="pixel-size">
    <div class="segments" role="group" aria-label="Suggested pixel sizes">
      <button
        v-for="suggestion in suggestions" :key="suggestion.size" class="pixel-size__option" type="button"
        :class="{ 'pixel-size__option--highlighted': highlighted === suggestion.size }"
        :aria-pressed="settings.pixelSize === suggestion.size"
        :aria-label="describe(suggestion)" :title="describe(suggestion)"
        @click="setPixelSize(suggestion.size)"
        @pointerenter="highlighted = suggestion.size" @pointerleave="highlighted = null"
        @focus="highlighted = suggestion.size" @blur="highlighted = null"
      >
        {{ suggestion.size }}
      </button>
    </div>

    <label class="pixel-size__custom">
      <span>Custom size (px)</span>
      <input
        type="number" :value="settings.pixelSize" :min="sizeRange.min" :max="sizeRange.max"
        @change="commitNumber($event, setPixelSize, () => settings.pixelSize)"
      />
    </label>

    <div class="pixel-size__result">
      <!-- A shortcut for the mouse; the buttons above offer the same choice to everyone. -->
      <div
        class="pixel-size__chart" :class="{ 'pixel-size__chart--cropped': chart.cropped }"
        :style="chart.style" aria-hidden="true"
      >
        <span class="pixel-size__current" :style="{ ...square(settings.pixelSize), '--pixel': settings.neutral }" />
        <span
          v-for="suggestion in squares" :key="suggestion.size" class="pixel-size__square"
          :class="{ 'pixel-size__square--highlighted': highlighted === suggestion.size }"
          :style="square(suggestion.size)" :title="describe(suggestion)"
          @click="setPixelSize(suggestion.size)"
          @pointerenter="highlighted = suggestion.size" @pointerleave="highlighted = null"
        />
      </div>
      <p class="pixel-size__note" aria-live="polite">{{ fitText }}</p>
    </div>
  </div>
</template>

<style scoped lang="scss">
.pixel-size {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  min-width: 0;

  &__option {
    flex: 1;
    min-width: 0;
    padding: 0;
    font-variant-numeric: tabular-nums;

    &--highlighted:not([aria-pressed='true']) {
      background: var(--hover);
    }
  }

  &__custom {
    display: grid;
    grid-template-columns: 1fr 88px;
    align-items: center;
  }

  &__result {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }

  // All sizes share the top left corner, like a chart of paper sizes.
  // Each square only draws its right and bottom edge, so the shared edges do not add up to a thick line.
  &__chart {
    position: relative;
    flex: none;
    max-width: 100%;
    max-height: 280px;
    overflow: hidden;
    box-shadow: inset 1px 1px var(--chart-line);

    --chart-line: color-mix(in srgb, var(--ink) 24%, transparent);

    // The pixel is bigger than the chart: let it run out instead of ending at a false edge.
    &--cropped {
      mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent),
        linear-gradient(to bottom, #000 calc(100% - 24px), transparent);
      mask-composite: intersect;
    }
  }

  &__current,
  &__square {
    position: absolute;
    top: 0;
    left: 0;
  }

  // Translucent like most pixels in the pattern, which also keeps the smaller squares visible inside.
  &__current {
    border: 1px solid var(--ink);
    background: color-mix(in srgb, var(--pixel) 40%, transparent);
    transition: width 0.18s cubic-bezier(0.2, 0.8, 0.2, 1), height 0.18s cubic-bezier(0.2, 0.8, 0.2, 1);

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }

  &__square {
    border: solid var(--chart-line);
    border-width: 0 1px 1px 0;
    cursor: pointer;

    &--highlighted {
      border: 1px solid var(--ink);
      background: color-mix(in srgb, var(--ink) 10%, transparent);
    }
  }

  &__note {
    flex: 1 1 120px;
    margin: 0;
    color: var(--ink-soft);
  }
}
</style>
