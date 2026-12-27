import {
  computed,
  defineComponent,
  h,
  onUnmounted,
  ref,
  watch,
  type PropType,
} from 'vue'
import type { TimeSeriesEvent } from '@deltares/fews-pi-requests'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { SeriesData } from '@/lib/timeseries/types/SeriesData'
import type { Series } from '@/lib/timeseries/timeSeries'
import { defaultChartSettings } from '@/lib/topology/componentSettings/chartSettings'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'
import { useFewsPropertiesStore } from '@/stores/fewsProperties'
import { useSystemTimeStore } from '@/stores/systemTime'
import { systemTimeAuthority } from '@/services/system-time'
import TimeSeriesTable from './TimeSeriesTable.vue'
import {
  storyResource,
  storySeries,
  useStoryFlags,
} from './TimeSeriesTableReading.story'

// A table with every kind of problem to check, over several days: a change
// that is not saved (after an edit), gaps, unreliable and doubtful values
// and comments. All names and numbers are made up.

const hour = 60 * 60_000
/** The first row; the rows are an hour apart */
export const toCheckStart = Date.UTC(2025, 2, 1, 0)
/** T0 of the made-up run, at row 40; Now is twenty minutes later */
export const toCheckT0 = toCheckStart + 40 * hour

type Event = Omit<SeriesData, 'x'>
type Events = (row: number) => Event | undefined

const value = (row: number, base: number) =>
  Math.round((base + Math.sin(row / 5) * base * 0.1) * 100) / 100

/** The series with a problem; `plain` series can stand between them */
const problemEvents: Record<string, Events> = {
  // Four doubtful values in a row
  level: (row) => ({
    y: value(row, 2.3),
    flag: row >= 30 && row <= 33 ? '3' : '0',
  }),
  // A run of unreliable values that goes on for more than two days
  flow: (row) => ({
    y: value(row, 118),
    flag: row >= 10 && row <= 70 ? '6' : '0',
  }),
  // Two times without a value between values, and a comment
  rain: (row) => {
    if (row === 20 || row === 21) return { y: null, flag: '6' }
    if (row === 50) return { y: 0.4, flag: '0', comment: 'Checked by hand' }
    return { y: Math.max(0, value(row, 0.6)), flag: '0' }
  },
  // A value every three hours; the one of row 27 is missing
  tide: (row) =>
    row % 3 === 0 && row !== 27 ? { y: value(row, 1.1), flag: '0' } : undefined,
  // Every value is unreliable: the header says so
  estimate: (row) => ({ y: value(row, 40), flag: '6' }),
}

const names: Record<string, [name: string, unit: string, step?: number]> = {
  level: ['Level North', 'm'],
  flow: ['Flow simulated', 'm³/s'],
  rain: ['Rain East', 'mm'],
  tide: ['Tide West', 'm', 3],
  estimate: ['Flow estimate', 'm³/s'],
}

const editableIds = new Set(['level', 'rain'])

const timeOfDatum = (datum: SeriesData) => new Date(datum.x ?? 0).getTime()

/** As an answer of FEWS with this time */
function setFewsTime(time: number) {
  const clock = new Date(time)
  systemTimeAuthority.setFallbackRunningNow(clock)
  const systemTime = useSystemTimeStore()
  systemTime.systemTime = clock
  systemTime.hasServerTime = true
}

/**
 * Five series with a problem, and `plain` series without one between the
 * third and the fourth, so that the last two are out of view. `level` and
 * `rain` can be edited; a save goes to the story, which shows what was sent
 * and, as the web service of a display, gives the new values only with
 * `Refresh`. `irregular` makes the two series that can be edited series
 * without a time step, in which a row can be inserted.
 */
export const ToCheck = defineComponent({
  props: {
    sort: {
      type: String as PropType<'ascending' | 'descending'>,
      default: 'ascending',
    },
    days: { type: Number, default: 4 },
    /** The time between two rows in hours */
    step: { type: Number, default: 1 },
    plain: { type: Number, default: 0 },
    /**
     * Series after the third that are each unreliable from the first day,
     * and each until another hour of a later day
     */
    runs: { type: Number, default: 0 },
    /** How long a save takes, in ms */
    saveDelay: { type: Number, default: 0 },
    /** A second table below the first, with the same series */
    second: { type: Boolean, default: false },
    /** No series has a problem */
    clean: { type: Boolean, default: false },
    /** Only `rain` has something: its comment */
    commentOnly: { type: Boolean, default: false },
    irregular: { type: Boolean, default: false },
    /** Twelve hours without rows, from the seventh row on */
    gap: { type: Boolean, default: false },
    /** ISO time of the selected date */
    selected: { type: String, default: '' },
    loadMore: { type: Boolean, default: false },
    width: { type: String, default: '900px' },
    height: { type: String, default: '520px' },
    /**
     * The time of FEWS, which names the days. A change is as an answer of
     * FEWS that comes late.
     */
    fewsTime: { type: Number, default: toCheckT0 + 20 * 60_000 },
  },
  setup(props) {
    useStoryFlags()
    // The days of the rows are the same wherever the story runs
    setDisplayTimeZone('UTC')
    onUnmounted(() => setDisplayTimeZone(SYSTEM_TIME_ZONE))
    const store = useFewsPropertiesStore()
    store.flags = [
      ...(store.flags ?? []),
      { flag: '9', source: 'CORRECTED', quality: 'RELIABLE', name: 'Reliable' },
    ]
    setFewsTime(props.fewsTime)
    watch(() => props.fewsTime, setFewsTime)

    const plainIds = Array.from(
      { length: props.plain },
      (_, index) => `plain${index + 1}`,
    )
    const runIds = Array.from(
      { length: props.runs },
      (_, index) => `run${index + 1}`,
    )
    const ids = [
      'level',
      'flow',
      'rain',
      ...plainIds,
      ...runIds,
      'tide',
      'estimate',
    ]
    const eventsOf = (id: string): Events => {
      const plain: Events = (row) => ({ y: value(row, 5), flag: '0' })
      if (props.commentOnly) {
        return id === 'rain'
          ? (row) => ({
              y: value(row, 0.6),
              flag: '0',
              comment: row === 50 ? 'Checked by hand' : undefined,
            })
          : plain
      }
      if (id.startsWith('run')) {
        const last = 30 + Number(id.slice(3))
        return (row) => ({
          y: value(row, 7),
          flag: row >= 5 && row <= last ? '6' : '0',
        })
      }
      return props.clean ? plain : (problemEvents[id] ?? plain)
    }
    const nameOf = (id: string) =>
      names[id] ??
      (id.startsWith('run')
        ? [`Run ${id.slice(3)}`, 'm']
        : [`Plain ${id.slice(5)}`, 'm'])

    const config: ChartConfig = {
      id: 'to-check',
      title: 'To check',
      series: ids.map((id) => ({
        ...storySeries(id, nameOf(id)[0], nameOf(id)[1]),
        editable: editableIds.has(id),
      })),
    }
    const rowCount = Math.ceil((props.days * 24) / props.step)
    const timeOf = (row: number) => toCheckStart + row * props.step * hour

    const resources = ref<Record<string, Series>>({})
    const eventsFrom = (id: string, first: number, end: number) => {
      const data: SeriesData[] = []
      for (let row = first; row < end; row++) {
        if (props.gap && row >= 6 && row < 18) continue
        const event = eventsOf(id)(row)
        if (event) data.push({ ...event, x: new Date(timeOf(row)) })
      }
      return data
    }
    for (const id of ids) {
      const data = eventsFrom(id, 0, rowCount)
      const resource = storyResource(id, data)
      resource.header.unit = nameOf(id)[1]
      resource.header.timeStep =
        props.irregular && editableIds.has(id)
          ? { unit: 'nonequidistant' }
          : {
              unit: 'hour',
              multiplier: String((nameOf(id)[2] ?? 1) * props.step),
            }
      resources.value[id] = resource
    }

    // What was saved is with the web service; the table gets it on a refresh
    const saved = ref<Record<string, TimeSeriesEvent[]>[]>([])
    let updates = 0
    function refresh() {
      for (const changes of saved.value) {
        for (const [id, events] of Object.entries(changes)) {
          const resource = resources.value[id]
          const data = [...(resource.data ?? [])]
          for (const event of events) {
            const x = new Date(`${event.date}T${event.time}Z`)
            const datum: SeriesData = {
              x,
              y: event.value === '' ? null : Number(event.value),
              flag: event.flag,
              comment: event.comment,
            }
            const index = data.findIndex(
              (item) => timeOfDatum(item) === x.getTime(),
            )
            if (index >= 0) data[index] = datum
            else data.push(datum)
          }
          data.sort((a, b) => timeOfDatum(a) - timeOfDatum(b))
          resource.data = data
          resource.lastUpdated = new Date(toCheckStart + ++updates)
        }
      }
    }

    // As when earlier rows are loaded: a day before the first row
    let firstRow = 0
    function loadEarlier() {
      const end = firstRow
      firstRow -= 24
      for (const id of ids) {
        const resource = resources.value[id]
        resource.data = [
          ...eventsFrom(id, firstRow, end),
          ...(resource.data ?? []),
        ]
        resource.lastUpdated = new Date(toCheckStart + ++updates)
      }
    }

    const tableHeight = props.second ? 'calc(50% - 14px)' : 'calc(100% - 28px)'
    // One date for each time, so that only another one is told to the table
    const selectedDate = computed(() =>
      props.selected ? new Date(props.selected) : undefined,
    )
    const table = () =>
      h(TimeSeriesTable, {
        config,
        series: resources.value,
        settings: {
          ...defaultChartSettings.timeSeriesTable,
          sortDateTimeColumn: props.sort,
        },
        isLoading: false,
        allowLoadMore: props.loadMore,
        canLoadMore: { before: props.loadMore, after: false },
        runs: [{ t0: new Date(toCheckT0) }],
        selectedDate: selectedDate.value,
        saveChanges: async (changes) => {
          if (props.saveDelay > 0) {
            await new Promise((resolve) => setTimeout(resolve, props.saveDelay))
          }
          saved.value = [...saved.value, changes]
        },
        style: { height: tableHeight },
      })

    return () =>
      h('div', { style: { height: props.height, width: props.width } }, [
        table(),
        props.second ? table() : null,
        h(
          'button',
          { type: 'button', 'data-testid': 'refresh', onClick: refresh },
          'Refresh',
        ),
        h(
          'button',
          { type: 'button', 'data-testid': 'earlier', onClick: loadEarlier },
          'Earlier',
        ),
        // A field of the page around the table
        h('input', { 'data-testid': 'outside-field', 'aria-label': 'Note' }),
        h(
          'output',
          { 'data-testid': 'saved-data' },
          JSON.stringify(saved.value),
        ),
      ])
  },
})
