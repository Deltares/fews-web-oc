import { defineStore } from 'pinia'
import type {
  ColourMap,
  GetLegendGraphicResponse,
  Style,
} from '@deltares/fews-wms-requests'
import {
  effectScope,
  EffectScope,
  inject,
  type InjectionKey,
  MaybeRefOrGetter,
  provide,
  reactive,
  ref,
  toValue,
  watch,
  watchEffect,
} from 'vue'
import { configManager } from '@/services/application-config'
import { fetchWmsLegend, useWmsLegend } from '@/services/useWms'
import { legendToRange, rangeToString, styleToId } from '@/lib/legend'
import type { OutsideColours } from '@/lib/legend/legendInfo'

export interface Range {
  min: number
  max: number
}

export interface ColourScale {
  /** One scale for each layer and style: see getScaleId */
  id: string
  styleId: string
  title: string
  /** The title without the unit */
  name: string
  unit?: string
  /** For no data and for values outside the scale, as FEWS sends them */
  outsideColours: OutsideColours
  style?: string
  range: Range
  initialRange: Range
  requestRange?: string
  /** The requested range that the colour map is for */
  legendRange?: string
  /** The colour map for the requested range could not be loaded */
  hasLegendFailed?: boolean
  isInitialRange: boolean
  colourMap: ColourMap
  useGradients: boolean
}

/**
 * A style serves layers of other units, such as mm and J/m², so what FEWS says
 * of a legend is of the layer and the style.
 */
export function getScaleId(layerName: string, style: Style): string {
  return `${layerName}|${styleToId(style)}`
}

const useColourScalesStore = defineStore('colourScales', () => {
  const scales = ref<Record<string, ColourScale>>({})
  const processingScaleIds = ref<string[]>([])
  // Each scale owns background watchers (legend polling, derived range state).
  // Track their effect scopes so they can be stopped when a scale is removed,
  // instead of leaking indefinitely.
  const scopes = new Map<string, EffectScope>()

  function stopScope(id: string) {
    scopes.get(id)?.stop()
    scopes.delete(id)
  }

  function removeScale(id: string) {
    stopScope(id)
    const { [id]: _removed, ...rest } = scales.value
    scales.value = rest
  }

  function clearScales() {
    for (const id of scopes.keys()) {
      stopScope(id)
    }
    scales.value = {}
    processingScaleIds.value = []
  }

  // A range that the user set is of all layers with that style in that unit
  function sameColours(scale: ColourScale): ColourScale[] {
    return Object.values(scales.value).filter(
      (other) => other.styleId === scale.styleId && other.unit === scale.unit,
    )
  }

  function setRange(id: string, range: Range) {
    const scale = scales.value[id]
    if (!scale) return
    for (const other of sameColours(scale)) other.range = { ...range }
  }

  function resetRange(id: string) {
    const scale = scales.value[id]
    if (!scale) return
    for (const other of sameColours(scale)) {
      other.range = { ...other.initialRange }
    }
  }

  async function addScale(
    style: Style,
    layerName: MaybeRefOrGetter<string>,
    useDisplayUnits: boolean,
    activeStyles: MaybeRefOrGetter<Style[]>,
  ) {
    const styleId = styleToId(style)
    const id = getScaleId(toValue(layerName), style)
    if (id in scales.value || processingScaleIds.value.includes(id)) {
      return
    }

    processingScaleIds.value.push(id)

    const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')

    let initialLegendGraphic
    try {
      initialLegendGraphic = await fetchWmsLegend(
        baseUrl,
        toValue(layerName),
        useDisplayUnits,
        undefined,
        style,
      )
    } catch (error) {
      console.error(`Failed to fetch legend for style "${styleId}":`, error)
      return
    } finally {
      processingScaleIds.value = processingScaleIds.value.filter(
        (processing) => processing !== id,
      )
    }

    const legend = initialLegendGraphic.legend
    const scale = reactive<ColourScale>({
      id,
      styleId,
      title: getScaleTitle(initialLegendGraphic, style),
      name: initialLegendGraphic.title ?? style.title ?? '',
      unit: initialLegendGraphic.unit,
      outsideColours: {
        missingValueColor: initialLegendGraphic.missingValueColor,
        belowRangeColor: initialLegendGraphic.belowRangeColor,
        aboveRangeColor: initialLegendGraphic.aboveRangeColor,
      },
      style: style.name,
      colourMap: legend,
      range: legendToRange(legend),
      initialRange: legendToRange(legend),
      isInitialRange: true,
      requestRange: undefined,
      useGradients: !legend.some((entry) => entry.colorSmoothing === false),
    })
    const chosen = sameColours(scale).find((other) => !other.isInitialRange)
    if (chosen) scale.range = { ...chosen.range }
    scales.value[id] = scale

    // Run this scale's watchers in their own scope so they can be disposed
    // together when the scale is removed or the store is cleared.
    const scope = effectScope()
    scopes.set(id, scope)

    scope.run(() => {
      watchEffect(() => {
        scale.isInitialRange =
          scale.range.min === scale.initialRange.min &&
          scale.range.max === scale.initialRange.max

        scale.requestRange = scale.isInitialRange
          ? undefined
          : rangeToString(scale.range)
      })

      const newLegendGraphic = useWmsLegend(
        baseUrl,
        layerName,
        useDisplayUnits,
        () => scale.requestRange,
        style,
        activeStyles,
        () => (scale.hasLegendFailed = true),
      )
      watch(
        () => scale.requestRange,
        () => (scale.hasLegendFailed = false),
        { flush: 'sync' },
      )

      watch(newLegendGraphic, () => {
        if (newLegendGraphic.value?.legend === undefined) return
        scale.colourMap = newLegendGraphic.value.legend
        scale.legendRange = scale.requestRange
        scale.hasLegendFailed = false
      })
    })
  }

  return {
    scales,
    addScale,
    removeScale,
    clearScales,
    setRange,
    resetRange,
  }
})

export type ColourScalesStore = ReturnType<typeof useColourScalesStore>

const COLOUR_SCALES_STORE_KEY: InjectionKey<ColourScalesStore> =
  Symbol('colourScalesStore')

export function provideColourScalesStore(store: ColourScalesStore): void {
  provide(COLOUR_SCALES_STORE_KEY, store)
}

export function useScopedColourScalesStore(): ColourScalesStore {
  return inject(COLOUR_SCALES_STORE_KEY, undefined) ?? useColourScalesStore()
}

export { useColourScalesStore }

function getScaleTitle(
  response: GetLegendGraphicResponse,
  style: Style,
): string {
  const title = response.title ?? style.title
  const unitString = response.unit ? ` [${response.unit}]` : ''
  return `${title}${unitString}`
}
