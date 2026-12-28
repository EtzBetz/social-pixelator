import type { ImageFit } from './fit'

/** Everything the settings panel controls. */
export interface Settings {
  width: number
  height: number
  pixelSize: number
  seed: number
  coverage: number
  groupSize: number
  cornerPull: number
  scatter: number
  edge: number
  core: number
  falloff: number
  variation: number
  neutral: string
  background: string
  transparent: boolean
  imageFit: ImageFit
}

export type Tool = 'color' | 'uncolor' | 'add' | 'erase'
export type View = 'pattern' | 'both' | 'map'

export interface Brush {
  tool: Tool
  color: string
  /** Color brush diameter as a share of the longer image side. */
  colorSize: number
  softness: number
  /** Pixel brush diameter in pixels of the pattern. */
  pixelSize: number
  pixelSoftness: number
}

export const DEFAULT_SETTINGS: Settings = {
  width: 1080,
  height: 1080,
  pixelSize: 40,
  seed: 1,
  coverage: 0.32,
  groupSize: 7,
  cornerPull: 0.6,
  scatter: 0.25,
  edge: 0.3,
  core: 1,
  falloff: 3,
  variation: 0.55,
  neutral: '#868d95',
  background: '#ffffff',
  transparent: false,
  imageFit: 'cover',
}

export const DEFAULT_BRUSH: Brush = {
  tool: 'color',
  color: '#ff5a36',
  colorSize: 0.3,
  softness: 0.5,
  pixelSize: 3,
  pixelSoftness: 0.5,
}

export interface Range {
  min: number
  max: number
  step: number
}

const share: Range = { min: 0, max: 1, step: 0.01 }

/** Slider limits, which also apply to values read from project files. */
export const SETTING_RANGES = {
  coverage: share,
  groupSize: { min: 2, max: 24, step: 1 },
  cornerPull: share,
  scatter: share,
  edge: { min: 0.05, max: 1, step: 0.01 },
  core: { min: 0.05, max: 1, step: 0.01 },
  falloff: { min: 1, max: 12, step: 1 },
  variation: share,
} satisfies Partial<Record<keyof Settings, Range>>

export const BRUSH_RANGES = {
  colorSize: { min: 0.02, max: 1, step: 0.01 },
  softness: share,
  pixelSize: { min: 1, max: 15, step: 1 },
  pixelSoftness: share,
} satisfies Partial<Record<keyof Brush, Range>>

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
