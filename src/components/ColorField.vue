<script setup lang="ts">
defineProps<{ label: string }>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <label class="color">
    <span>{{ label }}</span>
    <span class="color__value">{{ model }}</span>
    <input v-model="model" class="color__input" type="color" />
  </label>
</template>

<style scoped lang="scss">
.color {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;

  &__value {
    margin-left: auto;
    color: var(--ink-soft);
    font-variant-numeric: tabular-nums;
  }

  &__input {
    width: 40px;
    height: 28px;
  }
}
</style>
