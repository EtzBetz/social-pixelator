import type { Grid } from './grid'
import type { Layout } from './groups'

export interface Pattern {
  grid: Grid
  layout: Layout
  opacity: Float32Array
}

export type Rgb = [number, number, number]

export function parseHex(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

/** Looks up the color map under a point; unpainted areas show the neutral color. */
export function sampleColor(map: ImageData, u: number, v: number, neutral: Rgb): Rgb {
  const x = Math.min(map.width - 1, Math.max(0, Math.floor(u * map.width)))
  const y = Math.min(map.height - 1, Math.max(0, Math.floor(v * map.height)))
  const i = (y * map.width + x) * 4
  const alpha = map.data[i + 3] / 255
  const mix = (channel: 0 | 1 | 2) =>
    Math.round(map.data[i + channel] * alpha + neutral[channel] * (1 - alpha))
  return [mix(0), mix(1), mix(2)]
}

export function renderPattern(
  ctx: CanvasRenderingContext2D,
  pattern: Pattern,
  map: ImageData,
  neutralHex: string,
  background: string | null,
  image: CanvasImageSource | null,
): void {
  const { grid, layout, opacity } = pattern
  const { width, height, size, cols } = grid
  const neutral = parseHex(neutralHex)

  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, width, height)
  if (background) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, width, height)
  }
  if (image) ctx.drawImage(image, 0, 0, width, height)
  for (let i = 0; i < opacity.length; i++) {
    const label = layout.labels[i]
    if (label < 0) continue
    const c = i % cols
    const offset = layout.offsets[label]
    const x = c * size + offset.x
    const y = ((i - c) / cols) * size + offset.y
    const [r, g, b] = sampleColor(map, (x + size / 2) / width, (y + size / 2) / height, neutral)
    ctx.globalAlpha = opacity[i]
    ctx.fillStyle = `rgb(${r},${g},${b})`
    ctx.fillRect(x, y, size, size)
  }
  ctx.globalAlpha = 1
}
