import { computed, reactive, ref, shallowRef, triggerRef, type InjectionKey } from 'vue'
import {
  cellsUnderBrush, filledUnderBrush, interpolate, offsetAt, snapToGrid, type PixelBrush, type Point,
} from '../engine/brush'
import { applyEdits, generateCells } from '../engine/generate'
import { createGrid, MAX_RESOLUTION, MIN_RESOLUTION, pixelSizeRange, resampleCells } from '../engine/grid'
import { layoutGroups, type Offset } from '../engine/groups'
import { computeOpacity } from '../engine/opacity'
import type { Edits } from '../engine/project'
import { renderPattern, type Pattern } from '../engine/render'
import { clamp, DEFAULT_BRUSH, DEFAULT_SETTINGS, type Brush, type Settings, type View } from '../engine/settings'
import { suggestPixelSizes } from '../engine/suggest'
import { downloadBlob } from './files'
import { readProjectFile, writeProjectFile, type Project } from './projectFile'
import { useBackgroundImage } from './useBackgroundImage'
import { useColorMap, type ColorStamp } from './useColorMap'

type HistoryEntry =
  | { kind: 'map'; canvas: HTMLCanvasElement }
  | { kind: 'edits'; edits: Edits }
  | { kind: 'seed'; seed: number }
  | { kind: 'project'; project: Project }

const HISTORY_LIMIT = 30
const randomSeed = () => Math.floor(Math.random() * 1_000_000)

export function usePixelator() {
  const settings = reactive<Settings>({ ...DEFAULT_SETTINGS, seed: randomSeed() })
  const brush = reactive<Brush>({ ...DEFAULT_BRUSH })
  const view = ref<View>('pattern')
  const backgroundImage = useBackgroundImage(settings)

  /** Space for the preview on screen, measured by the stage. */
  const stageSize = ref({ width: 0, height: 0 })
  /** Screen px per image px in the preview. */
  const previewScale = computed(() =>
    Math.min(stageSize.value.width / settings.width, stageSize.value.height / settings.height),
  )

  // --- Pattern -------------------------------------------------------------

  const grid = computed(() => createGrid(settings.width, settings.height, settings.pixelSize))
  const sizeRange = computed(() => pixelSizeRange(settings.width, settings.height))
  const suggestions = computed(() => suggestPixelSizes(settings.width, settings.height))

  /** Kept on the grid they were drawn on until the next edit, so trying other sizes loses nothing. */
  const edits = shallowRef<Edits>(emptyEdits())
  const hasEdits = computed(() => edits.value.cells.some((edit) => edit !== 0))

  function emptyEdits(): Edits {
    const { cols, rows } = grid.value
    return { cols, rows, cells: new Int8Array(cols * rows) }
  }

  function fitEdits(source: Edits): Edits {
    const { cols, rows } = grid.value
    if (source.cols === cols && source.rows === rows) return source
    return { cols, rows, cells: resampleCells(source.cells, source.cols, source.rows, cols, rows) }
  }

  const generated = computed(() => generateCells(grid.value, settings))
  const cells = computed(() => applyEdits(generated.value, fitEdits(edits.value).cells))
  const layout = computed(() => layoutGroups(cells.value, grid.value))
  const opacity = computed(() => computeOpacity(cells.value, grid.value, settings))
  const pattern = computed<Pattern>(() => ({
    grid: grid.value,
    layout: layout.value,
    opacity: opacity.value,
  }))

  function setPixelSize(size: number) {
    settings.pixelSize = clamp(Math.round(size), sizeRange.value.min, sizeRange.value.max)
  }

  function setResolution(width: number, height: number) {
    const fit = (value: number) => clamp(Math.round(value), MIN_RESOLUTION, MAX_RESOLUTION)
    const density = Math.max(settings.width, settings.height) / settings.pixelSize
    settings.width = fit(width)
    settings.height = fit(height)
    // Keep the pattern's density by moving to the closest suggested size.
    const ideal = Math.max(settings.width, settings.height) / density
    const closest = suggestions.value.reduce(
      (best, { size }) => (Math.abs(size - ideal) < Math.abs(best - ideal) ? size : best),
      Infinity,
    )
    setPixelSize(Number.isFinite(closest) ? closest : ideal)
    colorMap.resize(settings.width, settings.height)
  }

  // --- History -------------------------------------------------------------

  const colorMap = useColorMap(settings.width, settings.height)
  const undoStack = shallowRef<HistoryEntry[]>([])
  const redoStack = shallowRef<HistoryEntry[]>([])

  function capture(kind: HistoryEntry['kind']): HistoryEntry {
    if (kind === 'map') return { kind, canvas: colorMap.snapshot() }
    if (kind === 'seed') return { kind, seed: settings.seed }
    if (kind === 'project') return { kind, project: captureProject() }
    return { kind, edits: copyEdits() }
  }

  const copyEdits = (): Edits => ({ ...edits.value, cells: edits.value.cells.slice() })

  function remember(kind: HistoryEntry['kind']) {
    undoStack.value = [...undoStack.value.slice(1 - HISTORY_LIMIT), capture(kind)]
    redoStack.value = []
  }

  function travel(from: typeof undoStack, to: typeof undoStack) {
    const entry = from.value.at(-1)
    if (!entry) return
    to.value = [...to.value, capture(entry.kind)]
    from.value = from.value.slice(0, -1)
    if (entry.kind === 'map') colorMap.restore(entry.canvas)
    else if (entry.kind === 'seed') settings.seed = entry.seed
    else if (entry.kind === 'project') applyProject(entry.project)
    else edits.value = entry.edits
  }

  // --- Project -------------------------------------------------------------

  /** Name of the file that was opened last, used again when saving. */
  let projectName: string | null = null
  let latestOpen = 0

  function captureProject(): Project {
    return {
      settings: { ...settings },
      brush: { ...brush },
      view: view.value,
      edits: hasEdits.value ? copyEdits() : null,
      colorMap: colorMap.isEmpty() ? null : colorMap.snapshot(),
      image: backgroundImage.current,
    }
  }

  function applyProject(project: Project) {
    Object.assign(settings, project.settings)
    Object.assign(brush, project.brush)
    view.value = project.view
    edits.value = project.edits ?? emptyEdits()
    colorMap.resize(settings.width, settings.height)
    if (project.colorMap) colorMap.restore(project.colorMap)
    else colorMap.clear()
    backgroundImage.set(project.image)
  }

  async function saveProject() {
    const name = projectName ?? `pattern-${settings.width}x${settings.height}.pixelator.json`
    downloadBlob(await writeProjectFile(captureProject()), name)
  }

  /** Replaces everything with the project in the file. Rejects without changes if it cannot be read. */
  async function openProject(file: File) {
    const id = ++latestOpen
    const project = await readProjectFile(file)
    if (id !== latestOpen) return
    endStroke()
    remember('project')
    applyProject(project)
    projectName = file.name
  }

  // --- Painting ------------------------------------------------------------

  const isColorTool = computed(() => brush.tool === 'color' || brush.tool === 'uncolor')
  /** Brush diameter in image px, for either kind of tool. */
  const brushDiameter = computed(() =>
    isColorTool.value
      ? brush.colorSize * Math.max(settings.width, settings.height)
      : brush.pixelSize * settings.pixelSize,
  )
  const isPainting = ref(false)
  let lastPoint: Point = { x: 0, y: 0 }

  function startStroke(point: Point) {
    remember(isColorTool.value ? 'map' : 'edits')
    if (!isColorTool.value) edits.value = fitEdits(edits.value)
    hoverPoint.value = null
    isPainting.value = true
    lastPoint = point
    paint([point])
  }

  function continueStroke(point: Point) {
    if (!isPainting.value) return
    const spacing = isColorTool.value ? brushDiameter.value * 0.08 : settings.pixelSize / 2
    paint(interpolate(lastPoint, point, Math.max(1, spacing)))
    lastPoint = point
  }

  function endStroke() {
    isPainting.value = false
  }

  function paint(points: Point[]) {
    if (isColorTool.value) {
      colorMap.stamp(points, colorStamp())
      return
    }
    const { offset } = snapBrush(points[points.length - 1])
    const centers = points.map((point) => snapToGrid(grid.value, point, brush.pixelSize, offset))
    markCells(edits.value.cells, centers, offset)
    triggerRef(edits)
  }

  const colorStamp = (): ColorStamp => ({
    diameter: brushDiameter.value,
    softness: brush.softness,
    color: brush.tool === 'color' ? brush.color : null,
  })

  /** Where the pixel brush ends up on the grid when pointing at a position. */
  function snapBrush(point: Point): { center: Point; offset: Offset } {
    const offset = offsetAt(grid.value, layout.value, point)
    return { center: snapToGrid(grid.value, point, brush.pixelSize, offset), offset }
  }

  /** Writes what the current pixel tool does at the given positions into per-cell edits. */
  function markCells(target: Int8Array, centers: Point[], offset: Offset) {
    const shape: PixelBrush = { diameter: brush.pixelSize, softness: brush.pixelSoftness }
    for (const center of centers) {
      if (brush.tool === 'add') cellsUnderBrush(grid.value, center, shape, offset, (i) => (target[i] = 1))
      else filledUnderBrush(grid.value, layout.value, center, shape, (i) => (target[i] = -1))
    }
  }

  // --- Preview -------------------------------------------------------------

  /** Position the pointer rests on without painting. The stage shows what a click there would do. */
  const hoverPoint = shallowRef<Point | null>(null)

  /** Stays the same object while the pointer moves within a cell, which saves needless redraws. */
  const hoverTarget = computed<ReturnType<typeof snapBrush> | null>((previous) => {
    if (!hoverPoint.value || isColorTool.value) return null
    const next = snapBrush(hoverPoint.value)
    const isSame = previous && previous.center.x === next.center.x && previous.center.y === next.center.y &&
      previous.offset.x === next.offset.x && previous.offset.y === next.offset.y
    return isSame ? previous : next
  })

  const stagePattern = computed<Pattern>(() => {
    if (!hoverTarget.value) return pattern.value
    const { center, offset } = hoverTarget.value
    const target = fitEdits(edits.value).cells.slice()
    markCells(target, [center], offset)
    const cells = applyEdits(generated.value, target)
    return {
      grid: grid.value,
      layout: layoutGroups(cells, grid.value),
      opacity: computeOpacity(cells, grid.value, settings),
    }
  })

  const isPreviewingColors = computed(() => hoverPoint.value !== null && isColorTool.value)

  // --- Actions -------------------------------------------------------------

  function shuffle() {
    remember('seed')
    settings.seed = randomSeed()
  }

  function clearEdits() {
    remember('edits')
    edits.value = emptyEdits()
  }

  function clearColors() {
    remember('map')
    colorMap.clear()
  }

  /** Copies the background image as it is positioned now, so each pixel gets the color of what it covers. */
  function fillColorsFromImage() {
    if (!backgroundImage.layer) return
    remember('map')
    colorMap.fill(backgroundImage.layer)
  }

  function draw(ctx: CanvasRenderingContext2D, source: Pattern, colors: ImageData) {
    const background = settings.transparent ? null : settings.background
    renderPattern(ctx, source, colors, settings.neutral, background, backgroundImage.layer)
  }

  /** Draws the image for the screen, including the effect of the brush under the pointer. */
  function renderStage(ctx: CanvasRenderingContext2D) {
    const colors = hoverPoint.value && isColorTool.value
      ? colorMap.preview(hoverPoint.value, colorStamp())
      : colorMap.read()
    draw(ctx, stagePattern.value, colors)
  }

  /** Everything that affects the stage; watch this to know when to redraw. */
  const stageKey = () => [
    stagePattern.value, colorMap.version.value, isPreviewingColors.value && [hoverPoint.value, colorStamp()],
    settings.neutral, settings.background, settings.transparent, backgroundImage.layer,
  ]

  async function exportPng() {
    const canvas = document.createElement('canvas')
    canvas.width = settings.width
    canvas.height = settings.height
    draw(canvas.getContext('2d')!, pattern.value, colorMap.read())
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('The browser could not encode the image.')
    downloadBlob(blob, `pattern-${settings.width}x${settings.height}.png`)
  }

  return {
    settings, brush, view, stageSize, previewScale, grid, sizeRange, suggestions, hasEdits, colorMap, backgroundImage,
    isColorTool, brushDiameter, isPainting, hoverPoint, isPreviewingColors, snapBrush,
    canUndo: computed(() => undoStack.value.length > 0),
    canRedo: computed(() => redoStack.value.length > 0),
    undo: () => travel(undoStack, redoStack),
    redo: () => travel(redoStack, undoStack),
    setPixelSize, setResolution, startStroke, continueStroke, endStroke,
    shuffle, clearEdits, clearColors, fillColorsFromImage, renderStage, stageKey, exportPng, saveProject, openProject,
  }
}

export type Pixelator = ReturnType<typeof usePixelator>
export const pixelatorKey: InjectionKey<Pixelator> = Symbol('pixelator')
