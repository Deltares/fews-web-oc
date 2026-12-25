import type {
  CrossSectionSample,
  CrossSectionSelectHandle,
  LegendEntry,
  Plot,
} from '@deltares/fews-web-oc-charts'
import { computed, shallowRef, watch, type ShallowRef } from 'vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import { useLegendValueText } from './useLegendValueText'
import { getDrawnBars } from './barRows'
import { findMarkSource, getMarkUnit } from './chartMarks'
import { getChartLegend } from './legend'
import {
  getThresholdLegendItem,
  isThresholdEntry,
  type ThresholdLevel,
} from './thresholds'
import {
  getLegendValue,
  getValueDigits,
  getValueRoom,
  type LegendValue,
} from './legendValues'

export interface PlotLegendOptions {
  config: () => ChartConfig
  series: () => Record<string, Series>
  forecastLegend: () => string | undefined
  /** The selected time in milliseconds */
  time: () => number | undefined
  thresholds: () => ThresholdLevel[]
  hiddenThresholds: () => ReadonlySet<string>
  /** The name of their entry */
  thresholdsName: () => string
  /** Shows that time in the plot */
  selection: CrossSectionSelectHandle
}

/** The legend of a plot, with the values at the selected time */
export function usePlotLegend(
  plot: Readonly<ShallowRef<Plot | undefined>>,
  options: PlotLegendOptions,
) {
  const formatValue = useLegendValueText()
  const entries = shallowRef<readonly LegendEntry[]>([])
  const samples = shallowRef<readonly CrossSectionSample[]>([])
  const digits = shallowRef<Record<string, number>>({})
  const visiblePeriod = shallowRef<[number, number]>()

  watch(
    plot,
    (current, _previous, onCleanup) => {
      entries.value = []
      samples.value = []
      digits.value = {}
      visiblePeriod.value = undefined
      if (!current) return

      const controller = new AbortController()
      const { signal } = controller
      onCleanup(() => controller.abort())

      const updateDomains = () => {
        const period = current.scales.x?.scale.domain.get().map(Number)
        visiblePeriod.value = period && [period[0], period[1]]
        const next = Object.fromEntries(
          Object.entries(current.scales)
            .filter(([id]) => id.startsWith('y'))
            .map(([id, { scale }]) => {
              const [start, end] = scale.domain.get()
              return [id, getValueDigits([Number(start), Number(end)])]
            }),
        )
        const isSame = Object.entries(next).every(
          ([id, count]) => digits.value[id] === count,
        )
        if (!isSame) digits.value = next
      }
      updateDomains()
      current.on('domainchange', updateDomains, { signal })
      current.subscribe(
        current.legend.entries,
        (next) => (entries.value = next),
        { signal, immediate: true },
      )
      current.subscribe(
        options.selection.samples,
        (next) => (samples.value = next),
        { signal, immediate: true },
      )
    },
    { immediate: true },
  )

  const getSource = (markId: string) =>
    findMarkSource(markId, options.config(), options.series())
  const getDigits = (axisIndex: number) => digits.value[`y${axisIndex}`] ?? 2

  const legend = computed(() => {
    const model = getChartLegend(
      entries.value.filter((entry) => !isThresholdEntry(entry)),
      (markId) => getMarkUnit(getSource(markId)),
      options.forecastLegend(),
    )
    // Not one of the series, so it has no part in the title
    const thresholds = getThresholdLegendItem(
      entries.value,
      options.thresholds(),
      options.hiddenThresholds(),
      options.thresholdsName(),
    )
    return thresholds
      ? { ...model, items: [...model.items, thresholds] }
      : model
  })

  // Not again when the time or the legend changes
  const bars = computed(() => getDrawnBars(options.config(), options.series()))
  const getBars = (markId: string) => {
    const item = getSource(markId)?.item
    return item && bars.value.get(item)
  }

  /** By item: its lines and points, which can each have a value label */
  const labelledMarks = computed(
    () =>
      new Map(
        legend.value.items.map(({ id, markIds }) => [
          id,
          markIds.filter((markId) => getSource(markId)?.isLine),
        ]),
      ),
  )

  /**
   * Of the series that are not hidden. Not only of those with a value now, as
   * that number changes with the selected time.
   */
  const labelCount = computed(
    () =>
      legend.value.items
        .filter(({ hidden }) => !hidden)
        .flatMap(({ id }) => labelledMarks.value.get(id) ?? []).length,
  )

  /** By item; undefined without a selected time */
  const values = computed(() => {
    const time = options.time()
    if (time === undefined) return undefined
    const samplesById = new Map(
      samples.value.map((sample) => [sample.id, sample]),
    )
    const result = new Map<string, LegendValue>()
    for (const { id, markIds, hidden } of legend.value.items) {
      // The plot does not say what a hidden series has
      if (hidden) continue
      const value = getLegendValue(markIds, {
        time,
        samples: samplesById,
        getSource,
        getBars,
        getDigits,
      })
      if (value) result.set(id, value)
    }
    return result
  })

  /** Else the plot shows neither the selected time nor its values */
  const isTimeInView = computed(() => {
    const time = options.time()
    if (time === undefined || !visiblePeriod.value) return false
    const [start, end] = visiblePeriod.value
    return time >= start && time <= end
  })

  const valueRooms = computed(
    () =>
      new Map(
        legend.value.items.map(({ id, markIds }) => [
          id,
          getValueRoom(markIds, { getSource, getDigits }),
        ]),
      ),
  )

  /** The value of an item or why it has none, unless it has a label for that */
  function getValueText(id: string, hasLabels: boolean): string | undefined {
    const item = legend.value.items.find((candidate) => candidate.id === id)
    const value = values.value?.get(id)
    if (!item || !value || !isTimeInView.value) return undefined
    if (hasLabels && labelledMarks.value.get(id)?.length) return undefined
    return formatValue(value, item.unit)
  }

  return { legend, values, valueRooms, isTimeInView, labelCount, getValueText }
}
