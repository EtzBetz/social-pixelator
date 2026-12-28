import { pixelSizeRange } from './grid'

export interface SizeSuggestion {
  size: number
  /** True when the size divides both dimensions, so every alignment coincides. */
  exact: boolean
}

/** Rough number of pixels along the longer side, from fine to coarse. */
const DENSITIES = [96, 60, 40, 27, 18, 12]

/** How much of a pixel would be cut off at the far edge, in [0, 1). */
const cutOff = (length: number, size: number) => (size - (length % size)) % size / size

export function suggestPixelSizes(width: number, height: number): SizeSuggestion[] {
  const { min, max } = pixelSizeRange(width, height)
  const found = new Map<number, SizeSuggestion>()

  for (const density of DENSITIES) {
    const ideal = Math.max(width, height) / density
    let best = 0
    let bestScore = Infinity
    const from = Math.max(min, Math.floor(ideal * 0.75))
    const to = Math.min(max, Math.ceil(ideal * 1.3))
    for (let size = from; size <= to; size++) {
      const waste = cutOff(width, size) + cutOff(height, size)
      const score = waste * 2 + Math.abs(size - ideal) / ideal + (waste > 0 ? 0.5 : 0)
      if (score < bestScore) {
        bestScore = score
        best = size
      }
    }
    if (best) found.set(best, { size: best, exact: width % best === 0 && height % best === 0 })
  }
  return [...found.values()].sort((a, b) => a.size - b.size)
}
