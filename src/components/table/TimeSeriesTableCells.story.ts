import { defineComponent, h, onUnmounted, ref, type PropType } from 'vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import type { Series } from '@/lib/timeseries/timeSeries'
import { defaultChartSettings } from '@/lib/topology/componentSettings/chartSettings'
import { useSystemTimeStore } from '@/stores/systemTime'
import { systemTimeAuthority } from '@/services/system-time'
import { setDensitySetting } from '@/services/useDensity'
import TimeSeriesTable from './TimeSeriesTable.vue'
import {
  storyResource,
  storySeries,
  useStoryFlags,
} from './TimeSeriesTableReading.story'

// What a cell of the table can be, each kind next to the others: outside the
// range of its series, a gap, a run of flags, a comment, a change by a user
// and rows that are not loaded. All names and numbers are made up.

const hour = 60 * 60_000
/** The first row; the rows are an hour apart */
export const cellsStart = Date.UTC(2025, 2, 1, 0)
export const cellsRowCount = 72
/** T0 of the made-up run, at row 40; Now is twenty minutes later */
export const cellsT0 = cellsStart + 40 * hour
const now = cellsT0 + 20 * 60_000

type Event = Omit<SeriesData, 'x'>
/** The events of a series by row; a row without an entry has no event */
type Events = (row: number) => Event | undefined

const value = (row: number, base: number) =>
  Math.round((base + Math.sin(row / 5) * base * 0.1) * 100) / 100

const seriesEvents: Record<string, Events> = {
  // Stops at row 30; FEWS sends nothing after it. One doubtful value.
  level: (row) =>
    row <= 30
      ? { y: value(row, 2.3), flag: row === 12 ? '3' : '0' }
      : undefined,
  // Stops at T0; FEWS fills the later times with a flag and no value. A long
  // run of unreliable values, a comment and a value that a user changed.
  simulated: (row) => {
    if (row > 40) return { y: null, flag: '8' }
    if (row === 4) return { y: 111.8, flag: '0', comment: 'Checked by hand' }
    if (row === 6) return { y: 114, flag: '1', user: 'forecaster' }
    return { y: value(row, 118), flag: row >= 14 && row <= 37 ? '6' : '0' }
  },
  // Starts at T0: only its values
  forecast: (row) =>
    row >= 40 ? { y: value(row, 124), flag: '0' } : undefined,
  // Stops at row 44. Two times without a value between values, one of them
  // with a comment; a comment and a user after its last value.
  rain: (row) => {
    if (row === 20) return { y: null, flag: '6', comment: 'Gauge was blocked' }
    if (row === 21) return { y: null, flag: '6' }
    if (row === 50) return { y: null, flag: '8', comment: 'Station closed' }
    if (row === 52) return { y: null, flag: '8', user: 'forecaster' }
    if (row > 44) return { y: null, flag: '8' }
    return { y: Math.max(0, value(row, 0.6)), flag: row === 24 ? '14' : '0' }
  },
  // A value every three hours. The one of row 27 is missing: FEWS sends no
  // event for it. The other hours are not times of this series.
  tide: (row) =>
    row % 3 === 0 && row !== 27 ? { y: value(row, 1.1), flag: '0' } : undefined,
  // Every value is unreliable
  estimate: (row) =>
    row >= 8 && row <= 60 ? { y: value(row, 40), flag: '6' } : undefined,
  // Nothing at all
  temperature: () => undefined,
}

const names: Record<string, [name: string, unit: string, step?: number]> = {
  level: ['Level North', 'm', 1],
  simulated: ['Flow simulated', 'm³/s', 1],
  forecast: ['Flow forecast', 'm³/s', 1],
  rain: ['Rain East', 'mm', 1],
  tide: ['Tide West', 'm', 3],
  estimate: ['Flow estimate', 'm³/s', 1],
  temperature: ['Temperature East', '°C', 1],
}

function createSeries(firstRow: number, lastRow: number) {
  const series: Record<string, Series> = {}
  for (const [id, events] of Object.entries(seriesEvents)) {
    const data: SeriesData[] = []
    for (let row = firstRow; row <= lastRow; row++) {
      const event = events(row)
      if (event) data.push({ ...event, x: new Date(cellsStart + row * hour) })
    }
    const resource = storyResource(id, data)
    resource.header.unit = names[id][1]
    resource.header.timeStep = {
      unit: 'hour',
      multiplier: String(names[id][2] ?? 1),
    }
    series[id] = resource
  }
  return series
}

const colours = [
  '#1f3a93',
  '#8e44ad',
  '#c0392b',
  '#2980b9',
  '#27ae60',
  '#34495e',
]

/**
 * Seven series with every kind of cell. `loadMore` makes it a table that
 * loads more rows; `before` and `after` tell at which sides more can come.
 * The buttons do what happens to a table while it is used.
 */
export const SixCases = defineComponent({
  props: {
    sort: {
      type: String as PropType<'ascending' | 'descending'>,
      default: 'descending',
    },
    loadMore: { type: Boolean, default: false },
    before: { type: Boolean, default: true },
    after: { type: Boolean, default: true },
    /** The first and last row that are loaded */
    firstRow: { type: Number, default: 0 },
    lastRow: { type: Number, default: cellsRowCount - 1 },
    /** A time of FEWS on another day than T0, as ISO text */
    now: { type: String, default: '' },
    width: { type: String, default: '900px' },
    height: { type: String, default: '520px' },
  },
  setup(props) {
    useStoryFlags()
    const clock = new Date(props.now || now)
    systemTimeAuthority.setFallbackRunningNow(clock)
    const systemTime = useSystemTimeStore()
    systemTime.systemTime = clock
    systemTime.hasServerTime = true

    const config: ChartConfig = {
      id: 'cells',
      title: 'Cells',
      series: Object.entries(names).map(([id, [name, unit]], index) =>
        storySeries(id, name, unit, colours[index % colours.length]),
      ),
    }
    const firstRow = ref(props.firstRow)
    const resources = ref(createSeries(firstRow.value, props.lastRow))
    const canLoadMore = ref({ before: props.before, after: props.after })
    const isHidden = ref(false)
    const loadMoreCount = ref(0)
    let updates = 0

    // More rows before the first one, as loading more or a refresh brings
    function setFirstRow(row: number) {
      firstRow.value = row
      const next = createSeries(row, props.lastRow)
      for (const [id, resource] of Object.entries(next)) {
        resources.value[id].data = resource.data
        resources.value[id].lastUpdated = new Date(cellsStart + ++updates)
      }
    }

    const button = (id: string, text: string, onClick: () => void) =>
      h('button', { type: 'button', 'data-testid': id, onClick }, text)

    return () =>
      h('div', { style: { height: props.height, width: props.width } }, [
        h(
          'div',
          {
            'data-testid': 'table-panel',
            class: isHidden.value ? 'tw:hidden' : 'tw:contents',
          },
          h(TimeSeriesTable, {
            config,
            series: resources.value,
            settings: {
              ...defaultChartSettings.timeSeriesTable,
              sortDateTimeColumn: props.sort,
            },
            isLoading: false,
            allowLoadMore: props.loadMore,
            canLoadMore: canLoadMore.value,
            onLoadMoreData: () => loadMoreCount.value++,
            runs: [{ t0: new Date(cellsT0) }],
            style: { height: 'calc(100% - 28px)' },
          }),
        ),
        button('hide', 'Hide', () => (isHidden.value = true)),
        button('show', 'Show', () => (isHidden.value = false)),
        button('earlier-rows', 'Earlier rows', () =>
          setFirstRow(firstRow.value - 24),
        ),
        button('fewer-rows', 'Fewer rows', () =>
          setFirstRow(firstRow.value + 24),
        ),
        button('no-more-before', 'No more before', () => {
          canLoadMore.value = { ...canLoadMore.value, before: false }
        }),
        button('no-more-after', 'No more after', () => {
          canLoadMore.value = { ...canLoadMore.value, after: false }
        }),
        button('touch', 'Touch density', () => setDensitySetting('touch')),
        button('compact', 'Compact density', () =>
          setDensitySetting('compact'),
        ),
        h('output', { 'data-testid': 'load-more-count' }, loadMoreCount.value),
      ])
  },
})

/**
 * `count` series with short names, as narrow as their numbers, or with
 * `longNames` wider than them. Of every six the second is all unreliable,
 * the fourth has a run of doubtful values and the fifth, next to it, a run
 * of unreliable ones: how a mark stands between its own numbers and those
 * of the column on its left.
 */
export const FlagColumns = defineComponent({
  props: {
    count: { type: Number, default: 6 },
    density: {
      type: String as PropType<'compact' | 'comfortable'>,
      default: 'compact',
    },
    longNames: { type: Boolean, default: false },
    /** The fifth series has 5.10 and 1234.50 in its run of flags */
    mixedLengths: { type: Boolean, default: false },
    width: { type: String, default: '100%' },
  },
  setup(props) {
    useStoryFlags()
    setDensitySetting(props.density)
    onUnmounted(() => setDensitySetting('auto'))
    const flagOf = (column: number, row: number) => {
      if (column % 6 === 1) return '6'
      if (column % 6 === 3 && row >= 3 && row <= 8) return '3'
      if (column % 6 === 4 && row >= 5 && row <= 9) return '6'
      return '0'
    }
    const valueOf = (column: number, row: number) => {
      if (props.mixedLengths && column === 4) {
        if (row === 6) return 5.1
        if (row === 7) return 1234.5
      }
      return Math.round((1 + column / 10 + row / 100) * 100) / 100
    }
    const ids = Array.from({ length: props.count }, (_, index) => `s${index}`)
    const config: ChartConfig = {
      id: 'flag-columns',
      title: 'Flag columns',
      series: ids.map((id, index) =>
        storySeries(
          id,
          props.longNames ? `${index + 1} Northern station` : `S${index + 1}`,
          'm',
          colours[index % colours.length],
        ),
      ),
    }
    const series: Record<string, Series> = {}
    ids.forEach((id, column) => {
      series[id] = storyResource(
        id,
        Array.from({ length: 48 }, (_, row) => ({
          x: new Date(cellsStart + row * hour),
          y: valueOf(column, row),
          flag: flagOf(column, row),
        })),
      )
      series[id].header.unit = 'm'
    })
    return () =>
      h('div', { style: { height: '420px', width: props.width } }, [
        h(TimeSeriesTable, {
          config,
          series,
          settings: {
            ...defaultChartSettings.timeSeriesTable,
            sortDateTimeColumn: 'ascending',
          },
          isLoading: false,
          style: { height: '100%' },
        }),
      ])
  },
})
