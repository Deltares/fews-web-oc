import { defineComponent, h, ref, type PropType } from 'vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import type { Series } from '@/lib/timeseries/timeSeries'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { defaultChartSettings } from '@/lib/topology/componentSettings/chartSettings'
import TimeSeriesTable from './TimeSeriesTable.vue'
import {
  storyResource,
  storySeries,
  useStoryFlags,
} from './TimeSeriesTableReading.story'

// Stories for the columns of the table: names that are grouped or not, and
// values with different decimals. All names and numbers are made up.

const start = new Date('2025-03-01T00:00:00.000Z')
const tenMinutes = 10 * 60_000

function events(values: (number | null)[]): SeriesData[] {
  return values.map((y, row) => ({
    x: new Date(start.getTime() + row * tenMinutes),
    y,
    flag: y === null ? '6' : '0',
  }))
}

interface StoryColumn {
  id: string
  name: string
  unit: string
  values: (number | null)[]
  /** The name in the header of the time series, as FEWS gives it */
  headerName?: string
}

const longName =
  'Water temperature at the measuring bridge of the eastern side channel behind the old lock'

const mixedColumns: StoryColumn[] = [
  // A group: the shared part and the unit are above the two columns
  {
    id: 'upstream',
    name: 'Discharge River North Upstream',
    unit: 'm3/s',
    values: [12, 12.5, 12.25, 1234.125, null, -0.5],
  },
  {
    id: 'downstream',
    name: 'Discharge River North Downstream',
    unit: 'm3/s',
    // Noise of a calculation and exponent notation are shown as they are
    values: [3, 0.1 + 0.2, 1e-7, 2.5, 1.5e21, null],
  },
  // Alone: another unit, so the full name with its unit
  {
    id: 'level',
    name: 'Discharge River North Level',
    unit: 'm',
    values: [1.2, 1.25, 1.3, 1, 0.95, 1.05],
  },
  // No unit and no name: optional in a configuration
  { id: 'rain', name: 'Rainfall', unit: '', values: [0, 0, 2, 4, 0, 1] },
  { id: 'nameless', name: '', unit: '', values: [1, 2, 3, 4, 5, 6] },
  // No legend text: called after the header of its time series
  {
    id: 'evaporation',
    name: '',
    unit: '',
    values: [1, 2, 3, 4, 5, 6],
    headerName: 'Evaporation',
  },
  // Long names: the group is cut off, its unit and the columns are not
  {
    id: 'lower',
    name: `${longName} lower sensor`,
    unit: '°C',
    values: [8.1, 8.2, 8.25, 8.3, 8.2, 8.1],
  },
  {
    id: 'upper',
    name: `${longName} upper sensor`,
    unit: '°C',
    values: [9.1, 9.2, 9.3, 9.35, 9.2, 9.1],
  },
]

const manyColumns: StoryColumn[] = Array.from({ length: 40 }, (_, index) => ({
  id: `station-${index + 1}`,
  name: `Level Station ${String(index + 1).padStart(2, '0')}`,
  unit: 'm',
  values: [1 + index / 10, 2, 3.25],
}))

const emptyColumns: StoryColumn[] = [
  { id: 'a', name: 'Level Station North', unit: 'm', values: [] },
  { id: 'b', name: 'Level Station South', unit: 'm', values: [] },
]

// Groups of two narrow columns whose names differ at the end only
const similarColumns: StoryColumn[] = ['North', 'South'].flatMap((place) =>
  ['Surface', 'Bottom'].map((depth) => ({
    id: `${place}-${depth}`.toLowerCase(),
    name: `Chlorophyll-a Middle Channel ${place} ${depth}`,
    unit: 'mg/l',
    values: [1.2, 1.25, 1.3],
  })),
)

// The same remark in all names of a group
const remarkColumns: StoryColumn[] = ['North', 'South'].map((place) => ({
  id: place.toLowerCase(),
  name: `Level [1] ${place}`,
  unit: 'm',
  values: [1.2, 1.25, 1.3],
}))

// A header of four lines, two of the name and two notes, beside a short one
const tallColumns: StoryColumn[] = [
  {
    id: 'tall',
    name: 'Water level measured upstream of the old weir',
    unit: 'm',
    values: [null, 1.2, 1.25, 1.3, null, null],
  },
  { id: 'short', name: 'Q', unit: 'm3/s', values: [1, 2, 3, 4, 5, 6] },
]

const kinds = {
  tall: tallColumns,
  mixed: mixedColumns,
  many: manyColumns,
  empty: emptyColumns,
  similar: similarColumns,
  remarks: remarkColumns,
}

function createSeries(columns: StoryColumn[], whole = false) {
  const series: Record<string, Series> = {}
  for (const column of columns) {
    const values = whole
      ? column.values.map((value) => (value === null ? null : 7))
      : column.values
    series[column.id] = storyResource(column.id, events(values))
    if (column.headerName) series[column.id].header.name = column.headerName
  }
  return series
}

/**
 * Columns with and without a group. `Whole numbers` replaces every value
 * with one without decimals, as a refresh with other data would.
 */
export const Columns = defineComponent({
  props: {
    kind: {
      type: String as PropType<keyof typeof kinds>,
      default: 'mixed',
    },
    width: { type: String, default: '100%' },
    /** Instead of a kind: groups with these names, each with `columnNames` */
    groupNames: { type: Array as PropType<string[]>, default: undefined },
    columnNames: {
      type: Array as PropType<string[]>,
      default: () => ['Q1', 'Q2'],
    },
    /** The series can be edited: buttons in the header */
    editable: { type: Boolean, default: false },
    /** 'compact', 'comfortable' or 'touch'; empty for that of the page */
    density: { type: String, default: '' },
    locale: { type: String, default: 'en-GB' },
  },
  setup(props) {
    useStoryFlags()
    void setI18nLanguage(i18n, props.locale)
    const columns: StoryColumn[] = props.groupNames
      ? props.groupNames.flatMap((group, groupIndex) =>
          props.columnNames.map((column, index) => ({
            id: `g${groupIndex}-c${index}`,
            name: `${group} ${column}`,
            unit: 'm3/s',
            values: [1.2, 1.25, 1.3],
          })),
        )
      : kinds[props.kind]
    const config: ChartConfig = {
      id: 'columns',
      title: 'Columns',
      series: columns.map((column) => ({
        ...storySeries(column.id, column.name, column.unit),
        editable: props.editable,
      })),
    }
    const series = ref(createSeries(columns))

    return () =>
      h(
        'div',
        {
          style: { height: '360px', width: props.width },
          'data-density': props.density || undefined,
        },
        [
          h(TimeSeriesTable, {
            config,
            series: series.value,
            settings: {
              ...defaultChartSettings.timeSeriesTable,
              sortDateTimeColumn: 'ascending',
            },
            isLoading: false,
            style: { height: 'calc(100% - 28px)' },
          }),
          h(
            'button',
            {
              type: 'button',
              'data-testid': 'whole-numbers',
              onClick: () => (series.value = createSeries(columns, true)),
            },
            'Whole numbers',
          ),
        ],
      )
  },
})
