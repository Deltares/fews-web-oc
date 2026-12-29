import {
  computed,
  defineComponent,
  h,
  onUnmounted,
  ref,
  watchEffect,
} from 'vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import RunMark from '@/components/timeseries/RunMark.vue'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { createChartHandlersGroup } from '@/services/useChartHandlers'
import { useRunStyles } from '@/services/useRunStyles'
import { setThemeSetting } from '@/services/useTheme'
import { systemTimeAuthority } from '@/services/system-time'
import { useShownRunsStore } from '@/stores/shownRuns'
import { useSystemTimeStore } from '@/stores/systemTime'
import TimeSeriesChartV5 from './TimeSeriesChartV5.vue'

const HOUR = 3_600_000
/** T0 of the first run */
const T0 = Date.UTC(2026, 11, 28, 12)
const START = T0 - 72 * HOUR
const END = T0 + 72 * HOUR

const RUN_COLORS = ['#1565c0', '#e65100', '#2e7d32', '#8e24aa', '#00838f']
const SERIES_COLORS = ['#1565c0', '#8e24aa']

function toSeries(
  place: string,
  hours: [number, number],
  value: Wave,
  step = 1,
) {
  const series = new Series(new SeriesUrlRequest('story', '/series'))
  series.header = {
    unit: 'm³/s',
    identity: JSON.stringify(['instantaneous', 'model', 'north', place, []]),
  }
  const [from, to] = hours
  const length = Math.floor((to - from) / step) + 1
  series.data = Array.from({ length }, (_, index) => {
    const hour = from + index * step
    return { x: new Date(T0 + hour * HOUR), y: value(hour), flag: '0' }
  })
  return series
}

type Wave = (hour: number) => number

/** Rises to a peak, that is lower and later for each older run */
const peak =
  (run: number, offset: number): Wave =>
  (hour) =>
    1 +
    offset +
    (3.4 - 0.25 * run) * Math.exp(-(((hour - 40 - 3 * run) / 14) ** 2))

const toStyle = (type: string, color: string, isDashed: boolean) => ({
  stroke: color,
  fill: type === 'bar' ? color : 'none',
  ...(isDashed ? { 'stroke-dasharray': '5 5' } : {}),
})

interface Forecast {
  place: string
  hours: [number, number]
  value: Wave
  step: number
}

/** One line, or the members of an ensemble around it */
function addForecast(
  all: Record<string, Series>,
  key: string,
  { place, hours, value, step }: Forecast,
  members: number,
) {
  if (members === 0) all[key] = toSeries(place, hours, value, step)
  for (let member = 0; member < members; member++) {
    const part = members === 1 ? 0 : member / (members - 1) - 0.5
    const wave: Wave = (hour) => 1 + (value(hour) - 1) * (1 + part / 3)
    const series = toSeries(place, hours, wave, step)
    series.ensemble = { requestKey: key, memberId: `${member}` }
    all[`${key}[made-up:${member}]`] = series
  }
}

/** A line without a run, close to that of the first run */
const MEASURED: ChartSeries = {
  id: 'measured',
  name: 'Measured',
  type: 'line',
  dataResources: ['measured'],
  options: { x: { key: 'x', axisIndex: 0 }, y: { key: 'y', axisIndex: 0 } },
  unit: 'm³/s',
  style: toStyle('line', '#546e7a', false),
  visibleInLegend: true,
  visibleInPlot: true,
  visibleInTable: true,
}

const toLevel = (value: number) => ({
  id: 'level',
  x1: new Date(START),
  x2: new Date(END),
  value,
  description: 'High',
  yAxisIndex: 0,
  color: '#c62828',
})

/** A chart of a display with several runs of one model */
export const Runs = defineComponent({
  props: {
    ...frameProps,
    runs: { type: Number, default: 3 },
    /** Hours between two runs */
    apart: { type: Number, default: 12 },
    /** Of each run, so with 2 the lines keep the colors of their series */
    lines: { type: Number, default: 1 },
    type: { type: String, default: 'line' },
    /** The last run is a what-if run with the T0 of the first */
    whatIf: { type: Boolean, default: false },
    /** FEWS has a dash for the forecast of each run */
    dashed: { type: Boolean, default: false },
    /** The names have no number of the run */
    unnumbered: { type: Boolean, default: false },
    /** All runs have the same values at their end */
    sameEnd: { type: Boolean, default: false },
    /** Of each forecast, which is an ensemble then */
    members: { type: Number, default: 0 },
    /** A line of measurements just below that of the first run */
    measured: { type: Boolean, default: false },
    /** Those are dots, as FEWS has them without a line */
    dots: { type: Boolean, default: false },
    /** The value of a threshold */
    level: { type: Number, default: undefined },
    placement: { type: String, default: 'above chart' },
    width: { type: String, default: '900px' },
    height: { type: String, default: '380px' },
    /** The first and last hour after T0 that are shown */
    zoom: { type: Array as unknown as () => [number, number], default: null },
  },
  setup(props) {
    watchEffect(() => {
      setThemeSetting(props.theme === 'dark' ? 'dark' : 'light')
    })
    onUnmounted(() => setThemeSetting('auto'))

    const now = new Date(T0 + 9 * HOUR)
    systemTimeAuthority.setFallbackRunningNow(now)
    const systemTimeStore = useSystemTimeStore()
    systemTimeStore.systemTime = now
    systemTimeStore.hasServerTime = true

    const isLast = (index: number) => index === props.runs - 1
    const runs = computed(() =>
      Array.from({ length: props.runs }, (_, index): DisplayRun => {
        const isWhatIf = props.whatIf && isLast(index)
        return {
          key: `run-${index + 1}`,
          taskRunId: `run-${index + 1}`,
          index: props.unnumbered ? undefined : index + 1,
          name: 'Example river model',
          workflowId: 'river',
          isCurrent: index === 0,
          isWhatIf,
          t0: new Date(T0 - (isWhatIf ? 0 : index * props.apart * HOUR)),
        }
      }),
    )
    const resources = computed(() => {
      const all: Record<string, Series> = {}
      for (const [index, { t0 }] of runs.value.entries()) {
        const first = Math.round((t0.getTime() - T0) / HOUR)
        for (let line = 0; line < props.lines; line++) {
          const wave = props.sameEnd ? peak(0, line) : peak(index, line * 1.2)
          const isBar = props.type === 'bar'
          const last = isBar ? 54 : 66 - 2 * index
          const value: Wave = (hour) =>
            isBar ? wave(hour + 10) - 1 : wave(hour)
          const step = isBar ? 6 : 1
          const place = `place-${line}`
          const id = `${index}-${line}`
          all[`h${id}`] = toSeries(place, [-72, first], value, step)
          const hours: [number, number] = [first, last]
          addForecast(
            all,
            `f${id}`,
            { place, hours, value, step },
            props.members,
          )
        }
      }
      if (props.measured)
        all.measured = toSeries('place-0', [-72, 72], peak(0, -0.1))
      return all
    })
    const chart = computed((): ChartConfig => {
      const { type } = props
      const series = runs.value.flatMap(({ taskRunId }, index) =>
        Array.from({ length: props.lines }, (_, line) =>
          ['Hindcast', 'Forecast'].map((part): ChartSeries => {
            const id = `${part[0].toLowerCase()}${index}-${line}`
            const own = SERIES_COLORS[line]
            const isDashed = props.dashed && part === 'Forecast'
            const place = props.lines > 1 ? ['North ', 'South '][line] : ''
            const number = props.unnumbered ? '' : `[${index + 1}] `
            return {
              id,
              name: `${place}${number}${part}`,
              type: type as 'line' | 'bar',
              dataResources: [id],
              options: {
                x: { key: 'x', axisIndex: 0 },
                y: { key: 'y', axisIndex: 0 },
              },
              unit: 'm³/s',
              taskRunId,
              style: toStyle(
                type,
                index === 0 ? own : RUN_COLORS[index % 5],
                isDashed,
              ),
              ownStyle:
                index === 0
                  ? undefined
                  : { style: toStyle(type, own, isDashed) },
              visibleInLegend: true,
              visibleInPlot: true,
              visibleInTable: true,
            }
          }),
        ).flat(),
      )
      if (props.measured)
        series.push({ ...MEASURED, type: props.dots ? 'marker' : 'line' })
      if (props.level !== undefined)
        series[0].thresholds = [toLevel(props.level)]
      return {
        id: 'runs',
        title: '',
        xAxis: [{ kind: 'time', domain: [new Date(START), new Date(END)] }],
        yAxis: [{ kind: 'value', label: 'Discharge', unit: 'm³/s' }],
        series,
      }
    })

    const forecastLegend = computed(() =>
      runs.value.map(({ index }) => `Example: [${index}]`).join('\n'),
    )
    const { charts } = useRunStyles({
      enabled: true,
      charts: () => [chart.value],
      runs,
      forecastLegend: () =>
        props.unnumbered ? undefined : forecastLegend.value,
      series: resources,
    })
    // As `useDisplayRuns` does for a display with several runs
    const shownRuns = useShownRunsStore()
    watchEffect(() => {
      const isSeveral = runs.value.length > 1
      const numbers = isSeveral ? runs.value : []
      shownRuns.setRuns(
        'story',
        numbers.flatMap(({ taskRunId, index }) =>
          taskRunId && index ? [[taskRunId, index]] : [],
        ),
      )
    })
    const group = createChartHandlersGroup()
    const domain = ref<[Date, Date]>()
    return () => {
      const settings = getDefaultSettings().charts.timeSeriesChart
      settings.legend.placement =
        props.placement as typeof settings.legend.placement
      if (props.zoom) {
        const [from, to] = props.zoom
        domain.value = [new Date(T0 + from * HOUR), new Date(T0 + to * HOUR)]
      }
      return frame(props as FrameProps, () => [
        h(
          'div',
          {
            style: {
              display: 'flex',
              height: props.height,
              width: props.width,
            },
          },
          h(TimeSeriesChartV5, {
            config: charts.value[0],
            series: resources.value,
            group,
            settings,
            domain: domain.value,
            forecastLegend: forecastLegend.value,
            imageActions: true,
            imageRuns: runs.value,
            runMarks: runs.value.map(({ key, t0, index }) => ({
              id: key,
              time: t0,
              index,
              label:
                runs.value.length > 1 && index !== undefined
                  ? `T0 [${index}]`
                  : 'T0',
            })),
          }),
        ),
        h(
          'div',
          { style: { display: 'flex', gap: '12px', padding: '4px 8px' } },
          runs.value.map(({ taskRunId }) =>
            h(RunMark, { taskRunId: taskRunId! }),
          ),
        ),
      ])
    }
  },
})
