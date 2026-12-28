<script setup lang="ts">
import { inject, nextTick, useTemplateRef } from 'vue'
import { pixelatorKey } from '../composables/usePixelator'
import type { ImageFit } from '../engine/fit'

const { settings, backgroundImage, fillColorsFromImage } = inject(pixelatorKey)!
const input = useTemplateRef('input')
const chooseButton = useTemplateRef('chooseButton')

const fills = [
  { transparent: false, label: 'Solid' },
  { transparent: true, label: 'Transparent' },
]
const fits: { id: ImageFit; label: string; hint: string }[] = [
  { id: 'cover', label: 'Fill', hint: 'Cover the whole area and crop what sticks out' },
  { id: 'contain', label: 'Fit', hint: 'Show the whole image, with the background color around it' },
]

function onChange() {
  const file = input.value!.files?.[0]
  if (file) backgroundImage.load(file)
  // Lets the same file be chosen again, e.g. after removing it.
  input.value!.value = ''
}

async function remove() {
  backgroundImage.set(null)
  // The pressed button disappears, so hand its keyboard focus on.
  await nextTick()
  chooseButton.value?.focus()
}
</script>

<template>
  <div class="background">
    <div class="background__group" role="group" aria-labelledby="background-image">
      <input ref="input" type="file" accept="image/*" aria-label="Background image file" hidden @change="onChange" />
      <div class="background__header">
        <h3 id="background-image">Image</h3>
        <div v-if="backgroundImage.layer" class="segments" role="group" aria-label="Image fit">
          <button
            v-for="option in fits" :key="option.id" type="button" :title="option.hint"
            :aria-pressed="settings.imageFit === option.id" @click="settings.imageFit = option.id"
          >
            {{ option.label }}
          </button>
        </div>
      </div>
      <template v-if="backgroundImage.layer">
        <div class="background__row">
          <img
            class="background__tile background__tile--image background__tile--checker"
            :src="backgroundImage.thumbnail" alt=""
          />
          <div class="background__file">
            <span class="background__detail" :title="backgroundImage.name">{{ backgroundImage.name }}</span>
            <div class="background__actions">
              <button class="button" type="button" @click="input!.click()">Replace</button>
              <button class="button" type="button" @click="remove">Remove</button>
            </div>
          </div>
        </div>
        <button
          class="button" type="button" title="Give each pixel the color of the part of the image it covers"
          @click="fillColorsFromImage()"
        >
          Use as pixel colors
        </button>
      </template>
      <button v-else ref="chooseButton" class="button" type="button" @click="input!.click()">Choose image</button>
      <p v-if="backgroundImage.failed" class="background__error" role="alert">
        This file could not be opened as an image. Try a PNG, JPG or WebP.
      </p>
    </div>

    <div class="background__group" role="group" aria-labelledby="background-color">
      <div class="background__header">
        <h3 id="background-color">Color</h3>
        <div class="segments" role="group" aria-label="Color mode">
          <button
            v-for="fill in fills" :key="fill.label" type="button"
            :aria-pressed="settings.transparent === fill.transparent"
            @click="settings.transparent = fill.transparent"
          >
            {{ fill.label }}
          </button>
        </div>
      </div>
      <div v-if="settings.transparent" class="background__row">
        <span class="background__tile background__tile--checker" />
        <span class="background__detail">See-through in the PNG</span>
      </div>
      <label v-else class="background__row background__row--clickable">
        <input v-model="settings.background" class="background__tile" type="color" aria-label="Background color" />
        <span class="background__detail">{{ settings.background }}</span>
      </label>
    </div>
  </div>
</template>

<style scoped lang="scss">
.background {
  display: grid;
  gap: 24px;

  &__group {
    display: grid;
    gap: 8px;
    min-width: 0;
  }

  // As tall as the mode switch, so the title keeps its place when the switch is not there.
  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 32px;
  }

  &__row {
    display: grid;
    grid-template-columns: 60px minmax(0, 1fr);
    align-items: center;
    gap: 12px;

    &--clickable {
      cursor: pointer;
    }
  }

  // One width for color and image, so both previews and their details share the same edges.
  &__tile {
    display: block;
    width: 60px;
    height: 32px;
    border: 1px solid var(--line);

    &--checker {
      background: var(--checker) 0 0 / 12px 12px;
    }

    &--image {
      height: 60px;
    }
  }

  &__file {
    display: grid;
    gap: 8px;
  }

  &__detail {
    overflow: hidden;
    color: var(--ink-soft);
    font-variant-numeric: tabular-nums;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }

  &__error {
    margin: 0;
    color: var(--error);
  }
}
</style>
