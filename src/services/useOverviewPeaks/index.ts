import { DateTime } from 'luxon'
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
  getOverviewPeaks,
  getPeakPlace,
  isConverted,
  type MissingPeak,
} from '@/lib/charts/v5/overviewPeaks'
import {
  getDisplayTimeZone,
  SYSTEM_TIME_ZONE,
  toDisplayDateTime,
} from '@/lib/date/timeZone'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import type { Series } from '@/lib/timeseries/timeSeries'
import { useParametersStore } from '@/stores/parameters'
import { useSystemTimeStore } from '@/stores/systemTime'
import { useUserSettingsStore } from '@/stores/userSettings'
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
  /** Changes with another period, but not when a running one moves */
  periodKey?: MaybeRefOrGetter<string>
  /** The range that the user zoomed or moved to */
  visible: MaybeRefOrGetter<[Date, Date] | undefined>
}

export interface PeakMessage extends MissingPeak {
  /** The name of the parameter, when the charts do not tell it */
  parameterName?: string
  /** The value has another datum or unit than the chart, so it is left out */
  isConverted: boolean
}

export interface PeriodExtension {
  /** The side that moved, with the day until which it shows now */
  side: 'before' | 'after'
  day: Date
  /** The end of the period before, at that side */
  previousEdge: Date
}

const MINUTE = 60_000

const toIsoDay = (date: Date | number) =>
  toDisplayDateTime(date).toFormat('yyyy-MM-dd')

const fromIsoDay = (day: string) =>
  DateTime.fromISO(day, {
    zone: getDisplayTimeZone() ?? SYSTEM_TIME_ZONE,
  }).toJSDate()

/** The first or last day to show for a peak: with a day of room */
function getEdgeDay({ peak, place }: MissingPeak): Date {
  const days = place === 'before' ? -1 : 1
  return toDisplayDateTime(peak.time).plus({ days }).toJSDate()
}

/** Which series the charts ask: two displays can have the same location */
function getAskedSeries(
  charts: readonly ChartConfig[],
  { dataKeys }: SeriesLoadStatus,
): string[] {
  return charts.flatMap(({ series }) =>
    series.flatMap(({ dataResources }) =>
      dataResources.map((key) => dataKeys[key] ?? key),
    ),
  )
}

/**
 * What stays while the values load again, so the line does not come and go.
 * Only that a value is missing: a period that moved can have a peak now that
 * was outside of it.
 */
function getKeptMessage(
  earlier: PeakMessage | undefined,
): PeakMessage | undefined {
  return earlier?.place === 'noValue' ? earlier : undefined
}

/**
 * The peaks of the overview of the thresholds that these charts do not show,
 * and a longer period to show one. That is the period of the page, as the user
 * sees in its control; it goes back when the user leaves this view.
 */
export function useOverviewPeaks(options: OverviewPeaksOptions) {
  const warningLevels = useWarningLevelsStore()
  const systemTime = useSystemTimeStore()
  const userSettings = useUserSettingsStore()

  // Not each second, as only the order depends on it
  const now = computed(
    () => Math.floor(Number(systemTime.systemTime) / MINUTE) * MINUTE,
  )
  const peaks = computed(() =>
    getOverviewPeaks(
      warningLevels.crossings,
      now.value,
      warningLevels.levelOrder,
    ),
  )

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
      const parameter = findParameter(peak.parameterId, parameters)
      const converted = isConverted(parameter, userSettings)
      const place = getPeakPlace(peak, {
        charts: found.charts,
        resources,
        period,
        visible,
        status,
        // The unit of a parameter that is not loaded is not known
        isComparable: !!parameter && !converted,
      })
      if (!place) continue
      const key = JSON.stringify([
        peak.id,
        toValue(options.periodKey) ?? period.map(Number),
        getAskedSeries(found.charts, status),
      ])
      if (place === 'unknown') {
        result.set(key, getKeptMessage(previous?.get(key)))
        continue
      }
      const isClear = found.hasParameter && charts.length === 1
      result.set(key, {
        peak,
        place,
        parameterName: isClear
          ? undefined
          : (parameter?.name ?? peak.parameterId),
        isConverted: converted,
      })
    }
    return result
  })
  /** In the order of the overview, the highest level first */
  const messages = computed(() =>
    [...places.value.values()].filter((message) => message !== undefined),
  )

  // Several charts of a page can each make its period longer
  const owner = Symbol('charts')
  const side = shallowRef<'before' | 'after'>()
  /** The period of these charts before any of them made it longer */
  const ownPeriod = shallowRef<[Date, Date]>()
  watch(
    [() => toValue(options.period), () => systemTime.isExtended],
    ([period, isExtended]) => {
      if (!isExtended) ownPeriod.value = period
    },
    { immediate: true },
  )

  const extension = computed<PeriodExtension | undefined>(() => {
    const days = systemTime.customDays
    const period = ownPeriod.value ?? toValue(options.period)
    if (!side.value || !days || !period) return undefined
    if (!systemTime.isExtendedBy(owner)) return undefined
    const index = side.value === 'before' ? 0 : 1
    return {
      side: side.value,
      day: fromIsoDay(days[index]),
      previousEdge: period[index],
    }
  })

  function extendPeriod(message: MissingPeak) {
    const period = toValue(options.period)
    const { place } = message
    if (!period || place === 'noValue') return
    const [start, end] = period
    const day = toIsoDay(getEdgeDay(message))
    side.value = place
    systemTime.extendPeriod(
      owner,
      place === 'before'
        ? // A period that ends at midnight does not include the day it ends on
          [day, toIsoDay(end.getTime() - 1)]
        : [toIsoDay(start), day],
    )
  }

  const { restorePeriod } = systemTime
  const leave = () => systemTime.leaveExtension(owner)
  watch(() => toValue(options.viewKey), leave)
  onDeactivated(leave)
  onScopeDispose(leave)

  /** Since when the overview is not updated, as its last refresh failed */
  const staleSince = computed(() =>
    warningLevels.request.stale ? warningLevels.request.checkedAt : undefined,
  )

  return {
    messages,
    staleSince,
    extension,
    extendPeriod,
    restorePeriod,
    getEdgeDay,
  }
}
