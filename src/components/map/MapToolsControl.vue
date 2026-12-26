<template></template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useBaseMap } from '@/services/useBaseMap'
import { useMap } from '@/services/useMap'
import { useMapIsDark } from '@/services/useMapIsDark'
import { useUserSettingsStore } from '@/stores/userSettings'
import { useAlertsStore } from '@/stores/alerts'
import { MaplibreMeasureControl } from '@watergis/maplibre-gl-terradraw'
import {
  getLineLayerLabelSpec,
  getModeOptions,
  getPolygonLayerSpec,
} from '@/lib/map/terraDraw'
import { useStorage } from '@vueuse/core'
import { GeoJSONStoreFeatures } from 'terra-draw'
import { useI18n } from 'vue-i18n'
import type { PointLike } from 'maplibre-gl'

const props = defineProps<{
  /** In the map toolbar, where the tools start collapsed */
  docked?: boolean
}>()

const DRAW_MODES = ['linestring', 'rectangle', 'polygon', 'circle', 'freehand']

const { map } = useMap()
const settings = useUserSettingsStore()
const alertsStore = useAlertsStore()
const { t } = useI18n()
const isDark = useMapIsDark()
const { mapStyle } = useBaseMap()
const isEnabled = computed(
  () => settings.get('ui.map.measuringTools')?.value === true,
)
const features = useStorage<GeoJSONStoreFeatures[]>(
  'weboc-map-features-v1.0.0',
  [],
  sessionStorage,
  { mergeDefaults: true, writeDefaults: false },
)

let measureControl: MaplibreMeasureControl | null = null
// The tools moved in or out of the toolbar before TerraDraw was started
let isExpandedUpdatePending = false

/**
 * Adds the measure control and restores the stored features.
 *
 * @param mode The mode to activate. Defaults to the select mode when features
 * are restored.
 * @param open Whether the tools are expanded.
 */
const addControl = (mode?: string, open = !props.docked) => {
  if (!map || measureControl) return

  const control = new MaplibreMeasureControl({
    modes: [
      // The button that expands the tools, shown in the map toolbar only
      'render',
      'select',
      'linestring',
      'rectangle',
      'polygon',
      'circle',
      'freehand',
      'delete',
      'download',
    ],
    open,
    modeOptions: getModeOptions(isDark.value),
    lineLayerLabelSpec: getLineLayerLabelSpec(isDark.value),
    polygonLayerSpec: getPolygonLayerSpec(isDark.value),
  })
  measureControl = control
  isExpandedUpdatePending = false
  map.addControl(control, 'top-right')

  const terraDrawInstance = control.getTerraDrawInstance()
  if (!terraDrawInstance) {
    console.warn('TerraDraw instance is not available')
    return
  }

  terraDrawInstance.on('finish', () => {
    features.value = terraDrawInstance.getSnapshot()
  })
  control.on('mode-changed', updateDrawing)
  control.on('feature-deleted', () => {
    features.value = terraDrawInstance.getSnapshot()
  })

  map.once('idle', () => {
    // The control may have been removed or replaced before the map was idle
    if (measureControl !== control) return
    // The control only starts TerraDraw on the map 'load' event when the style
    // is not loaded yet, which does not fire again after a base map change.
    terraDrawInstance.start()
    if (isExpandedUpdatePending) updateExpanded(mode)
    try {
      if (features.value.length > 0) {
        terraDrawInstance.addFeatures(features.value)
      }
      control.recalc()
    } catch (error) {
      // Remove the stored features, so the restore does not fail repeatedly
      console.warn('Failed to restore measured features', error)
      features.value = []
      terraDrawInstance.clear()
      alertsStore.addAlert({
        type: 'warning',
        message: t('wms.measureRestoreFailed'),
      })
    }
    const activeMode = control.isExpanded
      ? (mode ?? (features.value.length > 0 ? 'select' : undefined))
      : undefined
    if (activeMode) {
      // The proxied setMode also updates the active button of the control
      terraDrawInstance.setMode(activeMode)
    }
  })
  map.triggerRepaint()
}

/** A tool to measure or draw is on, so the whole map is for that */
const isDrawing = ref(false)
function updateDrawing() {
  isDrawing.value = DRAW_MODES.includes(getActiveMode() ?? '')
}

function getActiveMode() {
  return measureControl?.getTerraDrawInstance()?.getMode()
}

/** Whether a click or Enter at this place of the map is for the tools */
function isUsedAt(point: PointLike): boolean {
  const mode = getActiveMode()
  if (!map || !mode) return false
  if (DRAW_MODES.includes(mode)) return true
  if (mode !== 'select') return false
  // To take a feature, or to let go of it
  const drawn = measureControl?.getTerraDrawInstance()?.getSnapshot() ?? []
  if (drawn.some(({ properties }) => properties.selected)) return true
  const layers = map.getLayersOrder().filter((id) => id.startsWith('td-'))
  return map.queryRenderedFeatures(point, { layers }).length > 0
}
defineExpose({ isUsedAt, isDrawing })

/** Expands the tools on the map and collapses them in the toolbar. */
function updateExpanded(mode = getActiveMode()) {
  if (!measureControl) return
  // Collapsing starts TerraDraw, which throws while the style is loading.
  // Wait until addControl has started it on the idle map.
  isExpandedUpdatePending = !measureControl.getTerraDrawInstance()?.enabled
  if (isExpandedUpdatePending) return
  // Moving into the toolbar must not end a measurement that is being drawn
  measureControl.isExpanded = !props.docked || DRAW_MODES.includes(mode ?? '')
}

const removeControl = () => {
  if (!map || !measureControl) return
  map.removeControl(measureControl)
  measureControl = null
  updateDrawing()
}

onMounted(() => {
  watch(
    isEnabled,
    (enabled) => {
      if (!map) {
        console.warn('Map is not available')
        return
      }
      if (enabled) {
        addControl()
      } else {
        removeControl()
      }
    },
    { immediate: true },
  )
})

let isRebuildPending = false
// Active mode of a control that was removed before a base map change
let modeBeforeRebuild: string | undefined
let expandedBeforeRebuild: boolean | undefined

watch(
  () => props.docked,
  () => updateExpanded(),
  // After the element has moved
  { flush: 'post' },
)

// Rebuilds the control once the map is idle, i.e. when a new style has loaded.
// The drawn features are restored from session storage.
function rebuildControlWhenIdle() {
  if (!map || isRebuildPending) return
  isRebuildPending = true
  map.once('idle', () => {
    isRebuildPending = false
    const mode = modeBeforeRebuild ?? getActiveMode()
    modeBeforeRebuild = undefined
    if (!isEnabled.value) return
    const open = measureControl?.isExpanded ?? expandedBeforeRebuild
    removeControl()
    addControl(mode, open)
  })
  map.triggerRepaint()
}

// A new base map style drops the TerraDraw layers and sources, after which the
// control can no longer be removed cleanly. Therefore remove it synchronously,
// before the map component applies the new style.
watch(
  mapStyle,
  () => {
    if (!measureControl) return
    modeBeforeRebuild = getActiveMode()
    // Without a value the new control follows whether the tools are docked
    expandedBeforeRebuild = isExpandedUpdatePending
      ? undefined
      : measureControl.isExpanded
    removeControl()
    rebuildControlWhenIdle()
  },
  { flush: 'sync' },
)

// Rebuild the control so the paint styles follow the base map theme.
watch(isDark, () => {
  if (!measureControl) return
  rebuildControlWhenIdle()
})

onBeforeUnmount(() => {
  removeControl()
})
</script>
