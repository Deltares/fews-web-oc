import { computed, defineComponent, h, onUnmounted, watchEffect } from 'vue'
import TimeSeriesChartV5 from './TimeSeriesChartV5.vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartRunMark } from '@/lib/charts/types/TimeSeriesChartProps'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import { createChartHandlersGroup } from '@/services/useChartHandlers'
import { setThemeSetting } from '@/services/useTheme'
import { systemTimeAuthority } from '@/services/system-time'
import { useSystemTimeStore } from '@/stores/systemTime'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'

const HOUR = 3_600_000
const START = Date.UTC(2026, 11, 22)
const T0 = Date.UTC(2026, 11, 24)

function series(from: number, hours: number, phase: number) {
  const resource = new Series(new SeriesUrlRequest('story', '/series'))
  resource.data = Array.from({ length: hours }, (_, hour) => ({
    x: new Date(from + hour * HOUR),
    y: Math.sin((hour + phase) / 2) + 0.5,
    flag: '0',
  }))
  return resource
}

function chartSeries(id: string, name: string, stroke: string) {
  return {
    id,
    name,
    type: 'line' as const,
    dataResources: [id],
    options: {
      x: { key: 'x', axisIndex: 0 },
      y: { key: 'y', axisIndex: 0 },
    },
    unit: 'm',
    style: { stroke },
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
  }
}

/** T0 of the shown runs, marked in a v5 chart */
export const Marks = defineComponent({
  props: {
    ...frameProps,
    runs: { type: Number, default: 1 },
    /** The second run is an hour before the first: their labels touch */
    close: { type: Boolean, default: false },
    verticalProfile: { type: Boolean, default: false },
    width: { type: String, default: '780px' },
    height: { type: String, default: '420px' },
    legend: { type: String, default: undefined },
    /** The series in the legend; more make it a button when it is on the plot */
    seriesCount: { type: Number, default: 2 },
    /** Hours from the start of the period to T0 */
    t0Hours: { type: Number, default: 48 },
    /** The selected time in hours after T0 */
    selectedHours: { type: Number, default: undefined },
    /** Hours between the two runs */
    apart: { type: Number, default: 18 },
    /** FEWS time in hours after T0; without it there is no Now line */
    nowHours: { type: Number, default: undefined },
  },
  setup(props) {
    watchEffect(() => {
      setThemeSetting(props.theme === 'dark' ? 'dark' : 'light')
    })
    onUnmounted(() => setThemeSetting('auto'))

    const systemTimeStore = useSystemTimeStore()
    watchEffect(() => {
      if (props.nowHours === undefined) return
      const now = new Date(T0 + props.nowHours * HOUR)
      systemTimeAuthority.setFallbackRunningNow(now)
      systemTimeStore.systemTime = now
      systemTimeStore.hasServerTime = true
    })

    const group = createChartHandlersGroup()
    const settings = getDefaultSettings().charts.timeSeriesChart
    if (props.legend) {
      settings.legend.placement =
        props.legend as typeof settings.legend.placement
    }
    const extra = Array.from(
      { length: props.seriesCount - 2 },
      (_, index) => `Level station ${index + 3}`,
    )
    const createConfig = (): ChartConfig => ({
      id: 'levels',
      title: '',
      xAxis: [
        {
          kind: 'time',
          domain: [
            new Date(T0 - props.t0Hours * HOUR),
            new Date(T0 + (96 - props.t0Hours) * HOUR),
          ],
        },
      ],
      yAxis: [{ kind: 'value', label: 'Water level', unit: 'm' }],
      series: [
        chartSeries('hindcast', 'Level [1] Hindcast', 'steelblue'),
        chartSeries('forecast', 'Level [1] Forecast', 'mediumpurple'),
        ...extra.map((name) => chartSeries(name, name, 'gray')),
      ],
    })
    const config = computed(createConfig)
    const resources = {
      hindcast: series(START, 49, 0),
      forecast: series(T0, 60, 48),
      ...Object.fromEntries(
        extra.map((name, index) => [name, series(START, 96, index)]),
      ),
    }
    return () => {
      const runMarks: ChartRunMark[] = [
        {
          id: 'run-1',
          index: 1,
          time: new Date(T0),
          label: props.nowHours === undefined ? 'T0' : 'T0 [1]',
        },
        {
          id: 'run-2',
          index: 2,
          time: new Date(T0 - (props.close ? 1 : props.apart) * HOUR),
          label: 'T0 [2]',
        },
        // Outside the period: not drawn
        { id: 'run-3', time: new Date(START - 24 * HOUR), label: 'T0 [3]' },
      ].slice(0, props.runs)
      return frame(props as FrameProps, () =>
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
            config: config.value,
            series: resources,
            group,
            settings,
            verticalProfile: props.verticalProfile,
            runMarks,
            highlightTime:
              props.selectedHours === undefined
                ? undefined
                : new Date(T0 + props.selectedHours * HOUR),
            forecastLegend:
              '[1] Coastal model · T0 24 Dec 2026, 01:00 CET · Current',
          }),
        ),
      )
    }
  },
})
