import { defineStore } from 'pinia'
import type {
  ColourMap,
  GetLegendGraphicResponse,
  Style,
} from '@deltares/fews-wms-requests'
import {
  computed,
  inject,
  type InjectionKey,
  provide,
  reactive,
  ref,
} from 'vue'
import { configManager } from '@/services/application-config'
import { fetchWmsLegend } from '@/services/useWms'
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
  /** The scales that did not load, or are asked again after that */
  const missingScales = ref<Record<string, 'failed' | 'loading'>>({})
  /** What the legend of each scale is asked with */
  const sources = new Map<
    string,
    { layerName: string; style: Style; useDisplayUnits: boolean }
  >()
  // Answers of before the scales were cleared are of other settings
  let generation = 0
  /** The display units of the scales */
  let units: boolean | undefined
  /** The range each scale waits for the legend of */
  const loading = new Map<ColourScale, string | undefined>()

  function removeScale(id: string) {
    sources.delete(id)
    const { [id]: _removed, ...rest } = scales.value
    scales.value = rest
  }

  function clearScales() {
    generation++
    sources.clear()
    scales.value = {}
    missingScales.value = {}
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
    layerName: string,
    useDisplayUnits: boolean,
  ) {
    // Scales of other units go, once: each map asks for its own after that
    if (units !== undefined && units !== useDisplayUnits) clearScales()
    units = useDisplayUnits

    const styleId = styleToId(style)
    const id = getScaleId(layerName, style)
    if (id in scales.value || processingScaleIds.value.includes(id)) {
      return
    }

    processingScaleIds.value.push(id)
    if (missingScales.value[id]) missingScales.value[id] = 'loading'
    const askedIn = generation

    const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')

    let initialLegendGraphic
    try {
      initialLegendGraphic = await fetchWmsLegend(
        baseUrl,
        layerName,
        useDisplayUnits,
        undefined,
        style,
      )
    } catch (error) {
      console.error(`Failed to fetch legend for style "${styleId}":`, error)
      if (askedIn === generation) missingScales.value[id] = 'failed'
      return
    } finally {
      if (askedIn === generation) {
        processingScaleIds.value = processingScaleIds.value.filter(
          (processing) => processing !== id,
        )
      }
    }
    if (askedIn !== generation) return

    const legend = initialLegendGraphic.legend
    const isInitialRange = computed(
      () =>
        scale.range.min === scale.initialRange.min &&
        scale.range.max === scale.initialRange.max,
    )
    const requestRange = computed(() =>
      isInitialRange.value ? undefined : rangeToString(scale.range),
    )
    const scale: ColourScale = reactive({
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
      isInitialRange,
      requestRange,
      legendRange: undefined,
      hasLegendFailed: false,
      useGradients: !legend.some((entry) => entry.colorSmoothing === false),
    })
    const chosen = sameColours(scale).find((other) => !other.isInitialRange)
    if (chosen) scale.range = { ...chosen.range }
    sources.set(id, { layerName, style, useDisplayUnits })
    scales.value[id] = scale
    delete missingScales.value[id]
  }

  /**
   * Makes the colours of a scale those of the range that the map is drawn
   * with. For whoever shows the scale, each time that range changes: the
   * legend and the picture then use the same one.
   */
  async function loadLegend(id: string, { again = false } = {}) {
    const scale = scales.value[id]
    const source = sources.get(id)
    if (!scale || !source) return
    const range = scale.requestRange
    const isLoaded = scale.legendRange === range
    if (!again && isLoaded) return
    if (!again && loading.has(scale) && loading.get(scale) === range) return

    loading.set(scale, range)
    scale.hasLegendFailed = false
    const isOutdated = () =>
      scales.value[id] !== scale || scale.requestRange !== range
    try {
      const { legend } = await fetchWmsLegend(
        configManager.get('VITE_FEWS_WEBSERVICES_URL'),
        source.layerName,
        source.useDisplayUnits,
        range,
        source.style,
      )
      if (isOutdated() || !legend) return
      scale.colourMap = legend
      scale.legendRange = range
    } catch (error) {
      console.error('Failed to fetch the legend:', error)
      if (!isOutdated()) scale.hasLegendFailed = true
    } finally {
      if (loading.get(scale) === range) loading.delete(scale)
    }
  }

  return {
    scales,
    missingScales,
    addScale,
    loadLegend,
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
