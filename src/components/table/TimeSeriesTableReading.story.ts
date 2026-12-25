import { defineComponent, h } from 'vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import { Series } from '@/lib/timeseries/timeSeries'
import { SeriesUrlRequest } from '@/lib/timeseries/timeSeriesResource'
import { defaultChartSettings } from '@/lib/topology/componentSettings/chartSettings'
import { useFewsPropertiesStore } from '@/stores/fewsProperties'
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
