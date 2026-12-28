import type { Grid } from './grid'
import { hash2, valueNoise } from './random'

export interface GenerateOptions {
  seed: number
  /** Share of cells that contain a pixel, 0..1. */
  coverage: number
  /** Typical group diameter, in cells. */
  groupSize: number
  /** How strongly groups gather in the corners, 0..1. */
  cornerPull: number
  /** How frayed the outlines are, 0..1. */
  scatter: number
}

export function generateCells(grid: Grid, options: GenerateOptions): Uint8Array {
  const { cols, rows } = grid
  const { seed, coverage, groupSize, cornerPull, scatter } = options
  const total = cols * rows
  const cells = new Uint8Array(total)
  const target = Math.round(total * coverage)
  if (target <= 0) return cells

  const scores = new Float32Array(total)
  for (let r = 0; r < rows; r++) {
    const v = Math.abs((2 * (r + 0.5)) / rows - 1)
    for (let c = 0; c < cols; c++) {
      const u = Math.abs((2 * (c + 0.5)) / cols - 1)
      const x = c / groupSize
      const y = r / groupSize
      const shape = valueNoise(x, y, seed) * 0.7 + valueNoise(x * 2.3, y * 2.3, seed + 1) * 0.3
      scores[r * cols + c] =
        shape + cornerPull * (u * u + v * v) * 0.5 + scatter * (hash2(c, r, seed + 2) - 0.5) * 0.7
    }
  }

  // Taking the threshold from the sorted scores makes the coverage slider exact.
  const threshold = scores.slice().sort()[total - Math.min(target, total)]
  for (let i = 0; i < total; i++) cells[i] = scores[i] >= threshold ? 1 : 0

  // Single-cell holes would count as a group edge and punch faint spots into the core.
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const i = r * cols + c
      if (!cells[i] && cells[i - 1] && cells[i + 1] && cells[i - cols] && cells[i + cols]) cells[i] = 1
    }
  }
  return cells
}

/** Applies manual edits (1 = added, -1 = erased) on top of the generated cells. */
export function applyEdits(cells: Uint8Array, edits: Int8Array): Uint8Array {
  return cells.map((cell, i) => (edits[i] === 0 ? cell : edits[i] > 0 ? 1 : 0))
}
