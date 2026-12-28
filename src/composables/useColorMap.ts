import { ref } from 'vue'
import type { Point } from '../engine/brush'

/** The map is only sampled once per pixel, so it can be smaller than the image. */
const MAX_SIDE = 1024

export interface ColorStamp {
  /** Diameter in image px. */
  diameter: number
  /** 0 = hard circle, 1 = fades out from the center. */
  softness: number
  /** Hex color, or null to erase. */
  color: string | null
}

function stampOnto(
  ctx: CanvasRenderingContext2D, points: Point[], scale: number, { diameter, softness, color }: ColorStamp,
) {
  const radius = Math.max(0.5, (diameter / 2) * scale)
  const paint = color ?? '#000000'
  ctx.globalCompositeOperation = color ? 'source-over' : 'destination-out'
  for (const point of points) {
    const x = point.x * scale
    const y = point.y * scale
    if (softness > 0) {
      const gradient = ctx.createRadialGradient(x, y, radius * (1 - softness), x, y, radius)
      gradient.addColorStop(0, paint)
      gradient.addColorStop(1, `${paint}00`)
      ctx.fillStyle = gradient
    } else {
      ctx.fillStyle = paint
    }
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalCompositeOperation = 'source-over'
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

export function useColorMap(width: number, height: number) {
  const canvas = createCanvas(1, 1)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  /** Shows the painting as it would look after one more stamp. */
  const previewCanvas = createCanvas(1, 1)
  const previewCtx = previewCanvas.getContext('2d', { willReadFrequently: true })!
  /** Increases with every change, so that renders can depend on the canvas content. */
  const version = ref(0)
  let scale = 1
  /** The painting at the size it was last changed at, while the canvas shows it resized. Makes resizing lossless. */
  let original: HTMLCanvasElement | null = null

  /** Adapts to a new image resolution and stretches the existing painting onto it. */
  function resize(imageWidth: number, imageHeight: number) {
    const source = snapshot()
    scale = Math.min(1, MAX_SIDE / Math.max(imageWidth, imageHeight))
    canvas.width = Math.max(1, Math.round(imageWidth * scale))
    canvas.height = Math.max(1, Math.round(imageHeight * scale))
    restore(source)
  }

  function snapshot(): HTMLCanvasElement {
    const source = original ?? canvas
    const copy = createCanvas(source.width, source.height)
    copy.getContext('2d')!.drawImage(source, 0, 0)
    return copy
  }

  function restore(source: HTMLCanvasElement) {
    const fits = source.width === canvas.width && source.height === canvas.height
    original = fits ? null : source
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
    version.value++
  }

  function stamp(points: Point[], options: ColorStamp) {
    original = null
    stampOnto(ctx, points, scale, options)
    version.value++
  }

  /** Draws the painting plus one stamp onto the preview canvas and returns its colors. */
  function preview(point: Point, options: ColorStamp): ImageData {
    if (previewCanvas.width !== canvas.width) previewCanvas.width = canvas.width
    if (previewCanvas.height !== canvas.height) previewCanvas.height = canvas.height
    previewCtx.clearRect(0, 0, canvas.width, canvas.height)
    previewCtx.drawImage(canvas, 0, 0)
    stampOnto(previewCtx, [point], scale, options)
    return previewCtx.getImageData(0, 0, canvas.width, canvas.height)
  }

  function clear() {
    original = null
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    version.value++
  }

  /** Replaces the painting with an image that covers the whole output. Transparent areas stay unpainted. */
  function fill(image: HTMLCanvasElement) {
    clear()
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  }

  const read = () => ctx.getImageData(0, 0, canvas.width, canvas.height)
  const isEmpty = () => read().data.every((channel) => channel === 0)

  resize(width, height)
  return { canvas, previewCanvas, version, resize, snapshot, restore, stamp, preview, clear, fill, read, isEmpty }
}
