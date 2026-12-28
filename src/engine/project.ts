import { MAX_RESOLUTION, MIN_RESOLUTION, pixelSizeRange } from './grid'
import {
  BRUSH_RANGES, clamp, DEFAULT_BRUSH, DEFAULT_SETTINGS, SETTING_RANGES,
  type Brush, type Range, type Settings, type View,
} from './settings'

/** Manual changes per cell (1 = added, -1 = erased) on the grid they were drawn on. */
export interface Edits {
  cols: number
  rows: number
  cells: Int8Array
}

/** A project as it is written to a file. */
export interface ProjectFile {
  settings: Settings
  brush: Brush
  view: View
  edits: Edits | null
  /** The painted colors as a PNG data URL. */
  colorMap: string | null
  /** The original background image as a data URL. */
  image: { name: string; data: string } | null
}

/** An error whose message can be shown to the user. */
export class ProjectError extends Error {}

const APP = 'social-pixelator'
const VERSION = 1
/** Far above any grid the app creates; keeps broken files from exhausting the memory. */
const MAX_EDIT_CELLS = 1_000_000
const EDIT_SYMBOLS = { '-1': '-', '0': '.', '1': '+' } as Record<string, string>
const EDIT_VALUES: Record<string, number> = { '-': -1, '.': 0, '+': 1 }

export function serializeProject(project: ProjectFile): string {
  const { edits, ...rest } = project
  return JSON.stringify({ app: APP, version: VERSION, ...rest, edits: edits && editsToRows(edits) }, null, 2)
}

export function parseProject(text: string): ProjectFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new ProjectError('This is not a project file.')
  }
  if (!isRecord(data) || data.app !== APP) throw new ProjectError('This is not a project file.')
  if (typeof data.version !== 'number' || data.version > VERSION) {
    throw new ProjectError('This project was saved with a newer version of the app.')
  }
  return {
    settings: readSettings(isRecord(data.settings) ? data.settings : {}),
    brush: readBrush(isRecord(data.brush) ? data.brush : {}),
    view: readOption(data.view, ['pattern', 'both', 'map'], 'pattern'),
    edits: data.edits == null ? null : rowsToEdits(data.edits),
    colorMap: data.colorMap == null ? null : readDataUrl(data.colorMap),
    image: data.image == null ? null : readImage(data.image),
  }
}

const damaged = () => new ProjectError('This project file is damaged.')
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function editsToRows({ cols, rows, cells }: Edits): string[] {
  return Array.from({ length: rows }, (_, r) =>
    Array.from(cells.subarray(r * cols, (r + 1) * cols), (cell) => EDIT_SYMBOLS[cell]).join(''),
  )
}

function rowsToEdits(value: unknown): Edits {
  if (!Array.isArray(value) || typeof value[0] !== 'string') throw damaged()
  const rows = value.length
  const cols = value[0].length
  if (!cols || rows * cols > MAX_EDIT_CELLS) throw damaged()
  const cells = new Int8Array(rows * cols)
  value.forEach((row: unknown, r) => {
    if (typeof row !== 'string' || row.length !== cols) throw damaged()
    for (let c = 0; c < cols; c++) {
      const edit = EDIT_VALUES[row[c]]
      if (edit === undefined) throw damaged()
      cells[r * cols + c] = edit
    }
  })
  return { cols, rows, cells }
}

function readImage(value: unknown): { name: string; data: string } {
  if (!isRecord(value)) throw damaged()
  return { name: typeof value.name === 'string' ? value.name : 'image', data: readDataUrl(value.data) }
}

/** Only embedded data is accepted, so that opening a file never contacts a server. */
function readDataUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('data:')) throw damaged()
  return value
}

// Single settings that are missing or invalid fall back to their defaults.

function readNumber(value: unknown, { min, max, step }: Range, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return clamp(step === 1 ? Math.round(value) : value, min, max)
}
const readColor = (value: unknown, fallback: string) =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback
const readOption = <T extends string>(value: unknown, options: T[], fallback: T): T =>
  options.find((option) => option === value) ?? fallback

function readSettings(data: Record<string, unknown>): Settings {
  const defaults = DEFAULT_SETTINGS
  const resolution = { min: MIN_RESOLUTION, max: MAX_RESOLUTION, step: 1 }
  const width = readNumber(data.width, resolution, defaults.width)
  const height = readNumber(data.height, resolution, defaults.height)
  const pixelSizes = { ...pixelSizeRange(width, height), step: 1 }
  const ranged = (key: keyof typeof SETTING_RANGES) => readNumber(data[key], SETTING_RANGES[key], defaults[key])
  return {
    width,
    height,
    pixelSize: readNumber(data.pixelSize, pixelSizes, clamp(defaults.pixelSize, pixelSizes.min, pixelSizes.max)),
    seed: readNumber(data.seed, { min: 0, max: Number.MAX_SAFE_INTEGER, step: 1 }, defaults.seed),
    coverage: ranged('coverage'),
    groupSize: ranged('groupSize'),
    cornerPull: ranged('cornerPull'),
    scatter: ranged('scatter'),
    edge: ranged('edge'),
    core: ranged('core'),
    falloff: ranged('falloff'),
    variation: ranged('variation'),
    neutral: readColor(data.neutral, defaults.neutral),
    background: readColor(data.background, defaults.background),
    transparent: data.transparent === true,
    imageFit: readOption(data.imageFit, ['cover', 'contain'], defaults.imageFit),
  }
}

function readBrush(data: Record<string, unknown>): Brush {
  const ranged = (key: keyof typeof BRUSH_RANGES) => readNumber(data[key], BRUSH_RANGES[key], DEFAULT_BRUSH[key])
  return {
    tool: readOption(data.tool, ['color', 'uncolor', 'add', 'erase'], DEFAULT_BRUSH.tool),
    color: readColor(data.color, DEFAULT_BRUSH.color),
    colorSize: ranged('colorSize'),
    softness: ranged('softness'),
    pixelSize: ranged('pixelSize'),
    pixelSoftness: ranged('pixelSoftness'),
  }
}
