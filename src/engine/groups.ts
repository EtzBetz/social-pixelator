import type { Grid } from './grid'

export interface Offset {
  x: number
  y: number
}

export interface Layout {
  /** Group index per cell, -1 for empty cells. */
  labels: Int32Array
  /** Shift of every group against the top-left grid, in image px. */
  offsets: Offset[]
}

/**
 * Finds connected groups and aligns each one to its nearest corner.
 * Pixels that only touch diagonally count as connected, so touching pixels never shift apart.
 */
export function layoutGroups(cells: Uint8Array, grid: Grid): Layout {
  const { cols, rows, shiftX, shiftY } = grid
  const labels = new Int32Array(cells.length).fill(-1)
  const offsets: Offset[] = []
  const stack: number[] = []

  for (let start = 0; start < cells.length; start++) {
    if (!cells[start] || labels[start] !== -1) continue
    const label = offsets.length
    let minC = cols, maxC = 0, minR = rows, maxR = 0
    let sumC = 0, sumR = 0, count = 0
    labels[start] = label
    stack.push(start)

    while (stack.length) {
      const i = stack.pop()!
      const c = i % cols
      const r = (i - c) / cols
      minC = Math.min(minC, c)
      maxC = Math.max(maxC, c)
      minR = Math.min(minR, r)
      maxR = Math.max(maxR, r)
      sumC += c
      sumR += r
      count++
      for (let nr = Math.max(0, r - 1); nr <= Math.min(rows - 1, r + 1); nr++) {
        for (let nc = Math.max(0, c - 1); nc <= Math.min(cols - 1, c + 1); nc++) {
          const n = nr * cols + nc
          if (cells[n] && labels[n] === -1) {
            labels[n] = label
            stack.push(n)
          }
        }
      }
    }

    offsets.push({
      x: isNearerToEnd(minC, maxC, sumC / count, cols) ? shiftX : 0,
      y: isNearerToEnd(minR, maxR, sumR / count, rows) ? shiftY : 0,
    })
  }
  return { labels, offsets }
}

/** Compares the gaps to both edges; on a tie the side holding more of the group wins. */
function isNearerToEnd(min: number, max: number, mean: number, count: number): boolean {
  const startGap = min
  const endGap = count - 1 - max
  return startGap === endGap ? mean > (count - 1) / 2 : endGap < startGap
}
