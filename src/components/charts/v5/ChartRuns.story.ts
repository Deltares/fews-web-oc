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

const RUN_COLORS = ['#1565c0', '#e65100', '#2e7d32', '#8e24aa', '#00838f']
const SERIES_COLORS = ['#1565c0', '#8e24aa']
/** As FEWS numbers them, over the series of all runs */
const FEWS_COLORS = [
  '#1e88e5',
  '#9c27b0',
  '#d81b60',
  '#00838f',
  '#558b2f',
  '#9c27b0',
]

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

const toLevel = (value: number, hours: number) => ({
  id: 'level',
  x1: new Date(T0 - hours * HOUR),
  x2: new Date(T0 + hours * HOUR),
  value,
  description: 'High',
  yAxisIndex: 0,
  color: '#c62828',
})

/** Showers, that are later and less for each older run */
const rain =
  (run: number, line: number): Wave =>
  (hour) => {
    const shower = Math.max(0, Math.sin((hour - 2 * run - 4 * line) / 9)) ** 4
    const change = 0.75 + 0.25 * Math.sin(hour * 1.7 + run)
    return (4 - 0.5 * run - line) * shower * change
  }

/** Also a small peak before T0, a bit higher in an older run */
const withPast =
  (wave: Wave, run: number): Wave =>
  (hour) =>
    wave(hour) + (1 + 0.15 * run) * Math.exp(-(((hour + 48) / 9) ** 2))

interface WaveOptions {
  type: string
  sameEnd: boolean
  higher: boolean
  history: boolean
}

function getWave(
  { type, sameEnd, higher, history }: WaveOptions,
  index: number,
  line: number,
): Wave {
  const run = sameEnd ? 0 : index
  if (type === 'bar') return rain(higher ? -run : run, line)
  const wave = peak(run, sameEnd ? line : line * 1.2)
  return history ? withPast(wave, run) : wave
}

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
    /** Hours between two bars */
    step: { type: Number, default: 6 },
    /** The period before and after T0 */
    hours: { type: Number, default: 72 },
    /** The last run is a what-if run with the T0 of the first */
    whatIf: { type: Boolean, default: false },
    /** FEWS has a dash for the forecast of each run */
    dashed: { type: Boolean, default: false },
    /** The names have no number of the run */
    unnumbered: { type: Boolean, default: false },
    /** All runs have the same values, at least at their end */
    sameEnd: { type: Boolean, default: false },
    /** Of each forecast, which is an ensemble then */
    members: { type: Number, default: 0 },
    /** A line of measurements just below that of the first run */
    measured: { type: Boolean, default: false },
    /** Those are dots, as FEWS has them without a line */
    dots: { type: Boolean, default: false },
    /** The value of a threshold */
    level: { type: Number, default: undefined },
    /** An older run has higher bars than the first one, not lower */
    higher: { type: Boolean, default: false },
    /** What a hindcast is of the forecast, also at the T0 that both have */
    hindcastPart: { type: Number, default: 1 },
    /** The forecasts also have the values before T0 */
    history: { type: Boolean, default: false },
    /** Each series has the next color of FEWS, the forecasts first */
    fewsColors: { type: Boolean, default: false },
    /** The series that are loaded, as "h0-0"; all of them without */
    loaded: { type: Array as unknown as () => string[], default: undefined },
    /** All runs have the color of the first one */
    sameColor: { type: Boolean, default: false },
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
        const isBar = props.type === 'bar'
        const last = props.hours - (isBar ? 0 : 6 + 2 * index)
        const step = isBar ? props.step : 1
        for (let line = 0; line < props.lines; line++) {
          const value = getWave(props, index, line)
          const place = `place-${line}`
          const id = `${index}-${line}`
          const before: Wave = (hour) => value(hour) * props.hindcastPart
          all[`h${id}`] = toSeries(place, [-props.hours, first], before, step)
          const start = props.history ? -props.hours : first
          const hours: [number, number] = [start, last]
          addForecast(
            all,
            `f${id}`,
            { place, hours, value, step },
            props.members,
          )
        }
      }
      if (props.measured)
        all.measured = toSeries(
          'place-0',
          [-props.hours, props.hours],
          peak(0, -0.1),
        )
      const { loaded } = props
      if (!loaded) return all
      return Object.fromEntries(
        Object.entries(all).filter(([key]) => loaded.includes(key)),
      )
    })
    const getColor = (index: number, line: number) =>
      index === 0 || props.sameColor
        ? SERIES_COLORS[line]
        : RUN_COLORS[index % 5]
    const chart = computed((): ChartConfig => {
      const { type } = props
      const series = runs.value.flatMap(({ taskRunId }, index) =>
        Array.from({ length: props.lines }, (_, line) =>
          ['Hindcast', 'Forecast'].map((part): ChartSeries => {
            const id = `${part[0].toLowerCase()}${index}-${line}`
            const fewsIndex = index + (part === 'Hindcast' ? props.runs : 0)
            const own = props.fewsColors
              ? FEWS_COLORS[fewsIndex % 6]
              : SERIES_COLORS[line]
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
                props.fewsColors && index === 0 ? own : getColor(index, line),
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
        series[0].thresholds = [toLevel(props.level, props.hours)]
      return {
        id: 'runs',
        title: '',
        xAxis: [
          {
            kind: 'time',
            domain: [
              new Date(T0 - props.hours * HOUR),
              new Date(T0 + props.hours * HOUR),
            ],
          },
        ],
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
          runs.value.map(({ taskRunId }, index) =>
            h(RunMark, {
              taskRunId: taskRunId!,
              color: props.fewsColors && index ? RUN_COLORS[index] : undefined,
            }),
          ),
        ),
      ])
    }
  },
})
