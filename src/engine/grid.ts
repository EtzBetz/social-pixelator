export interface Grid {
  width: number
  height: number
  /** Side length of a pixel, in image px. */
  size: number
  cols: number
  rows: number
  /**
   * Shift (<= 0) that moves the grid from the left/top edge to the right/bottom edge.
   * 0 when the pixel size divides the resolution evenly.
   */
  shiftX: number
  shiftY: number
}

export const MIN_RESOLUTION = 64
export const MAX_RESOLUTION = 8192
const MAX_CELLS = 150_000

export function createGrid(width: number, height: number, size: number): Grid {
  const cols = Math.ceil(width / size)
  const rows = Math.ceil(height / size)
  return { width, height, size, cols, rows, shiftX: width - cols * size, shiftY: height - rows * size }
}

/** Allowed pixel sizes: small enough to be a pattern, large enough to stay responsive. */
export function pixelSizeRange(width: number, height: number): { min: number; max: number } {
  const min = Math.max(4, Math.ceil(Math.sqrt((width * height) / MAX_CELLS)))
  return { min, max: Math.max(min, Math.floor(Math.min(width, height) / 2)) }
}

/** Nearest-neighbour copy of per-cell data onto a grid with other dimensions. */
export function resampleCells(
  source: Int8Array, fromCols: number, fromRows: number, cols: number, rows: number,
): Int8Array {
  const result = new Int8Array(cols * rows)
  for (let r = 0; r < rows; r++) {
    const sourceRow = Math.floor(((r + 0.5) / rows) * fromRows)
    for (let c = 0; c < cols; c++) {
      result[r * cols + c] = source[sourceRow * fromCols + Math.floor(((c + 0.5) / cols) * fromCols)]
    }
  }
  return result
}
