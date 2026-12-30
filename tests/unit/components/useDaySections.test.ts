// @vitest-environment jsdom
import { createApp, ref, type Ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { useDaySections } from '@/components/logdisplay/useDaySections'
import type { UiScrollSection } from '@/components/ui/scroll-marks'
import { displayDateFormats } from '@/lib/date/formats'
import en from '@/locales/en.json'
import type { LogMessage } from '@/lib/log'
import { setDisplayTimeZone } from '@/lib/date/timeZone'
import type { VirtualScrollItem } from '@/services/useLogDisplayLogs'

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-02-03T12:00:00Z') })
  setDisplayTimeZone('UTC')
})
afterEach(() => {
  vi.useRealTimers()
  setDisplayTimeZone('system')
})

function daySections(items: Ref<VirtualScrollItem[]>) {
  let sections!: Readonly<Ref<UiScrollSection[]>>
  const app = createApp({
    setup() {
      sections = useDaySections(items)
      return () => null
    },
  })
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

const separator = (date: string): VirtualScrollItem => ({
  type: 'dateSeparator',
  date,
})
const logs = (count: number): VirtualScrollItem => ({
  type: 'logItem',
  logs: Array.from({ length: count }, () => ({}) as LogMessage),
})

it('makes a section of every date separator', () => {
  const items = ref([
    separator('2026-02-03'),
    logs(2),
    logs(3),
    separator('2026-02-02'),
    logs(1),
    separator('2026-02-01'),
    separator('2025-12-31'),
  ]) as Ref<VirtualScrollItem[]>
  const sections = daySections(items)

  expect(
    sections.value.map(({ index, label, detail }) => [index, label, detail]),
  ).toEqual([
    [0, 'Today', '5 messages'],
    [3, 'Yesterday', '1 message'],
    [5, 'Sun 1 Feb', '0 messages'],
    [6, 'Wed, 31 Dec 2025', '0 messages'],
  ])

  // A new log on top moves the days, which stay the same sections
  const ids = sections.value.map(({ id }) => id)
  items.value = [separator('2026-02-04'), ...items.value]
  expect(sections.value.slice(1).map(({ id }) => id)).toEqual(ids)
})

it('puts the first of a month first, then Mondays', () => {
  const items = ref(
    ['2026-02-03', '2026-02-02', '2026-02-01'].map(separator),
  ) as Ref<VirtualScrollItem[]>
  expect(daySections(items).value.map(({ priority }) => priority)).toEqual([
    0, 1, 2,
  ])
})

let id = 0
/** A row of the list: the messages of one task run, newest first */
const row = (...levels: string[]): VirtualScrollItem => ({
  type: 'logItem',
  logs: levels.map((level) => {
    id++
    return {
      id: `${id}`,
      taskRunId: `run-${id}`,
      type: 'system',
      level,
      entryTime: '2026-02-03T10:15:00Z',
    } as LogMessage
  }),
})
const manual = (level: string): VirtualScrollItem => ({
  type: 'logItem',
  logs: [
    {
      id: 'manual',
      taskRunId: '',
      type: 'manual',
      level,
      entryTime: '2026-02-03T09:00:00Z',
    } as LogMessage,
  ],
})

const described = (sections: readonly UiScrollSection[]) =>
  sections.map(({ index, label, detail, color, long, place }) => ({
    index,
    text: `${label} · ${detail}`,
    color,
    long: !!long,
    rows: place?.rows,
  }))

it('gives a day the colour of its worst message, critical first', () => {
  const items = ref([
    separator('2026-02-03'),
    row('INFO', 'WARN'),
    manual('ERROR'),
    row('ERROR'),
    separator('2026-02-02'),
    row('WARN', 'WARN'),
    separator('2026-02-01'),
    row('INFO', 'DEBUG'),
  ]) as Ref<VirtualScrollItem[]>
  const days = daySections(items).value.filter((section) => !section.place)

  expect(described(days)).toEqual([
    {
      index: 0,
      text: 'Today · 1 critical, 1 error, 1 warning, 4 messages',
      color: 'error',
      long: true,
    },
    {
      index: 4,
      text: 'Yesterday · 2 warnings, 2 messages',
      color: 'warning',
      long: false,
    },
    { index: 6, text: 'Sun 1 Feb · 2 messages', color: undefined, long: false },
  ])
  expect(days.map(({ strong }) => strong)).toEqual([true, true, false])
})

it('marks the rows with critical or warning messages, per colour', () => {
  const items = ref([
    separator('2026-02-03'),
    row('WARN'),
    // A manual ERROR and a system ERROR have the same colour: one mark
    manual('ERROR'),
    row('INFO', 'ERROR', 'WARN'),
    row('WARN'),
    row('INFO'),
    row('WARN'),
    separator('2026-02-02'),
    row('WARN'),
  ]) as Ref<VirtualScrollItem[]>
  const places = daySections(items).value.filter((section) => section.place)

  expect(described(places)).toEqual([
    {
      index: 1,
      text: 'Today 10:15 · 1 warning',
      color: 'warning',
      long: false,
      rows: 1,
    },
    {
      index: 2,
      text: 'Today 09:00 · 1 critical, 1 error, 1 warning',
      color: 'error',
      long: true,
      rows: 2,
    },
    {
      index: 4,
      text: 'Today 10:15 · 1 warning',
      color: 'warning',
      long: false,
      rows: 1,
    },
    {
      index: 6,
      text: 'Today 10:15 · 1 warning',
      color: 'warning',
      long: false,
      rows: 1,
    },
    // Not one with that of the day before
    {
      index: 8,
      text: 'Yesterday 10:15 · 1 warning',
      color: 'warning',
      long: false,
      rows: 1,
    },
  ])
  expect(places.map(({ place }) => place?.first)).toEqual([
    false,
    true,
    false,
    false,
    false,
  ])
})

it('keeps the mark of a run when new messages join it at the top', () => {
  const oldest = row('ERROR')
  const items = ref([separator('2026-02-03'), oldest]) as Ref<
    VirtualScrollItem[]
  >
  const sections = daySections(items)
  const idOfRun = () => sections.value.find((section) => section.place)?.id
  const before = idOfRun()

  items.value = [separator('2026-02-03'), row('ERROR'), oldest]
  expect(idOfRun()).toBe(before)
})

it('puts days with critical messages first, then with warnings', () => {
  const items = ref([
    separator('2026-02-04'),
    row('ERROR'),
    separator('2026-02-03'),
    row('WARN'),
    // A first of the month without either
    separator('2026-02-01'),
  ]) as Ref<VirtualScrollItem[]>
  const days = daySections(items).value.filter((section) => !section.place)
  const [critical, warning, first] = days.map(({ priority }) => priority!)
  expect(critical).toBeGreaterThan(warning)
  expect(warning).toBeGreaterThan(first)
})

it('leaves acknowledged messages unmarked, though they count', () => {
  const acknowledged = (level: string) => {
    const item = row(level) as { type: 'logItem'; logs: LogMessage[] }
    item.logs[0].eventAcknowledged = true
    return item
  }
  const items = ref([
    separator('2026-02-03'),
    acknowledged('ERROR'),
    row('WARN'),
    separator('2026-02-02'),
    acknowledged('ERROR'),
    acknowledged('WARN'),
  ]) as Ref<VirtualScrollItem[]>

  expect(described(daySections(items).value)).toEqual([
    {
      index: 0,
      text: 'Today · 1 warning, 2 messages',
      color: 'warning',
      long: false,
    },
    {
      index: 2,
      text: 'Today 10:15 · 1 warning',
      color: 'warning',
      long: false,
      rows: 1,
    },
    {
      index: 3,
      text: 'Yesterday · 2 messages',
      color: undefined,
      long: false,
    },
  ])
})
