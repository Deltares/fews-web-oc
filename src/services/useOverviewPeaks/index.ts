import {
  computed,
  onDeactivated,
  onScopeDispose,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import {
  findParameter,
  findPeakCharts,
  getPeakPlace,
  type MissingPeak,
} from '@/lib/charts/v5/overviewPeaks'
import { getOverviewPeaks } from '@/lib/charts/v5/overviewCrossings'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { Series } from '@/lib/timeseries/timeSeries'
import { useParametersStore } from '@/stores/parameters'
import { useSystemTimeStore, type SelectedPeriod } from '@/stores/systemTime'
import { useWarningLevelsStore } from '@/stores/warningLevels'

export interface OverviewPeaksOptions {
  /** Changes when the user opens something else, which gets its own period */
  viewKey: MaybeRefOrGetter<string>
  /** The charts that are shown */
  charts: MaybeRefOrGetter<readonly ChartConfig[]>
  series: MaybeRefOrGetter<Record<string, Series>>
  status: MaybeRefOrGetter<SeriesLoadStatus | undefined>
  /** The whole period of the charts */
  period: MaybeRefOrGetter<[Date, Date] | undefined>
  /** The range that the user zoomed or moved to */
  visible: MaybeRefOrGetter<[Date, Date] | undefined>
}

export interface PeakMessage extends MissingPeak {
  /** The name of the parameter, when the charts do not tell it */
  parameterName?: string
}

export interface PeriodExtension {
  /** The side that moved, with the day until which it shows now */
  side: 'before' | 'after'
  day: Date
  /** The end of the period before, at that side */
  previousEdge: Date
}

const toIsoDay = (date: Date | number) =>
  toDisplayDateTime(date).toFormat('yyyy-MM-dd')

/** The first or last day to show for a peak: with a day of room */
function getEdgeDay({ peak, place }: MissingPeak): Date {
  const days = place === 'before' ? -1 : 1
  return toDisplayDateTime(peak.time).plus({ days }).toJSDate()
}

/**
 * The peaks of the overview of the thresholds that these charts do not show,
 * and a longer period to show one. That is the period of the page, as the user
 * sees in its control; it goes back when the user leaves this view.
 */
export function useOverviewPeaks(options: OverviewPeaksOptions) {
  const warningLevels = useWarningLevelsStore()
  const systemTime = useSystemTimeStore()

  const peaks = computed(() => {
    const node = warningLevels.thresholds
    // Not those of an earlier node
    if (!node || node.id !== warningLevels.nodeId) return []
    return getOverviewPeaks(node)
  })

  /** Undefined for a message that has to wait for the values */
  const places = computed<Map<string, PeakMessage | undefined>>((previous) => {
    const result = new Map<string, PeakMessage | undefined>()
    const status = toValue(options.status)
    const period = toValue(options.period)
    if (peaks.value.length === 0 || !status || !period) return result
    const charts = toValue(options.charts)
    const resources = toValue(options.series)
    const visible = toValue(options.visible)
    const locations = new Set(
      charts.flatMap(({ series }) =>
        series.flatMap(({ locationId, dataResources }) => [
          locationId,
          ...dataResources.map((key) => resources[key]?.header.locationId),
        ]),
      ),
    )
    for (const peak of peaks.value) {
      if (!locations.has(peak.locationId)) continue
      // Only here, as it loads the parameters
      const parameters = useParametersStore().parameters ?? []
      const found = findPeakCharts(peak, charts, resources, parameters)
      if (found.charts.length === 0) continue
      const place = getPeakPlace(peak, {
        charts: found.charts,
        resources,
        period,
        visible,
        status,
      })
      if (!place) continue
      const key = `${peak.id} ${period.map(Number)}`
      if (place === 'unknown') {
        // The same values that load again do not make the line come and go
        result.set(key, previous?.get(key))
        continue
      }
      const isClear = found.hasParameter && charts.length === 1
      result.set(key, {
        peak,
        place,
        parameterName: isClear
          ? undefined
          : (findParameter(peak.parameterId, parameters)?.name ??
            peak.parameterId),
      })
    }
    return result
  })
  /** The highest level first */
  const messages = computed(() =>
    [...places.value.values()].filter((message) => message !== undefined),
  )

  interface Extension extends PeriodExtension {
    previous: SelectedPeriod
    /** Of the selection that this made; another one is of the user */
    selection: number
  }
  const current = shallowRef<Extension>()
  const extension = computed<PeriodExtension | undefined>(() =>
    current.value?.selection === systemTime.periodSelectionCount
      ? current.value
      : undefined,
  )

  function extendPeriod(message: MissingPeak) {
    const period = toValue(options.period)
    const { place } = message
    if (!period || place === 'noValue') return
    const [start, end] = period
    const day = getEdgeDay(message)
    // The first of several steps has the period of the user
    const previous =
      extension.value && current.value
        ? current.value.previous
        : systemTime.getSelectedPeriod()
    const edge = place === 'before' ? start : end
    const previousEdge =
      extension.value?.side === place ? extension.value.previousEdge : edge
    // A period that ends at midnight does not include the day it ends on
    const lastDay = new Date(end.getTime() - 1)
    systemTime.selectDays(
      place === 'before'
        ? [toIsoDay(day), toIsoDay(lastDay)]
        : [toIsoDay(start), toIsoDay(day)],
    )
    current.value = {
      side: place,
      day,
      previousEdge,
      previous,
      selection: systemTime.periodSelectionCount,
    }
  }

  function restorePeriod() {
    if (extension.value && current.value) {
      systemTime.selectPeriod(current.value.previous)
    }
    current.value = undefined
  }

  watch(() => toValue(options.viewKey), restorePeriod)
  onDeactivated(restorePeriod)
  onScopeDispose(restorePeriod)

  return { messages, extension, extendPeriod, restorePeriod, getEdgeDay }
}
