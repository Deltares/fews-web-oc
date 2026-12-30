// @vitest-environment jsdom
import { createPinia } from 'pinia'
import { createApp, ref, type Ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { useRunMarks, type RunMarkRow } from '@/components/compare/useRunMarks'
import { useDaySections } from '@/components/logdisplay/useDaySections'
import type { ImportExportStatusItem } from '@/components/systemmonitor/statusTypes'
import { useStatusSections } from '@/components/systemmonitor/useStatusSections'
import { useTaskMarks } from '@/components/tasks/useTaskMarks'
import type { UiScrollSection } from '@/components/ui/scroll-marks'
import { displayDateFormats } from '@/lib/date/formats'
import { setDisplayTimeZone } from '@/lib/date/timeZone'
import { runsOf } from '@/lib/list/runs'
import type { LogMessage } from '@/lib/log'
import { TaskStatus, type TaskRun } from '@/lib/taskruns'
import en from '@/locales/en.json'

vi.mock('@/stores/availableWorkflows', () => ({
  useAvailableWorkflowsStore: () => ({
    byId: (id: string) => (id === 'import' ? { name: 'Import' } : undefined),
  }),
}))

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-02-03T12:00:00Z') })
  setDisplayTimeZone('UTC')
})
afterEach(() => {
  vi.useRealTimers()
  setDisplayTimeZone('system')
})

function run(use: () => Readonly<Ref<UiScrollSection[]>>) {
  let sections!: Readonly<Ref<UiScrollSection[]>>
  const app = createApp({
    setup() {
      sections = use()
      return () => null
    },
  })
  app.use(createPinia())
  app.use(
    createI18n({
      legacy: false,
      locale: 'en-GB',
      messages: { 'en-GB': en },
      datetimeFormats: { 'en-GB': displayDateFormats },
    }),
  )
  app.mount(document.createElement('div'))
  return sections
}

const textsOf = (sections: readonly UiScrollSection[]) =>
  sections.map(({ index, label, detail }) => [index, label, detail])

it('groups rows next to each other with the same key', () => {
  expect(runsOf(['a', 'a', 'b', 'a'], (row) => row)).toEqual([
    { key: 'a', index: 0, rows: ['a', 'a'] },
    { key: 'b', index: 2, rows: ['b'] },
    { key: 'a', index: 3, rows: ['a'] },
  ])
  expect(runsOf([], String)).toEqual([])
})

const task = (id: string, dispatched: string | null, failed = false) =>
  ({
    taskRunId: id,
    workflowId: 'import',
    status: failed ? TaskStatus.Failed : TaskStatus.CompletedFullySuccessful,
    timeZeroTimestamp: Date.UTC(2026, 1, 1, 6),
    dispatchTimestamp: dispatched && Date.parse(dispatched),
  }) as TaskRun

it('marks the days under each heading, and failed tasks', () => {
  const rows = ref([
    { label: 'Current' as const, expanded: true },
    task('waiting', null),
    task('a', '2026-02-03T08:00:00Z'),
    { label: 'Non Current' as const, expanded: true },
    task('b', '2026-02-03T07:00:00Z'),
    task('c', '2026-02-02T23:00:00Z', true),
    task('d', '2026-02-02T22:00:00Z', true),
    task('e', '2026-02-01T00:00:00Z'),
  ])
  const sections = run(() => useTaskMarks(rows))

  expect(textsOf(sections.value)).toEqual([
    [0, 'Current', '1 task not dispatched yet'],
    [2, 'Current, Today', '1 task dispatched'],
    [3, 'Non-current, Today', '1 task dispatched'],
    [5, 'Non-current, Yesterday', '2 failed, 2 tasks dispatched'],
    [5, 'Import', 'T0 1 Feb, 06:00, 2 failed'],
    [7, 'Non-current, Sun 1 Feb', '1 task dispatched'],
  ])
  // As wide and as thick as the other marks
  for (const failed of sections.value.slice(3, 5)) {
    expect(failed.color).toBe('error')
    expect(failed.strong || failed.long).toBeFalsy()
  }
  expect(sections.value[4].place).toEqual({ rows: 2, first: true })

  // The days are those of the display time zone
  setDisplayTimeZone('Etc/GMT-2')
  rows.value = [...rows.value]
  expect(sections.value.find(({ id }) => id === 'Non Current:2026-02-02')).toBe(
    undefined,
  )
})

it('a folded heading has a mark without a count', () => {
  const rows = [{ label: 'Non Current' as const, expanded: false }]
  expect(textsOf(run(() => useTaskMarks(rows)).value)).toEqual([
    [0, 'Non-current', undefined],
  ])
})

it('marks the days of the runs under each heading', () => {
  const runRow = (dispatched: string | null): RunMarkRow => ({
    kind: 'run',
    run: task('run', dispatched),
  })
  const rows = ref<RunMarkRow[]>([
    { kind: 'heading', key: 'heading-current', label: 'Always shown' },
    runRow('2026-02-03T08:00:00Z'),
    { kind: 'heading', key: 'heading-picked', label: 'Picked' },
    runRow('2026-02-03T07:00:00Z'),
    { kind: 'unknown' },
    { kind: 'older', key: 'older' },
    runRow('2026-02-03T00:00:00Z'),
    runRow('2026-02-02T23:00:00Z'),
    runRow('2026-02-02T22:00:00Z'),
    runRow('2026-02-01T12:00:00Z'),
    { kind: 'note' },
  ])
  const sections = run(() => useRunMarks(rows))
  expect(textsOf(sections.value)).toEqual([
    [0, 'Always shown, Today', '1 run dispatched'],
    [2, 'Picked, Today', '1 run dispatched'],
    [4, 'Picked', '1 run'],
    [5, 'Non-current, Today', '1 run dispatched'],
    [7, 'Non-current, Yesterday', '2 runs dispatched'],
    [9, 'Non-current, Sun 1 Feb', '1 run dispatched'],
  ])
  const ids = sections.value.map(({ id }) => id)
  expect(new Set(ids).size).toBe(ids.length)

  // Runs without a day on both sides of those with one
  rows.value = [
    { kind: 'heading', key: 'heading-picked', label: 'Picked' },
    runRow(null),
    runRow('2026-02-03T07:00:00Z'),
    { kind: 'unknown' },
  ]
  expect(sections.value.map(({ id }) => id)).toEqual([
    'heading-picked:',
    'heading-picked:2026-02-03',
    'heading-picked:undated',
  ])

  // A folded heading, and one of which no run matches the search
  rows.value = [{ kind: 'older', key: 'older' }, { kind: 'note' }]
  expect(textsOf(sections.value)).toEqual([[0, 'Non-current', undefined]])

  // The days are those of the display time zone
  setDisplayTimeZone('Etc/GMT-2')
  rows.value = [
    { kind: 'older', key: 'older' },
    runRow('2026-02-03T00:00:00Z'),
    runRow('2026-02-02T23:00:00Z'),
  ]
  expect(textsOf(sections.value)).toEqual([
    [0, 'Non-current, Today', '2 runs dispatched'],
  ])
})

const feed = (
  dataFeed: string,
  filesFailedCount = 0,
  statusType: 'import' | 'export' = 'import',
) =>
  ({
    mcId: 'mc',
    dataFeed,
    directory: '/data',
    filesFailedCount,
    statusType,
  }) as ImportExportStatusItem

it('marks types, and the feeds that failed', () => {
  const items = [
    feed('Weir'),
    feed('Bridge', 2),
    feed('Lock', 1),
    feed('Tide', 0, 'export'),
  ]
  const sections = run(() => useStatusSections(items, undefined)).value
  expect(textsOf(sections)).toEqual([
    [0, 'Import', '2 with failed files, 3 feeds'],
    [1, 'Bridge', '2 with failed files'],
    [3, 'Export', '1 feed'],
  ])
  expect(sections[1].place?.rows).toBe(2)
})

it('marks the first letters of the name the rows are sorted by', () => {
  const items = ['élan', 'Éclair', ' weir', '', '10 min', '2 h'].map((name) =>
    feed(name),
  )
  const sortedBy = ref<string>('dataFeed')
  const sections = run(() => useStatusSections(items, sortedBy))
  expect(textsOf(sections.value)).toEqual([
    [0, 'É', '2 feeds'],
    [2, 'W', '1 feed'],
    [3, '–', '1 feed'],
    [4, '0-9', '2 feeds'],
  ])

  // A count or a time has no letters
  sortedBy.value = 'filesFailedCount'
  expect(sections.value).toEqual([])
})

it('counts from the first row that a list of one day shows', () => {
  const log = (level: string) => ({
    type: 'logItem' as const,
    logs: [{ id: level, level, entryTime: '2026-02-03T08:00:00Z' }] as never,
  })
  const items = [
    { type: 'dateSeparator' as const, date: '2026-02-03' },
    log('INFO') as { type: 'logItem'; logs: LogMessage[] },
    log('ERROR') as { type: 'logItem'; logs: LogMessage[] },
  ]
  const sections = run(() => useDaySections(items, 1)).value
  expect(sections.map(({ index }) => index)).toEqual([0, 1])
})
