import { defineComponent, h, ref, type PropType } from 'vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import { defaultChartSettings } from '@/lib/topology/componentSettings/chartSettings'
import { useFewsPropertiesStore } from '@/stores/fewsProperties'
import { useSystemTimeStore } from '@/stores/systemTime'
import { systemTimeAuthority } from '@/services/system-time'
import TimeSeriesTable from './TimeSeriesTable.vue'

// Stories for reading the table: values, flags and missing values. All names
// and numbers are made up.

const start = new Date('2025-03-01T00:00:00.000Z')
const tenMinutes = 10 * 60_000

export function useStoryFlags() {
  const store = useFewsPropertiesStore()
  store.flags = [
    { flag: '0', source: 'ORIGINAL', quality: 'RELIABLE', name: 'Original' },
    { flag: '1', source: 'CORRECTED', quality: 'RELIABLE', name: 'Corrected' },
    { flag: '3', source: 'ORIGINAL', quality: 'DOUBTFUL', name: 'Doubtful' },
    { flag: '6', source: 'ORIGINAL', quality: 'UNRELIABLE', name: 'Missing' },
    { flag: '7', source: 'CORRECTED', quality: 'UNRELIABLE', name: 'Deleted' },
    {
      flag: '14',
      source: 'ORIGINAL',
      quality: 'RELIABLE',
      name: 'Accumulation reset',
    },
  ]
  store.flagSources = [{ id: 'MAN', name: 'Manual' }]
}

export function storySeries(
  id: string,
  name: string,
  unit: string,
  stroke = '#1f77b4',
): ChartSeries {
  return {
    id,
    dataResources: [id],
    name,
    type: 'line',
    unit,
    options: {
      x: { key: 'x', axisIndex: 0 },
      y: { key: 'y', axisIndex: 0 },
    },
    style: { stroke },
    visibleInLegend: true,
    visibleInPlot: true,
    visibleInTable: true,
  }
}

export function storyResource(id: string, events: SeriesData[]): Series {
  const series = new Series(new SeriesUrlRequest('story', id))
  series.data = events
  series.lastUpdated = start
  return series
}

const qualityEvents: Omit<SeriesData, 'x'>[] = [
  { y: 6.42, flag: '0' },
  { y: 6.51, flag: '3' },
  { y: 9.87, flag: '6' },
  { y: null, flag: '6' },
  { y: null, flag: '7', user: 'forecaster' },
  { y: null, flag: '6', comment: 'Sensor was replaced' },
  { y: 0.2, flag: '14' },
  { y: 6.4, flag: '1', comment: 'Checked by hand', flagSource: 'MAN' },
]

/** Every kind of cell once: reliable, doubtful, unreliable, without a value */
export const QualityFlags = defineComponent({
  setup() {
    useStoryFlags()
    const config: ChartConfig = {
      id: 'quality-flags',
      title: 'Quality flags',
      series: [storySeries('level', 'Water level Station A', 'm')],
    }
    const series = {
      level: storyResource(
        'level',
        qualityEvents.map((event, row) => ({
          ...event,
          x: new Date(start.getTime() + row * tenMinutes),
        })),
      ),
    }
    return () =>
      h('div', { style: { height: '400px', width: '420px' } }, [
        h(TimeSeriesTable, {
          config,
          series,
          settings: {
            ...defaultChartSettings.timeSeriesTable,
            sortDateTimeColumn: 'ascending',
          },
          isLoading: false,
        }),
      ])
  },
})

const hour = 60 * 60_000
const day = 24 * hour
/** T0 of the made-up run: three days and 13 hours after the first row */
export const storyT0 = new Date(start.getTime() + 3 * day + 13 * hour)
/** 24 hours and 18 minutes after T0, between two rows */
export const storyNow = new Date(storyT0.getTime() + day + 18 * 60_000)

const colours = [
  '#1f3a93',
  '#8e44ad',
  '#c0392b',
  '#2980b9',
  '#27ae60',
  '#34495e',
]
const parameters = [
  { name: 'Turbidity Main Channel', unit: 'NTU', base: 7 },
  { name: 'Oxygen Main Channel', unit: 'mg/l', base: 4 },
]
const stations = ['Alpha', 'Beta', 'Gamma']

/** A made-up value with at most three decimals; the last one is often 0 */
function storyValue(row: number, column: number, base: number) {
  const wave = Math.sin(row / 23 + column) * 2 + Math.sin(row / 7) * 0.4
  return Math.round((base + column * 0.7 + wave) * 1000) / 1000
}

/**
 * Rows every ten minutes for eight days. A hindcast has values up to T0, a
 * forecast from T0 for two days; all other times have no value and the flag
 * FEWS gives those.
 */
function forecastTable(rowCount: number) {
  const config: ChartConfig = { id: 'forecast', title: 'Forecast', series: [] }
  const series: Record<string, Series> = {}
  parameters.forEach((parameter, parameterIndex) => {
    for (const kind of ['Forecast', 'Hindcast'] as const) {
      stations.forEach((station, stationIndex) => {
        const column = parameterIndex * 6 + stationIndex
        const id = `${parameter.unit}-${station}-${kind}`.toLowerCase()
        config.series.push(
          storySeries(
            id,
            `${parameter.name} ${station} [1] ${kind}`,
            parameter.unit,
            colours[(kind === 'Forecast' ? 0 : 3) + stationIndex],
          ),
        )
        const events: SeriesData[] = []
        for (let row = 0; row < rowCount; row++) {
          const time = start.getTime() + row * tenMinutes
          const hasValue =
            kind === 'Hindcast'
              ? time <= storyT0.getTime()
              : time >= storyT0.getTime() && time <= storyT0.getTime() + 2 * day
          events.push({
            x: new Date(time),
            y: hasValue ? storyValue(row, column, parameter.base) : null,
            flag: hasValue ? '0' : '6',
          })
        }
        series[id] = storyResource(id, events)
      })
    }
  })
  return { config, series }
}

/**
 * A forecast with its hindcast: twelve series in two groups. The props pick
 * what the table gets, so one story covers the ways it opens.
 */
export const Forecast = defineComponent({
  props: {
    sort: {
      type: String as PropType<'ascending' | 'descending'>,
      default: 'descending',
    },
    /** ISO time; 'none' for a clock outside the rows */
    now: { type: String, default: storyNow.toISOString() },
    /** ISO time of the selected date */
    selected: { type: String, default: '' },
    /** T0 of the runs, ISO times; none hides the T0 line */
    t0s: {
      type: Array as PropType<string[]>,
      default: () => [storyT0.toISOString()],
    },
    rows: { type: Number, default: 1152 },
    width: { type: String, default: '100%' },
    height: { type: String, default: '600px' },
  },
  setup(props) {
    useStoryFlags()
    // The clock of the story, as the stories of the chart set it
    const now =
      props.now === 'none'
        ? new Date('2031-01-01T00:00:00Z')
        : new Date(props.now)
    systemTimeAuthority.setFallbackRunningNow(now)
    useSystemTimeStore().systemTime = now
    const { config, series } = forecastTable(props.rows)
    const resources = ref(series)
    const selectedDate = ref(
      props.selected ? new Date(props.selected) : undefined,
    )
    const refreshCount = ref(0)

    // Like a refresh of the display: the same data with a new update time
    function refresh() {
      refreshCount.value++
      for (const resource of Object.values(resources.value)) {
        resource.lastUpdated = new Date(start.getTime() + refreshCount.value)
      }
    }

    return () =>
      h('div', { style: { height: props.height, width: props.width } }, [
        h(TimeSeriesTable, {
          config,
          series: resources.value,
          settings: {
            ...defaultChartSettings.timeSeriesTable,
            sortDateTimeColumn: props.sort,
          },
          isLoading: false,
          selectedDate: selectedDate.value,
          runs: props.t0s.map((t0) => ({ t0: new Date(t0) })),
          style: { height: 'calc(100% - 28px)' },
        }),
        h(
          'button',
          { type: 'button', 'data-testid': 'refresh', onClick: refresh },
          'Refresh',
        ),
        h(
          'button',
          {
            type: 'button',
            'data-testid': 'select-t0',
            onClick: () => (selectedDate.value = storyT0),
          },
          'Select T0',
        ),
        h('output', { 'data-testid': 'refresh-count' }, refreshCount.value),
      ])
  },
})
