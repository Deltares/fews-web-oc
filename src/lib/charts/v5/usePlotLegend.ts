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
import { useNumberFormat } from './useNumberFormat'
import { getDrawnBars } from './barRows'
import { findMarkSource, getMarkUnit, type MarkSource } from './chartMarks'
import { getDataAlong } from './currentEvent'
import { getChartLegend, type LegendItem } from './legend'
import { isThresholdEntry } from './thresholds'
import {
  getLegendValue,
  getValueDigits,
  getValueRoom,
  type LegendValue,
  type LegendValueContext,
} from './legendValues'

export interface PlotLegendOptions {
  config: () => ChartConfig
  series: () => Record<string, Series>
  forecastLegend: () => string | undefined
  /** The selected time in milliseconds */
  time: () => number | undefined
  /** The items for the thresholds */
  getThresholdItems: (entries: readonly LegendEntry[]) => LegendItem[]
  /** Shows that time in the plot */
  selection: CrossSectionSelectHandle
  /** Where the reading line of a finger is, along the axis below */
  reading: () => number | undefined
  /** Not `time` in e.g. a vertical profile, which is read along its y axis */
  readingAxis: () => 'time' | 'x' | 'y'
}

/** The legend of a plot, with the values at the selected time */
export function usePlotLegend(
  plot: Readonly<ShallowRef<Plot | undefined>>,
  options: PlotLegendOptions,
) {
  const formatValue = useLegendValueText()
  const formatNumber = useNumberFormat()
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
          Object.entries(current.scales).map(([id, { scale }]) => {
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
  const getReadDigits = (axisIndex: number) =>
    options.readingAxis() === 'y' ? (digits.value.x ?? 2) : getDigits(axisIndex)

  const legend = computed(() => {
    const model = getChartLegend(
      entries.value.filter((entry) => !isThresholdEntry(entry)),
      (markId) => getMarkUnit(getSource(markId)),
      options.forecastLegend(),
    )
    // Not series, so they have no part in the title
    const thresholds = options.getThresholdItems(entries.value)
    return { ...model, items: [...model.items, ...thresholds] }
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

  function getValues(context: LegendValueContext) {
    const result = new Map<string, LegendValue>()
    for (const { id, markIds, hidden } of legend.value.items) {
      // The plot does not say what a hidden series has
      if (hidden) continue
      const value = getLegendValue(markIds, context)
      if (value) result.set(id, value)
    }
    return result
  }

  /** By item; undefined without a selected time */
  const values = computed(() => {
    const time = options.time()
    if (time === undefined) return undefined
    return getValues({
      time,
      samples: new Map(samples.value.map((sample) => [sample.id, sample])),
      getSource,
      getBars,
      getDigits,
      formatNumber,
    })
  })

  /** The source of a mark, with its data along the axis that is read */
  function getReadSource(markId: string): MarkSource | undefined {
    const source = getSource(markId)
    const axis = options.readingAxis()
    if (!source || axis === 'time') return source
    const resources = source.resources.map((resource) => ({
      ...resource,
      data: resource.data && getDataAlong(resource.data, axis),
    }))
    return { ...source, resources: resources as Series[] }
  }

  /** By item, at the reading line; undefined without one */
  const readingValues = computed(() => {
    const time = options.reading()
    if (time === undefined) return undefined
    const result = getValues({
      time,
      getSource: getReadSource,
      getBars,
      getDigits: getReadDigits,
      formatNumber,
    })
    if (options.readingAxis() === 'time') return result
    // Before and after the values are words for time, and a value has no time
    return new Map(
      [...result].map(([id, value]): [string, LegendValue] => [
        id,
        value.state === 'value'
          ? { ...value, time: undefined }
          : { state: 'missing' },
      ]),
    )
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
          getValueRoom(markIds, { getSource, getDigits, formatNumber }),
        ]),
      ),
  )

  const readingRooms = computed(
    () =>
      new Map(
        legend.value.items.map(({ id, markIds }) => [
          id,
          getValueRoom(
            markIds,
            {
              getSource: getReadSource,
              getDigits: getReadDigits,
              formatNumber,
            },
            true,
          ),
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

  return {
    legend,
    getSource,
    getBars,
    visiblePeriod,
    values,
    valueRooms,
    readingValues,
    readingRooms,
    isTimeInView,
    labelCount,
    getValueText,
    getDigits,
  }
}
