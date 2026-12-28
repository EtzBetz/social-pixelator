<script setup lang="ts">
import { computed, useId } from 'vue'

const props = withDefaults(
  defineProps<{ label: string; min: number; max: number; step: number; format?: (value: number) => string; disabled?: boolean }>(),
  { format: (value: number) => `${Math.round(value * 100)}%` },
)
const model = defineModel<number>({ required: true })
const id = useId()
const fill = computed(() => `${((model.value - props.min) / (props.max - props.min || 1)) * 100}%`)
</script>

<template>
  <div class="range" :class="{ 'range--disabled': disabled }">
    <label class="range__label" :for="id">{{ label }}</label>
    <output class="range__value" :for="id">{{ format(model) }}</output>
    <input
      :id="id" v-model.number="model" class="range__input" type="range"
      :min="min" :max="max" :step="step" :disabled="disabled" :aria-valuetext="format(model)" :style="{ '--fill': fill }"
    />
  </div>
</template>

<style scoped lang="scss">
@mixin thumb {
  width: 12px;
  height: 18px;
  border: 2px solid var(--surface);
  border-radius: 0;
  background: var(--ink);
}

.range {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px 8px;

  &--disabled {
    opacity: 0.45;
  }

  &__value {
    color: var(--ink-soft);
    font-variant-numeric: tabular-nums;
  }

  &__input {
    grid-column: 1 / -1;
    width: 100%;
    height: 22px;
    margin: 0;
    appearance: none;
    background: linear-gradient(var(--ink) 0 0) left center / var(--fill) 4px no-repeat,
      linear-gradient(var(--line) 0 0) center / 100% 4px no-repeat;
    cursor: pointer;

    &:disabled {
      cursor: default;
    }

    &::-webkit-slider-thumb {
      appearance: none;
      @include thumb;
    }

    &::-moz-range-thumb {
      box-sizing: border-box;
      @include thumb;
    }
  }
}
</style>
