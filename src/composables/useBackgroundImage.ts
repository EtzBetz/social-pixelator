import { computed, reactive, ref, shallowRef } from 'vue'
import { fitImage, type ImageFit } from '../engine/fit'
import type { Settings } from '../engine/settings'
import { decodeImage } from './files'

/** Twice the displayed size, for sharp thumbnails on high-density screens. */
const THUMBNAIL_SIZE = 120

function drawFitted(image: HTMLImageElement, width: number, height: number, fit: ImageFit) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const target = fitImage(image.naturalWidth, image.naturalHeight, width, height, fit)
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, target.x, target.y, target.width, target.height)
  return canvas
}

export interface BackgroundImage {
  file: File
  element: HTMLImageElement
}

/** An image chosen by the user, scaled to the output resolution and drawn beneath the pixels. */
export function useBackgroundImage(settings: Settings) {
  const current = shallowRef<BackgroundImage | null>(null)
  const failed = ref(false)
  let latestLoad = 0

  /** Scaled once per change instead of on every redraw, which keeps painting smooth on large photos. */
  const layer = computed(
    () => current.value && drawFitted(current.value.element, settings.width, settings.height, settings.imageFit),
  )
  const thumbnail = computed(() =>
    current.value ? drawFitted(current.value.element, THUMBNAIL_SIZE, THUMBNAIL_SIZE, 'cover').toDataURL() : '',
  )
  const name = computed(() => current.value?.file.name ?? '')

  async function load(file: File) {
    const id = ++latestLoad
    failed.value = false
    try {
      const element = await decodeImage(file)
      if (id === latestLoad) current.value = { file, element }
    } catch {
      if (id === latestLoad) failed.value = true
    }
  }

  /** Also cancels an image that is still loading. */
  function set(image: BackgroundImage | null) {
    latestLoad++
    current.value = image
    failed.value = false
  }

  return reactive({ current, layer, thumbnail, name, failed, load, set })
}
