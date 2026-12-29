import type {
  TimeSeriesDisplaySubplotItem,
  TimeSeriesThreshold,
} from '@deltares/fews-pi-requests'
import { computed, defineComponent, h, ref, type PropType } from 'vue'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { timeSeriesDisplayToChartConfig } from '@/lib/charts/timeSeriesDisplayToChartConfig'
import type { ChartRunMark } from '@/lib/charts/types/TimeSeriesChartProps'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { systemTimeAuthority } from '@/services/system-time'
import { createChartHandlersGroup } from '@/services/useChartHandlers'
import { useSystemTimeStore } from '@/stores/systemTime'
import TimeSeriesChartBrushV5 from './TimeSeriesChartBrushV5.vue'
import TimeSeriesChartV5 from './TimeSeriesChartV5.vue'
import { useStoryEnvironment } from './TimeSeriesChartV5.story'

const HOUR = 3_600_000
const START = Date.UTC(2026, 11, 20)
const HOURS = 168

/** What the story draws for an item of the display */
export interface StorySeries {
  level?: number
  amplitude?: number
  members?: number
  empty?: boolean
  unit?: string
  /** The thresholds in the answer of the webservice */
  header?: TimeSeriesThreshold[]
}

function makeSeries(story: StorySeries, index: number, shift: number) {
  const { level = 2, amplitude = 1, empty, unit = 'm' } = story
  const resource = new Series(new SeriesUrlRequest('story', '/level'))
  resource.header.unit = unit
  resource.header.thresholds = story.header
  resource.data = empty
    ? []
    : Array.from({ length: HOURS + 1 }, (_, hour) => ({
        x: new Date(START + (hour + shift) * HOUR),
        y: level + amplitude * Math.sin(hour / 9 + index),
        flag: '0' as const,
      }))
  return resource
}

/** Charts of a display configuration with thresholds */
export const Thresholds = defineComponent({
  props: {
    ...frameProps,
    /** The items of each subplot */
    subplots: {
      type: Array as PropType<TimeSeriesDisplaySubplotItem[][]>,
      default: () => [],
    },
    /** By request of the item; a request without one is not loaded yet */
    data: {
      type: Object as PropType<Record<string, StorySeries>>,
      default: () => ({}),
    },
    /** A later period, in hours */
    shift: { type: Number, default: 0 },
    /** Changes for new data of the same series */
    refresh: { type: Number, default: 0 },
    selected: { type: String, default: '' },
    runMark: { type: Boolean, default: false },
    /** The T0 of each run, in hours after the start */
    runs: { type: Array as PropType<number[]>, default: () => [] },
    /** The time of the system, in hours after the start */
    now: { type: Number, default: undefined },
    brush: { type: Boolean, default: false },
    /** With the menu to save the chart as an image */
    image: { type: Boolean, default: false },
    width: { type: String, default: '780px' },
    height: { type: String, default: '430px' },
    placement: { type: String, default: 'above chart' },
    colorContrast: { type: String, default: 'auto' },
    locale: { type: String, default: 'en-GB' },
  },
  setup(props) {
    useStoryEnvironment(props)
    const group = createChartHandlersGroup()
    const domain = ref<[Date, Date]>()
    const period = computed<[Date, Date]>(() => [
      new Date(START + props.shift * HOUR),
      new Date(START + (props.shift + HOURS) * HOUR),
    ])
    const configs = computed(() =>
      props.subplots.map((items) => ({
        ...timeSeriesDisplayToChartConfig({ items }),
        xAxis: [{ kind: 'time' as const, domain: period.value }],
      })),
    )
    const series = computed(() => {
      const result: Record<string, Series> = {}
      const drift = props.refresh * 0.01
      for (const [index, [key, story]] of Object.entries(
        props.data,
      ).entries()) {
        const level = (story.level ?? 2) + drift
        if (!story.members) {
          result[key] = makeSeries({ ...story, level }, index, props.shift)
          continue
        }
        for (let member = 0; member < story.members; member++) {
          const resource = makeSeries(
            { ...story, level: level + member * 0.1 },
            index,
            props.shift,
          )
          resource.ensemble = { requestKey: key, memberId: `${member}` }
          result[`${key}[made-up:${member}]`] = resource
        }
      }
      return result
    })
    const loadStatus = computed(() => {
      const keys = props.subplots.flat().map((item) => item.request!)
      return {
        keys,
        pendingKeys: keys.filter((key) => !props.data[key]),
        dataKeys: {},
        failedKeys: [],
        retryingKeys: [],
        retry: () => {},
      }
    })
    const defaults = getDefaultSettings().charts.timeSeriesChart
    const settings = computed(() => ({
      ...defaults,
      legend: {
        ...defaults.legend,
        placement: props.placement,
      } as typeof defaults.legend,
    }))
    const runMarks = computed<ChartRunMark[]>(() => [
      ...(props.runMark
        ? [{ id: 'run', time: new Date(START + 84 * HOUR), label: 'T0' }]
        : []),
      ...props.runs.map((hour, index) => ({
        id: `run-${index + 1}`,
        time: new Date(START + hour * HOUR),
        index: index + 1,
        label: `T0 [${index + 1}]`,
      })),
    ])
    if (props.now !== undefined) {
      const now = new Date(START + props.now * HOUR)
      systemTimeAuthority.setFallbackRunningNow(now)
      const store = useSystemTimeStore()
      store.systemTime = now
      store.hasServerTime = true
    }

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
              containerType: 'size',
              '--canvas-fill': 'var(--ui-surface)',
            },
          },
          configs.value.map((config, key) => {
            const chart = {
              config,
              series: series.value,
              settings: settings.value,
              group,
              domain: domain.value,
              'onUpdate:domain': (value: [Date, Date] | undefined) =>
                (domain.value = value),
            }
            return h(
              TimeSeriesChartV5,
              {
                ...chart,
                key,
                loadStatus: loadStatus.value,
                imageActions: props.image,
                imageTitle: 'Made-up station',
                canMaximize: configs.value.length > 1,
                highlightTime: props.selected
                  ? new Date(props.selected)
                  : undefined,
                runMarks: runMarks.value,
              },
              props.brush
                ? {
                    brush: () =>
                      h(TimeSeriesChartBrushV5, {
                        ...chart,
                        fullDomain: period.value,
                      }),
                  }
                : undefined,
            )
          }),
        ),
      )
  },
})
