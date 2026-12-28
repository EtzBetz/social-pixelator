import type { Grid } from './grid'
import { hash2, valueNoise } from './random'

export interface OpacityOptions {
  seed: number
  /** Highest opacity a pixel on the outline of a group can have, 0..1. */
  edge: number
  /** Highest opacity in the core of a group, 0..1. */
  core: number
  /** Number of cells it takes to get from edge to core. */
  falloff: number
  /** How far pixels may drop below their highest opacity, 0..1. */
  variation: number
}

const MIN_OPACITY = 0.04

/**
 * Distance of every filled cell to the nearest empty one (outline = 1).
 * The image border is no outline: a group touching it looks like it continues outside.
 */
export function distanceToEdge(cells: Uint8Array, cols: number, rows: number): Float32Array {
  const distance = new Float32Array(cells.length)
  for (let i = 0; i < cells.length; i++) distance[i] = cells[i] ? Infinity : 0

  const relax = (i: number, c: number, r: number, dc: number, dr: number, cost: number) => {
    const nc = c + dc
    const nr = r + dr
    if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) return
    distance[i] = Math.min(distance[i], distance[nr * cols + nc] + cost)
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c
      relax(i, c, r, -1, 0, 1)
      relax(i, c, r, 0, -1, 1)
      relax(i, c, r, -1, -1, Math.SQRT2)
      relax(i, c, r, 1, -1, Math.SQRT2)
    }
  }
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = cols - 1; c >= 0; c--) {
      const i = r * cols + c
      relax(i, c, r, 1, 0, 1)
      relax(i, c, r, 0, 1, 1)
      relax(i, c, r, 1, 1, Math.SQRT2)
      relax(i, c, r, -1, 1, Math.SQRT2)
    }
  }
  return distance
}

export function computeOpacity(cells: Uint8Array, grid: Grid, options: OpacityOptions): Float32Array {
  const { cols, rows } = grid
  const { seed, edge, core, falloff, variation } = options
  const distance = distanceToEdge(cells, cols, rows)
  const opacity = new Float32Array(cells.length)

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c
      if (!cells[i]) continue
      const t = Math.min(1, (distance[i] - 1) / falloff)
      const highest = edge + (core - edge) * t * t * (3 - 2 * t)
      // Soft patches plus per-pixel sparkle: pure randomness looks like static.
      const drop = valueNoise(c / 3, r / 3, seed + 10) * 0.45 + hash2(c, r, seed + 11) * 0.55
      opacity[i] = Math.max(Math.min(MIN_OPACITY, highest), highest * (1 - variation * drop))
    }
  }
  return opacity
}
