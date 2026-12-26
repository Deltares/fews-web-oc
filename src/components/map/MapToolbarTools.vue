<template>
  <Teleport :to="target">
    <div class="map-toolbar-tools" role="group" :aria-label="t('wms.mapTools')">
      <div ref="toolsHost" class="map-toolbar-tools__controls" />
      <div ref="creditsHost" class="map-toolbar-tools__credits" />
    </div>
  </Teleport>
</template>

<script setup lang="ts">
/**
 * Hosts the map credits and tools in the map toolbar. The tools stay MapLibre
 * controls: their elements move here while they fit, and back to the map
 * when they do not.
 */
import { useMutationObserver, useResizeObserver } from '@vueuse/core'
import { AttributionControl } from 'maplibre-gl'
import { onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMap } from '@/services/useMap'
import {
  getMapToolbarLayout,
  type MapToolbarLayout,
} from '@/lib/map/toolbarLayout'

const MEASURE = '.maplibregl-terradraw-measure-render-button'
const TOOLS = `.maplibregl-ctrl-geolocate, .map-download-button, ${MEASURE}`
const GAP = 4

const props = defineProps<{ target: HTMLElement }>()
const docked = defineModel<boolean>('docked', { default: false })

const { map } = useMap()
const { t } = useI18n()
const toolsHost = useTemplateRef<HTMLElement>('toolsHost')
const creditsHost = useTemplateRef<HTMLElement>('creditsHost')
const corner = shallowRef<HTMLElement | null>(null)

// Marks where each docked control was, to put it back in the same order
const placeholders = new Map<Element, Comment>()
let credits: AttributionControl | null = null
let creditsMode: MapToolbarLayout['credits'] | null = null
let frame = 0

function toolControls(parent: Element | null) {
  return Array.from(parent?.children ?? []).filter((el) =>
    el.querySelector(TOOLS),
  )
}

function dock() {
  for (const [element, placeholder] of placeholders) {
    if (element.isConnected) continue
    placeholder.remove()
    placeholders.delete(element)
  }
  for (const element of toolControls(corner.value)) {
    const placeholder = document.createComment('map-tool')
    element.before(placeholder)
    placeholders.set(element, placeholder)
    toolsHost.value?.append(element)
  }
}

function undock() {
  for (const [element, placeholder] of placeholders) {
    // A control that was removed from the map must not come back
    if (element.parentElement === toolsHost.value) {
      placeholder.replaceWith(element)
    } else {
      placeholder.remove()
    }
  }
  placeholders.clear()
}

function removeCredits() {
  credits?.onRemove()
  credits = null
  creditsMode = null
}

function setCredits(mode: MapToolbarLayout['credits']) {
  if (!map || mode === creditsMode) return
  removeCredits()
  credits = new AttributionControl({ compact: mode === 'button' })
  creditsMode = mode
  const element = credits.onAdd(map)
  creditsHost.value?.append(element)
  if (mode === 'button') {
    // MapLibre opens compact credits when it adds this class itself
    element.classList.add('maplibregl-compact')
    element.classList.remove('maplibregl-compact-show')
    element.removeAttribute('open')
  }
}

function textWidth(html: string, font: string) {
  const probe = document.createElement('span')
  probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${font}`
  probe.innerHTML = html
  document.body.append(probe)
  const width = probe.offsetWidth
  probe.remove()
  return width
}

function measure() {
  const header = props.target
  const layers = header.querySelector('.mapcomponent__controls-container')
  const chips = Array.from(layers?.children ?? []) as HTMLElement[]
  const controls = [
    ...toolControls(corner.value),
    ...toolControls(toolsHost.value),
  ]
  const buttons = controls.flatMap((el) =>
    Array.from(el.querySelectorAll('button')),
  )
  const buttonSize = Math.max(0, ...buttons.map((b) => b.offsetHeight)) || 32
  const { fontFamily } = getComputedStyle(header)
  const inner = creditsHost.value?.querySelector(
    '.maplibregl-ctrl-attrib-inner',
  )
  const measureButton = buttons.find((b) => b.matches(MEASURE))

  // The locations bar takes the room that is left, so it says what it needs
  const bar = layers?.querySelector<HTMLElement>('[data-wanted-width]')
  const others = chips.filter(
    (el) => el !== bar && !el.querySelector('[data-locations-bar]'),
  )

  const layout = getMapToolbarLayout({
    available: header.clientWidth,
    layerControls: others.reduce(
      (sum, el) => sum + el.offsetWidth + GAP,
      16 + Number(bar?.dataset.wantedWidth ?? 0),
    ),
    tools: buttons.length * buttonSize + controls.length * GAP,
    label: measureButton
      ? textWidth(t('wms.measure'), `500 14px ${fontFamily}`) + 18
      : 0,
    creditsText: textWidth(inner?.innerHTML ?? '', `12px ${fontFamily}`) + 16,
    creditsButton: buttonSize + 8,
  })

  setCredits(layout.credits)
  if (layout.label) {
    measureButton?.setAttribute('data-label', t('wms.measure'))
  } else {
    measureButton?.removeAttribute('data-label')
  }
  if (layout.tools) {
    dock()
  } else {
    undock()
  }
  docked.value = layout.tools
}

function scheduleMeasure() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(measure)
}

const changes = {
  childList: true,
  subtree: true,
  characterData: true,
  attributeFilter: ['data-wanted-width'],
}
useResizeObserver(() => props.target, scheduleMeasure)
useMutationObserver(() => props.target, scheduleMeasure, changes)
useMutationObserver(corner, scheduleMeasure, changes)

onMounted(() => {
  corner.value =
    map?.getContainer().querySelector('.maplibregl-ctrl-top-right') ?? null
  setCredits('button')
  scheduleMeasure()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  undock()
  removeCredits()
  docked.value = false
})
</script>
