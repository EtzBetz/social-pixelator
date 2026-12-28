import type { Grid } from './grid'
import type { Layout, Offset } from './groups'
import { hash2 } from './random'

export interface Point {
  x: number
  y: number
}

function cellIndexAt(grid: Grid, point: Point, offset: Offset): number {
  const c = Math.floor((point.x - offset.x) / grid.size)
  const r = Math.floor((point.y - offset.y) / grid.size)
  return c < 0 || r < 0 || c >= grid.cols || r >= grid.rows ? -1 : r * grid.cols + c
}

/**
 * The grid to draw on at a point: that of the group under it, else of a group next to it,
 * else the one of the nearest corner.
 */
export function offsetAt(grid: Grid, layout: Layout, point: Point): Offset {
  const { cols, rows, shiftX, shiftY } = grid
  const nearest = {
    x: point.x > grid.width / 2 ? shiftX : 0,
    y: point.y > grid.height / 2 ? shiftY : 0,
  }
  if (!shiftX && !shiftY) return nearest

  for (const reach of [0, 1]) {
    for (const x of new Set([nearest.x, 0, shiftX])) {
      for (const y of new Set([nearest.y, 0, shiftY])) {
        const i = cellIndexAt(grid, point, { x, y })
        if (i < 0) continue
        const c = i % cols
        const r = (i - c) / cols
        for (let nr = Math.max(0, r - reach); nr <= Math.min(rows - 1, r + reach); nr++) {
          for (let nc = Math.max(0, c - reach); nc <= Math.min(cols - 1, c + reach); nc++) {
            const offset = layout.offsets[layout.labels[nr * cols + nc]]
            if (offset && offset.x === x && offset.y === y) return offset
          }
        }
      }
    }
  }
  return nearest
}

export interface PixelBrush {
  /** In cells. */
  diameter: number
  /** 0 = every cell of the shape, 1 = cells get sparse right from the center. */
  softness: number
}

/** Tolerance for cells whose center lies exactly on the rim. */
const RIM = 1e-6
/** Fixed, so that a preview shows the same cells that a click then changes. */
const FRAY_SEED = 20

/**
 * Moves a brush to the closest position where it covers whole cells: centered on a cell for odd
 * diameters, on a corner between cells for even ones. That way its shape never depends on the pointer.
 */
export function snapToGrid(grid: Grid, point: Point, diameter: number, offset: Offset): Point {
  const snap = (value: number, shift: number) => {
    const cells = (value - shift) / grid.size
    return (diameter % 2 ? Math.floor(cells) + 0.5 : Math.round(cells)) * grid.size + shift
  }
  return { x: snap(point.x, offset.x), y: snap(point.y, offset.y) }
}

/** Soft brushes skip more and more cells towards the rim, like the loose edges of generated groups. */
function covers({ diameter, softness }: PixelBrush, distance: number, c: number, r: number): boolean {
  const radius = diameter / 2
  if (distance > radius + RIM) return false
  // The innermost cells are always covered, so every click has an effect.
  const innermost = diameter % 2 ? 0 : Math.SQRT1_2
  const core = Math.max(innermost, radius * (1 - softness))
  return distance <= core + RIM || hash2(c, r, FRAY_SEED) < (radius - distance) / (radius - core)
}

/** Visits the cells under a round brush at a snapped position. */
export function cellsUnderBrush(
  grid: Grid, center: Point, brush: PixelBrush, offset: Offset, visit: (index: number) => void,
): void {
  const { size, cols, rows } = grid
  const x = (center.x - offset.x) / size
  const y = (center.y - offset.y) / size
  const radius = brush.diameter / 2
  const lastRow = Math.min(rows - 1, Math.floor(y + radius))
  const lastCol = Math.min(cols - 1, Math.floor(x + radius))
  for (let r = Math.max(0, Math.floor(y - radius)); r <= lastRow; r++) {
    for (let c = Math.max(0, Math.floor(x - radius)); c <= lastCol; c++) {
      if (covers(brush, Math.hypot(c + 0.5 - x, r + 0.5 - y), c, r)) visit(r * cols + c)
    }
  }
}

/** Visits filled cells under the brush at the position where they are actually drawn. */
export function filledUnderBrush(
  grid: Grid, layout: Layout, center: Point, brush: PixelBrush, visit: (index: number) => void,
): void {
  for (const x of new Set([0, grid.shiftX])) {
    for (const y of new Set([0, grid.shiftY])) {
      cellsUnderBrush(grid, center, brush, { x, y }, (i) => {
        const offset = layout.offsets[layout.labels[i]]
        if (offset && offset.x === x && offset.y === y) visit(i)
      })
    }
  }
}

/** SVG path around all cells a brush can reach, in cells from the top left of its bounding box. */
export function brushOutline(diameter: number): string {
  const radius = diameter / 2
  const inside = (c: number, r: number) => Math.hypot(c + 0.5 - radius, r + 0.5 - radius) <= radius + RIM
  let path = ''
  for (let r = 0; r < diameter; r++) {
    for (let c = 0; c < diameter; c++) {
      if (!inside(c, r)) continue
      if (!inside(c, r - 1)) path += `M${c} ${r}h1`
      if (!inside(c, r + 1)) path += `M${c} ${r + 1}h1`
      if (!inside(c - 1, r)) path += `M${c} ${r}v1`
      if (!inside(c + 1, r)) path += `M${c + 1} ${r}v1`
    }
  }
  return path
}

/** Evenly spaced points from (excluding) `from` to (including) `to`. */
export function interpolate(from: Point, to: Point, spacing: number): Point[] {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / spacing))
  return Array.from({ length: steps }, (_, i) => ({
    x: from.x + ((to.x - from.x) * (i + 1)) / steps,
    y: from.y + ((to.y - from.y) * (i + 1)) / steps,
  }))
}
