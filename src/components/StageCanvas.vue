<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { pixelatorKey } from '../composables/usePixelator'
import { brushOutline, type Point } from '../engine/brush'

const pixelator = inject(pixelatorKey)!
const {
  settings, brush, view, stageSize, previewScale: scale, isColorTool, brushDiameter, isPainting, colorMap,
  hoverPoint, isPreviewingColors,
} = pixelator

const area = useTemplateRef('area')
const frame = useTemplateRef('frame')
const output = useTemplateRef('output')
const mapHost = useTemplateRef('mapHost')

const frameStyle = computed(() => ({
  width: `${settings.width * scale.value}px`,
  height: `${settings.height * scale.value}px`,
}))

/** While painting colors the map shines through, so strokes on empty areas are visible too. */
const mapOpacity = computed(() => {
  if (view.value === 'map') return 1
  return view.value === 'both' || (isPainting.value && isColorTool.value) ? 0.35 : 0
})

const cursor = ref<Point | null>(null)
const cursorStyle = computed(() => {
  if (!cursor.value) return { display: 'none' }
  const center = isColorTool.value ? cursor.value : pixelator.snapBrush(cursor.value).center
  const diameter = brushDiameter.value * scale.value
  return {
    width: `${diameter}px`,
    height: `${diameter}px`,
    transform: `translate(${center.x * scale.value}px, ${center.y * scale.value}px) translate(-50%, -50%)`,
  }
})
/** Hints at color and softness where there are no pixels to preview them on. */
const tintStyle = computed(() => {
  if (brush.tool !== 'color' || view.value !== 'pattern' || !isPreviewingColors.value) return { display: 'none' }
  const core = `${(1 - brush.softness) * 100}%`
  return { background: `radial-gradient(closest-side, ${brush.color} ${core}, transparent)` }
})
const outline = computed(() => brushOutline(brush.pixelSize))

function toImage(event: PointerEvent): Point {
  const box = frame.value!.getBoundingClientRect()
  return {
    x: ((event.clientX - box.left) / box.width) * settings.width,
    y: ((event.clientY - box.top) / box.height) * settings.height,
  }
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary) return
  area.value!.setPointerCapture(event.pointerId)
  cursor.value = toImage(event)
  pixelator.startStroke(cursor.value)
}

/** After a stroke the actual result stays visible until the pointer has moved this far, in screen px. */
const REST_DISTANCE = 6
let strokeEnd: Point | null = null

function onPointerUp(event: PointerEvent) {
  if (isPainting.value) strokeEnd = { x: event.clientX, y: event.clientY }
  pixelator.endStroke()
}

function onPointerMove(event: PointerEvent) {
  if (!event.isPrimary) return
  cursor.value = toImage(event)
  if (isPainting.value) {
    pixelator.continueStroke(cursor.value)
    return
  }
  if (strokeEnd && Math.hypot(event.clientX - strokeEnd.x, event.clientY - strokeEnd.y) < REST_DISTANCE) return
  strokeEnd = null
  hoverPoint.value = cursor.value
}

function onPointerLeave() {
  if (isPainting.value) return
  cursor.value = null
  hoverPoint.value = null
  strokeEnd = null
}

let frameRequest = 0
function draw() {
  frameRequest = 0
  const canvas = output.value
  if (!canvas) return
  if (canvas.width !== settings.width) canvas.width = settings.width
  if (canvas.height !== settings.height) canvas.height = settings.height
  pixelator.renderStage(canvas.getContext('2d')!)
}
function requestDraw() {
  frameRequest ||= requestAnimationFrame(draw)
}
watch(pixelator.stageKey, requestDraw)

const observer = new ResizeObserver(([entry]) => {
  stageSize.value = { width: entry.contentRect.width, height: entry.contentRect.height }
})

onMounted(() => {
  mapHost.value!.append(colorMap.canvas, colorMap.previewCanvas)
  observer.observe(area.value!)
  draw()
})
onBeforeUnmount(() => {
  observer.disconnect()
  cancelAnimationFrame(frameRequest)
})
</script>

<template>
  <div
    ref="area" class="stage"
    @pointerdown="onPointerDown" @pointermove="onPointerMove" @pointerleave="onPointerLeave"
    @pointerup="onPointerUp" @pointercancel="pixelator.endStroke()"
    @lostpointercapture="pixelator.endStroke()"
  >
    <div ref="frame" class="stage__frame" :class="{ 'stage__frame--transparent': settings.transparent }" :style="frameStyle">
      <canvas ref="output" class="stage__output" role="img" aria-label="Pixel pattern preview" />
      <div
        ref="mapHost" class="stage__map" :class="{ 'stage__map--preview': isPreviewingColors }"
        :style="{ opacity: mapOpacity, background: view === 'map' ? settings.neutral : 'none' }"
      />
      <div v-if="isColorTool" class="stage__cursor stage__cursor--round" :style="cursorStyle">
        <div class="stage__tint" :style="tintStyle" />
      </div>
      <svg v-else class="stage__cursor" :style="cursorStyle" :viewBox="`0 0 ${brush.pixelSize} ${brush.pixelSize}`">
        <path class="stage__outline stage__outline--outer" :d="outline" />
        <path class="stage__outline" :d="outline" />
      </svg>
    </div>
  </div>
</template>

<style scoped lang="scss">
.stage {
  display: grid;
  place-items: center;
  min-width: 0;
  min-height: 0;
  padding: 28px;
  overflow: hidden;
  cursor: crosshair;
  touch-action: none;
  user-select: none;

  &__frame {
    position: relative;
    box-shadow: 0 0 0 1px var(--line);

    &--transparent {
      background: var(--checker) 0 0 / 20px 20px;
    }
  }

  &__output,
  &__map,
  &__map :deep(canvas) {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
  }

  &__map {
    pointer-events: none;

    // Holds the actual color map, followed by its preview.
    &:not(.stage__map--preview) :deep(canvas:last-child),
    &.stage__map--preview :deep(canvas:first-child) {
      visibility: hidden;
    }
  }

  // White with a dark rim, so cursors stay visible on any image.
  &__cursor {
    position: absolute;
    top: 0;
    left: 0;
    overflow: visible;
    pointer-events: none;

    &--round {
      border: 1.5px solid #fff;
      border-radius: 50%;
      outline: 1.5px solid #16191c;
    }
  }

  &__tint {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    // Faint, so that the previewed pixels below keep their real look.
    opacity: 0.12;
  }

  &__outline {
    fill: none;
    stroke: #fff;
    stroke-width: 1.5px;
    stroke-linecap: square;
    vector-effect: non-scaling-stroke;

    &--outer {
      stroke: #16191c;
      stroke-width: 4px;
    }
  }
}
</style>
