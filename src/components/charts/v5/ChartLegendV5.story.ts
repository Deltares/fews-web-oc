import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { TimeSeriesDisplaySubplotItem } from '@deltares/fews-pi-requests'
import { computed, defineComponent, h, watchEffect, type PropType } from 'vue'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { systemTimeAuthority } from '@/services/system-time'
import { useChartZoom } from '@/services/useFetchDomain'
import { useTimeSeries } from '@/services/useTimeSeries'
import { createChartHandlersGroup } from '@/services/useChartHandlers'
import { useSystemTimeStore } from '@/stores/systemTime'
import TimeSeriesChartV5 from './TimeSeriesChartV5.vue'
import { useStoryEnvironment } from './TimeSeriesChartV5.story'

/**
 * A chart as in the app: a display configuration, with the values of its
 * requests from the webservice. So the units are only in those answers.
 */
export const DisplayLegend = defineComponent({
  props: {
    ...frameProps,
    items: {
      type: Array as PropType<TimeSeriesDisplaySubplotItem[]>,
      default: () => [],
    },
    period: {
      type: Array as unknown as PropType<[string, string]>,
      default: () => ['2026-12-20T00:00:00Z', '2026-12-27T00:00:00Z'],
    },
    /** The selected time; empty without one */
    selected: { type: String, default: '' },
    width: { type: String, default: '780px' },
    height: { type: String, default: '430px' },
    placement: { type: String, default: 'above chart' },
    maxLines: { type: String, default: '2' },
    canMaximize: { type: Boolean, default: false },
    imageActions: { type: Boolean, default: false },
    /** The number of charts, all of the same series */
    charts: { type: Number, default: 1 },
    locale: { type: String, default: 'en-GB' },
    timeZone: { type: String, default: 'UTC' },
    forecastLegend: { type: String, default: undefined },
    /** The time of FEWS; without it there is no Now line */
    now: { type: String, default: '' },
    /** Asks the values again of the part that is zoomed to, as a display */
    loadsZoom: { type: Boolean, default: false },
    /** Another time asks all values again, as the display does by itself */
    refreshedAt: { type: String, default: '' },
    /** The time of T0, marked in the charts */
    t0: { type: String, default: '' },
  },
  setup(props) {
    useStoryEnvironment(props)
    provideHostWebserviceContext({
      getBaseUrl: () => `${location.origin}/story-fews`,
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    provideHostRefreshContext({
      systemTick: computed(() =>
        props.refreshedAt ? new Date(props.refreshedAt) : undefined,
      ),
    })
    const group = createChartHandlersGroup()
    const systemTimeStore = useSystemTimeStore()
    watchEffect(() => {
      if (!props.now) return
      const now = new Date(props.now)
      systemTimeAuthority.setFallbackRunningNow(now)
      systemTimeStore.systemTime = now
      systemTimeStore.hasServerTime = true
    })

    const period = computed<[Date, Date]>(() => [
      new Date(props.period[0]),
      new Date(props.period[1]),
    ])
    // The zoom as in a display, which does not go further than a limit
    const { visibleDomain: domain, fetchDomain } = useChartZoom({
      period,
      periodKey: '',
    })
    const config = computed(() => ({
      ...timeSeriesDisplayToChartConfig({ items: props.items }),
      xAxis: [{ kind: 'time' as const, domain: period.value }],
    }))
    const highlightTime = computed(() =>
      props.selected ? new Date(props.selected) : undefined,
    )
    const runMarks = computed(() =>
      props.t0
        ? [{ id: 't0', time: new Date(props.t0), label: 'T0' }]
        : undefined,
    )
    const requests = computed(() =>
      props.items.map((item) => ({
        key: item.request!,
        request: `timeseries?locationIds=${item.request}`,
      })),
    )
    const { series, loadStatus } = useTimeSeries(requests, () => ({
      startTime: period.value[0],
      endTime: period.value[1],
      ...(props.loadsZoom ? fetchDomain.value : {}),
    }))
    const settings = computed(() => {
      const defaults = getDefaultSettings().charts.timeSeriesChart
      return {
        ...defaults,
        legend: {
          ...defaults.legend,
          placement: props.placement,
          maxNumberOfLines: props.maxLines,
        } as typeof defaults.legend,
      }
    })

    return () =>
      frame(props as FrameProps, () =>
        h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'column',
              width: props.width,
              height: props.height,
            },
          },
          Array.from({ length: props.charts }, (_, key) =>
            h(TimeSeriesChartV5, {
              key,
              config: config.value,
              series: series.value,
              loadStatus: loadStatus.value,
              settings: settings.value,
              group,
              highlightTime: highlightTime.value,
              forecastLegend: props.forecastLegend,
              runMarks: runMarks.value,
              canMaximize: props.canMaximize,
              imageActions: props.imageActions,
              domain: domain.value,
              'onUpdate:domain': (value: [Date, Date] | undefined) =>
                (domain.value = value),
            }),
          ),
        ),
      )
  },
})
