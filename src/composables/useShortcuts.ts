import { onBeforeUnmount, onMounted } from 'vue'
import { BRUSH_RANGES, clamp, type Tool } from '../engine/settings'
import type { Pixelator } from './usePixelator'

const TOOL_KEYS: Record<string, Tool> = { b: 'color', e: 'uncolor', a: 'add', x: 'erase' }

export function useShortcuts(pixelator: Pixelator) {
  function onKeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement
    if (target.matches('input[type="number"], select')) return
    const key = event.key.toLowerCase()

    if ((event.metaKey || event.ctrlKey) && key === 'z') {
      event.preventDefault()
      if (pixelator.isPainting.value) return
      if (event.shiftKey) pixelator.redo()
      else pixelator.undo()
      return
    }
    if (event.metaKey || event.ctrlKey || event.altKey || pixelator.isPainting.value) return
    if (key in TOOL_KEYS) pixelator.brush.tool = TOOL_KEYS[key]
    if (key === '[' || key === ']') {
      const { brush } = pixelator
      const direction = key === ']' ? 1 : -1
      if (pixelator.isColorTool.value) {
        const { min, max } = BRUSH_RANGES.colorSize
        brush.colorSize = clamp(brush.colorSize + direction * 0.03, min, max)
      } else {
        const { min, max } = BRUSH_RANGES.pixelSize
        brush.pixelSize = clamp(brush.pixelSize + direction, min, max)
      }
    }
  }
  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
