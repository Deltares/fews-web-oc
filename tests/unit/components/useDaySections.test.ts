// @vitest-environment jsdom
import { createApp, ref, type Ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { useDaySections } from '@/components/logdisplay/useDaySections'
import type { UiScrollSection } from '@/components/ui/scroll-marks'
import { displayDateFormats } from '@/lib/date/formats'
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
      messages: {
        'en-GB': { logDisplay: { logCount: '{count} log | {count} logs' } },
      },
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
    [0, 'Today', '5 logs'],
    [3, 'Yesterday', '1 log'],
    [5, 'Sun 1 Feb', '0 logs'],
    [6, 'Wed, 31 Dec 2025', '0 logs'],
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
