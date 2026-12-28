import { describe, expect, it } from 'vitest'
import { brushOutline, cellsUnderBrush, filledUnderBrush, offsetAt, snapToGrid, type PixelBrush } from './brush'
import { fitImage } from './fit'
import { applyEdits, generateCells } from './generate'
import { createGrid, resampleCells } from './grid'
import { layoutGroups } from './groups'
import { computeOpacity, distanceToEdge } from './opacity'
import { parseProject, serializeProject, type ProjectFile } from './project'
import { sampleColor } from './render'
import { DEFAULT_BRUSH, DEFAULT_SETTINGS } from './settings'
import { suggestPixelSizes } from './suggest'

const options = { seed: 7, coverage: 0.3, groupSize: 6, cornerPull: 0.5, scatter: 0.3 }

/** 100x100 with 30px pixels: 4x4 cells, far-edge grid shifted by -20. */
const uneven = createGrid(100, 100, 30)
const fill = (...cells: [number, number][]) => {
  const result = new Uint8Array(16)
  for (const [c, r] of cells) result[r * 4 + c] = 1
  return result
}

describe('alignment', () => {
  it('aligns separate groups to their own nearest corner', () => {
    const cells = fill([0, 0], [3, 0], [0, 3], [3, 3])
    const { labels, offsets } = layoutGroups(cells, uneven)
    const at = (c: number, r: number) => offsets[labels[r * 4 + c]]
    expect(at(0, 0)).toEqual({ x: 0, y: 0 })
    expect(at(3, 0)).toEqual({ x: -20, y: 0 })
    expect(at(0, 3)).toEqual({ x: 0, y: -20 })
    expect(at(3, 3)).toEqual({ x: -20, y: -20 })
  })

  it('treats diagonal contact as connected', () => {
    expect(layoutGroups(fill([1, 1], [2, 2]), uneven).offsets).toHaveLength(1)
  })

  it('only cuts off pixels of groups that touch opposite edges', () => {
    for (let seed = 0; seed < 40; seed++) {
      const grid = createGrid(1200, 627, 37)
      const cells = generateCells(grid, { ...options, seed })
      const { labels, offsets } = layoutGroups(cells, grid)
      const touches = offsets.map(() => ({ l: false, r: false, t: false, b: false }))
      labels.forEach((label, i) => {
        if (label < 0) return
        const c = i % grid.cols
        const r = Math.floor(i / grid.cols)
        if (c === 0) touches[label].l = true
        if (c === grid.cols - 1) touches[label].r = true
        if (r === 0) touches[label].t = true
        if (r === grid.rows - 1) touches[label].b = true
      })
      labels.forEach((label, i) => {
        if (label < 0) return
        const x = (i % grid.cols) * grid.size + offsets[label].x
        const y = Math.floor(i / grid.cols) * grid.size + offsets[label].y
        const t = touches[label]
        if (!(t.l && t.r)) expect(x >= 0 && x + grid.size <= grid.width).toBe(true)
        if (!(t.t && t.b)) expect(y >= 0 && y + grid.size <= grid.height).toBe(true)
      })
    }
  })
})

describe('opacity', () => {
  it('never exceeds the edge opacity on the outline of a group', () => {
    const grid = createGrid(1080, 1080, 27)
    const cells = generateCells(grid, options)
    const opacity = computeOpacity(cells, grid, { seed: 7, edge: 0.3, core: 1, falloff: 3, variation: 0.5 })
    const distance = distanceToEdge(cells, grid.cols, grid.rows)
    cells.forEach((cell, i) => {
      if (!cell) expect(opacity[i]).toBe(0)
      else if (distance[i] === 1) expect(opacity[i]).toBeLessThanOrEqual(0.3001)
      if (cell) expect(opacity[i]).toBeGreaterThan(0)
    })
    expect(Math.max(...opacity)).toBeGreaterThan(0.5)
  })

  it('handles a completely filled image', () => {
    const opacity = computeOpacity(new Uint8Array(16).fill(1), uneven, {
      seed: 1, edge: 0.3, core: 0.9, falloff: 3, variation: 0,
    })
    opacity.forEach((value) => expect(value).toBeCloseTo(0.9))
  })
})

describe('generation', () => {
  it('is deterministic and follows the coverage', () => {
    const grid = createGrid(1080, 1080, 20)
    const cells = generateCells(grid, options)
    expect(generateCells(grid, options)).toEqual(cells)
    const share = cells.reduce((sum, cell) => sum + cell, 0) / cells.length
    expect(share).toBeGreaterThanOrEqual(0.295)
    expect(share).toBeLessThan(0.36)
    expect(generateCells(grid, { ...options, coverage: 0 }).some(Boolean)).toBe(false)
  })

  it('layers edits and carries them to another grid', () => {
    expect([...applyEdits(new Uint8Array([0, 1, 1]), new Int8Array([1, -1, 0]))]).toEqual([1, 0, 1])
    expect([...resampleCells(new Int8Array([1, 0, 0, -1]), 2, 2, 4, 2)]).toEqual([1, 1, 0, 0, 0, 0, -1, -1])
  })
})

describe('brush', () => {
  const hard = (diameter: number) => ({ diameter, softness: 0 })
  const even = createGrid(400, 400, 20)
  const topLeft = { x: 0, y: 0 }
  const hits = (point: { x: number; y: number }, brush: PixelBrush) => {
    const result: number[] = []
    cellsUnderBrush(even, snapToGrid(even, point, brush.diameter, topLeft), brush, topLeft, (i) => result.push(i))
    return result
  }

  it('draws on the grid of a neighbouring group', () => {
    const layout = layoutGroups(fill([3, 0]), uneven)
    // Pixel sits at x 70..100, so its left neighbour covers 40..70 although 45 is in the left half.
    const point = { x: 45, y: 10 }
    const offset = offsetAt(uneven, layout, point)
    expect(offset).toEqual({ x: -20, y: 0 })
    const hit: number[] = []
    cellsUnderBrush(uneven, snapToGrid(uneven, point, 1, offset), hard(1), offset, (i) => hit.push(i))
    expect(hit).toEqual([2])
  })

  it('erases pixels where they are drawn', () => {
    const layout = layoutGroups(fill([3, 3]), uneven)
    const point = { x: 71, y: 71 }
    const center = snapToGrid(uneven, point, 1, offsetAt(uneven, layout, point))
    const hit: number[] = []
    filledUnderBrush(uneven, layout, center, hard(1), (i) => hit.push(i))
    expect(hit).toEqual([15])
  })

  it.each([[1, 1], [2, 4], [3, 9], [4, 12], [5, 21]])(
    'covers the same number of cells wherever a brush of %i points', (diameter, count) => {
      for (let i = 0; i < 40; i++) {
        expect(hits({ x: 200 + i * 0.97, y: 200 + i * 0.53 }, hard(diameter))).toHaveLength(count)
      }
    })

  it('frays the rim of soft brushes but always changes the center', () => {
    const point = { x: 205, y: 205 }
    const full = hits(point, hard(9))
    const soft = hits(point, { diameter: 9, softness: 0.6 })
    const softest = hits(point, { diameter: 9, softness: 1 })
    expect(soft.length).toBeLessThan(full.length)
    expect(softest.length).toBeLessThan(soft.length)
    expect(soft.every((i) => full.includes(i))).toBe(true)
    expect(softest).toContain(10 * even.cols + 10)
    expect(hits(point, { diameter: 9, softness: 0.6 })).toEqual(soft)
    expect(hits(point, { diameter: 2, softness: 1 })).toHaveLength(4)
  })

  it('outlines the reachable cells', () => {
    expect(brushOutline(1)).toBe('M0 0h1M0 1h1M0 0v1M1 0v1')
    // A 5 px brush is a square without its corners, which still has a perimeter of 20.
    expect(brushOutline(5).match(/M/g)).toHaveLength(20)
  })
})

describe('size suggestions', () => {
  it.each([[1080, 1080], [1080, 1350], [1920, 1080], [1200, 627], [1013, 997], [64, 64], [8192, 8192]])(
    'suggests usable sizes for %i x %i', (width, height) => {
      const suggestions = suggestPixelSizes(width, height)
      expect(suggestions.length).toBeGreaterThan(0)
      for (const { size, exact } of suggestions) {
        expect(exact).toBe(width % size === 0 && height % size === 0)
      }
    })

  it('prefers exact sizes', () => {
    expect(suggestPixelSizes(1080, 1080).every(({ exact }) => exact)).toBe(true)
  })
})

describe('project files', () => {
  const project: ProjectFile = {
    settings: { ...DEFAULT_SETTINGS, width: 1200, height: 627, pixelSize: 37, seed: 99, scatter: 0, transparent: true, imageFit: 'contain' },
    brush: { ...DEFAULT_BRUSH, tool: 'erase', color: '#60c6f2', pixelSize: 4 },
    view: 'both',
    edits: { cols: 3, rows: 2, cells: new Int8Array([0, 1, -1, 0, 0, 1]) },
    colorMap: 'data:image/png;base64,AAAA',
    image: { name: 'photo.jpg', data: 'data:image/jpeg;base64,BBBB' },
  }
  const change = (changes: object) => JSON.stringify({ ...JSON.parse(serializeProject(project)), ...changes })

  it('restores exactly what was saved', () => {
    expect(parseProject(serializeProject(project))).toEqual(project)
    const empty = { ...project, edits: null, colorMap: null, image: null }
    expect(parseProject(serializeProject(empty))).toEqual(empty)
  })

  it('repairs invalid settings', () => {
    const { settings, brush, view } = parseProject(
      change({ settings: { width: 1e9, height: 'x', pixelSize: 0, coverage: 7, neutral: 'red' }, brush: null, view: 'nope' }),
    )
    expect(settings).toMatchObject({ width: 8192, height: 1080, coverage: 1, neutral: DEFAULT_SETTINGS.neutral })
    expect(settings.pixelSize).toBeGreaterThanOrEqual(4)
    expect(brush).toEqual(DEFAULT_BRUSH)
    expect(view).toBe('pattern')
  })

  it.each([
    ['other text', 'hello', /not a project file/],
    ['other JSON', '{"name":"x"}', /not a project file/],
    ['newer versions', change({ version: 2 }), /newer version/],
    ['uneven edits', change({ edits: ['..', '.'] }), /damaged/],
    ['unknown edit symbols', change({ edits: ['.x'] }), /damaged/],
    ['images from the web', change({ image: { name: 'a', data: 'https://example.com/a.png' } }), /damaged/],
  ])('rejects %s', (_, text, message) => {
    expect(() => parseProject(text)).toThrow(message)
  })
})

describe('background image', () => {
  it('fills the output and crops evenly', () => {
    expect(fitImage(400, 200, 100, 100, 'cover')).toEqual({ x: -50, y: 0, width: 200, height: 100 })
  })

  it('shows the whole image centered', () => {
    expect(fitImage(400, 200, 100, 100, 'contain')).toEqual({ x: 0, y: 25, width: 100, height: 50 })
  })
})

it('blends the color map over the neutral color', () => {
  const map = { width: 2, height: 1, data: new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 0]) } as unknown as ImageData
  expect(sampleColor(map, 0.2, 0.5, [100, 100, 100])).toEqual([255, 0, 0])
  expect(sampleColor(map, 0.8, 0.5, [100, 100, 100])).toEqual([100, 100, 100])
})
