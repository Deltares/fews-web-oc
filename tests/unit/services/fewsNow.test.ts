// @vitest-environment jsdom
import { effectScope, nextTick, shallowRef } from 'vue'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vite-plus/test'
import {
  PiArchiveWebserviceProvider,
  PiWebserviceProvider,
} from '@deltares/fews-pi-requests'
import { addDuration, toShortHumanReadableDate } from '@/lib/date'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'
import { getBrushDomain } from '@/lib/charts/brush'
import { createCollection } from '@/lib/analysis/collection'
import { parseDatePeriod } from '@/lib/download/smartQuery'
import type { IntervalItem } from '@/lib/TimeControl/interval'
import { toCheckedTime } from '@/lib/thresholds/checkedTime'
import { useDayLabel } from '@/components/logdisplay/useDayLabel'
import { getUiNow, configureUi } from '@/components/ui/config'
import { configManager } from '@/services/application-config'
import { systemTimeAuthority } from '@/services/system-time'
import { SystemTimeAuthority } from '@/services/system-time/authority'
import { RESYNC_INTERVAL_MS } from '@/services/system-time/model'
import { useLogDisplayLogs } from '@/services/useLogDisplayLogs'
import { useNowDefault } from '@/services/useNowDefault'
import { useProducts } from '@/services/useProducts'
import type { DataAnalysisDisplayElement } from '@deltares/fews-pi-requests'

vi.mock('vue-i18n', async (importOriginal) => {
  const { logDisplay } = (await import('@/locales/en.json')).default
  const texts: Record<string, string> = {
    'logDisplay.today': logDisplay.today,
    'logDisplay.yesterday': logDisplay.yesterday,
  }
  return {
    ...(await importOriginal<object>()),
    useI18n: () => ({ t: (key: string) => texts[key] ?? key }),
  }
})

vi.mock('@/services/useDisplayDateFormat', () => ({
  useDisplayDateFormat: () => ({ d: (ms: number) => new Date(ms).toJSON() }),
}))

// The computer is a year further than FEWS
const COMPUTER_NOW = new Date('2026-12-27T09:00:00Z')
const FEWS_NOW = new Date('2025-11-14T08:31:00Z')

beforeEach(() => {
  vi.useFakeTimers({ now: COMPUTER_NOW })
  setDisplayTimeZone('Europe/Amsterdam')
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: 'https://example.test/FewsWebServices',
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  setDisplayTimeZone(SYSTEM_TIME_ZONE)
})

function answerWith(time: Date) {
  return vi
    .spyOn(PiWebserviceProvider.prototype, 'getSystemTime')
    .mockResolvedValue(time.toISOString())
}

/** The times `useNowDefault` sets */
function defaults(authority: SystemTimeAuthority) {
  vi.spyOn(systemTimeAuthority, 'now').mockImplementation(() => authority.now())
  vi.spyOn(systemTimeAuthority, 'isAwaitingFews').mockImplementation(() =>
    authority.isAwaitingFews(),
  )
  const set: string[] = []
  const scope = effectScope()
  scope.run(() => useNowDefault((now) => set.push(now.toISOString())))
  return { set, stop: () => scope.stop() }
}

describe('useNowDefault', () => {
  test('waits for the first answer of FEWS', async () => {
    const authority = new SystemTimeAuthority()
    answerWith(FEWS_NOW)
    const synced = authority.syncFromBackend()
    const { set, stop } = defaults(authority)
    expect(set).toEqual([])

    await synced
    await nextTick()
    expect(set).toEqual([FEWS_NOW.toISOString()])
    stop()
  })

  test('takes the clock of the computer when FEWS fails, and FEWS time once it answers', async () => {
    const authority = new SystemTimeAuthority()
    const getSystemTime = vi
      .spyOn(PiWebserviceProvider.prototype, 'getSystemTime')
      .mockRejectedValueOnce(new Error('Network error'))
    const failed = authority.syncFromBackend().catch(() => {
      authority.setFallbackRunningNow()
    })
    const { set, stop } = defaults(authority)

    await failed
    await nextTick()
    expect(set).toEqual([COMPUTER_NOW.toISOString()])

    getSystemTime.mockResolvedValue(FEWS_NOW.toISOString())
    await authority.syncFromBackend()
    await nextTick()
    expect(set.at(-1)).toBe(FEWS_NOW.toISOString())
    expect(set).toHaveLength(2)
    stop()
  })

  test('is not renewed by a later answer with the same running time', async () => {
    const authority = new SystemTimeAuthority()
    answerWith(FEWS_NOW)
    await authority.syncFromBackend()
    const { set, stop } = defaults(authority)

    answerWith(new Date(FEWS_NOW.getTime() + 61_000))
    vi.advanceTimersByTime(60_000)
    await authority.syncFromBackend()
    await nextTick()
    expect(set).toEqual([FEWS_NOW.toISOString()])
    stop()
  })
})

test('a FEWS clock that stands still is not a jump at each sync', async () => {
  const authority = new SystemTimeAuthority()
  answerWith(FEWS_NOW)
  await authority.syncFromBackend()
  const { set, stop } = defaults(authority)

  for (let sync = 0; sync < 5; sync++) {
    // The answer takes a while, on top of the interval
    vi.advanceTimersByTime(RESYNC_INTERVAL_MS + 2_000)
    await authority.syncFromBackend()
    await nextTick()
  }
  expect(set).toEqual([FEWS_NOW.toISOString()])
  stop()
})

test('a standing clock is no jump when a sync is lost', async () => {
  const authority = new SystemTimeAuthority()
  const getSystemTime = answerWith(FEWS_NOW)
  await authority.syncFromBackend()
  const { set, stop } = defaults(authority)

  getSystemTime.mockRejectedValueOnce(new Error('Network error'))
  vi.advanceTimersByTime(RESYNC_INTERVAL_MS + 2_000)
  await expect(authority.syncFromBackend()).rejects.toThrow()
  vi.advanceTimersByTime(RESYNC_INTERVAL_MS + 2_000)
  await authority.syncFromBackend()
  await nextTick()
  expect(set).toEqual([FEWS_NOW.toISOString()])

  // Set back to before the previous answer
  const earlier = new Date(FEWS_NOW.getTime() - 3_600_000)
  getSystemTime.mockResolvedValue(earlier.toISOString())
  await authority.syncFromBackend()
  await nextTick()
  expect(set.at(-1)).toBe(earlier.toISOString())
  stop()
})

test.each([
  ['no answer in time', () => new Promise<string>(() => {})],
  ['a failure', () => Promise.reject(new Error('Network error'))],
])(
  'the first answer counts after %s, also close to the computer clock',
  async (_, first) => {
    const authority = new SystemTimeAuthority()
    const fews = new Date(COMPUTER_NOW.getTime() + 30_000).toISOString()
    let answer!: (time: string) => void
    vi.spyOn(PiWebserviceProvider.prototype, 'getSystemTime')
      .mockImplementationOnce(first)
      .mockImplementation(() => new Promise((resolve) => (answer = resolve)))
    void authority
      .syncFromBackend()
      .catch(() => authority.setFallbackRunningNow())
    await vi.advanceTimersByTimeAsync(5_000)
    const { set, stop } = defaults(authority)
    expect(set).toHaveLength(1)

    const synced = authority.syncFromBackend()
    await vi.advanceTimersByTimeAsync(0)
    answer(fews)
    await synced
    await nextTick()
    expect(set.at(-1)).toBe(fews)
    expect(set).toHaveLength(2)
    stop()
  },
)

describe('without an answer of FEWS', () => {
  /** Holds the answers for the time; gives the first one when asked */
  function holdTime() {
    const answers: ((time: string) => void)[] = []
    vi.spyOn(
      PiWebserviceProvider.prototype,
      'getSystemTime',
    ).mockImplementation(
      () => new Promise<string>((resolve) => answers.push(resolve)),
    )
    return answers
  }

  test('a synchronisation is given up after the interval, whatever it waits for', async () => {
    // As with a token that is not given: the request is not made
    holdTime()
    const failed = expect(
      new SystemTimeAuthority().syncFromBackend(),
    ).rejects.toThrow('No answer')
    await vi.advanceTimersByTimeAsync(RESYNC_INTERVAL_MS)
    await failed
  })

  test('the clock of the computer is taken after 5 s, until the answer', async () => {
    const authority = new SystemTimeAuthority()
    const answers = holdTime()
    const synced = authority.syncFromBackend()
    const { set, stop } = defaults(authority)

    await vi.advanceTimersByTimeAsync(4_999)
    expect(authority.isAwaitingFews()).toBe(true)
    expect(set).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(set).toEqual([
      new Date(COMPUTER_NOW.getTime() + 5_000).toISOString(),
    ])

    // Asking again does not make it wait again
    void authority.syncFromBackend().catch(() => {})
    expect(authority.isAwaitingFews()).toBe(false)

    answers[0](FEWS_NOW.toISOString())
    await synced
    await nextTick()
    expect(set.at(-1)).toBe(FEWS_NOW.toISOString())
    expect(set).toHaveLength(2)
    stop()
  })
})

describe('data that counts from now, with FEWS a year back', () => {
  beforeEach(() => {
    systemTimeAuthority.setFallbackRunningNow(FEWS_NOW)
  })

  test('"today" and "last 7 days" of the download', () => {
    const today = parseDatePeriod('today')!
    expect(today.startDate.toISOString()).toBe('2025-11-13T23:00:00.000Z')
    const week = parseDatePeriod('last 7 days')!
    expect(week.startDate.toISOString().slice(0, 10)).toBe('2025-11-06')
    expect(week.endDate.toISOString().slice(0, 7)).toBe('2025-11')
  })

  test('short dates leave out the year of FEWS', () => {
    expect(toShortHumanReadableDate('2025-03-01T12:00:00Z')).toBe(
      '1 Mar, 13:00',
    )
    expect(toShortHumanReadableDate('2026-03-01T12:00:00Z')).toBe(
      '1 Mar 2026, 13:00',
    )
  })

  test('Today and Yesterday in logs', () => {
    const { dayLabel } = useDayLabel()
    expect(dayLabel('2025-11-14')).toBe('Today')
    expect(dayLabel('2025-11-13')).toBe('Yesterday')
  })

  test('the time an answer was checked is shown in FEWS time', () => {
    // Taken five minutes ago on the clock of the computer
    expect(toCheckedTime(new Date(COMPUTER_NOW.getTime() - 300_000))).toMatch(
      /^09:26/,
    )
  })

  test('a new analysis collection and the range of the brush', () => {
    const { settings } = createCollection('Default', {
      relativeViewPeriod: { unit: 'day', start: '-1', end: '1' },
    } as unknown as DataAnalysisDisplayElement)
    expect(settings.startTime.toISOString()).toBe('2025-11-13T08:31:00.000Z')
    expect(settings.endTime.toISOString()).toBe('2025-11-15T08:31:00.000Z')

    const [start, end] = getBrushDomain(undefined, undefined, undefined)
    expect(start.getUTCFullYear()).toBe(2023)
    expect(end.toISOString().slice(0, 7)).toBe('2026-01')
  })

  test('today of the calendars, as the app configures it', () => {
    configureUi({ now: () => systemTimeAuthority.now() })
    expect(getUiNow()).toEqual(FEWS_NOW)
    configureUi({ now: undefined })
  })
})

// Summer time starts in the display zone on 8 March, in the zone of this
// browser on 29 March
describe('addDuration around a summer time change', () => {
  const zone = process.env.TZ

  beforeEach(() => {
    process.env.TZ = 'Europe/Amsterdam'
    setDisplayTimeZone('America/New_York')
  })

  afterEach(() => {
    process.env.TZ = zone
  })

  test.each([
    // 12:00 in New York stays 12:00, so the day has 23 hours
    ['2026-03-07T17:00:00.000Z', { days: 1 }, '2026-03-08T16:00:00.000Z'],
    ['2026-03-09T16:00:00.000Z', { weeks: -1 }, '2026-03-02T17:00:00.000Z'],
    ['2026-02-15T17:00:00.000Z', { months: 1 }, '2026-03-15T16:00:00.000Z'],
    // Not a change in the display zone
    ['2026-03-28T16:00:00.000Z', { days: 1 }, '2026-03-29T16:00:00.000Z'],
    ['2026-03-08T05:00:00.000Z', { hours: 24 }, '2026-03-09T05:00:00.000Z'],
  ])('%s plus %o', (from, duration, to) => {
    expect(addDuration(new Date(from), duration).toISOString()).toBe(to)
  })
})

/** Holds the answers for the logs; gives them one by one */
function holdLogs() {
  const answers: ((logs: unknown[]) => void)[] = []
  vi.spyOn(
    PiWebserviceProvider.prototype,
    'getLogDisplayLogs',
  ).mockImplementation(
    () =>
      new Promise((resolve) =>
        answers.push((logs) => resolve({ logs } as never)),
      ),
  )
  return answers
}

describe('logs of an earlier period', () => {
  test('do not replace those of the period that is asked for now', async () => {
    const answers = holdLogs()
    const filters = shallowRef({
      manual: [],
      system: [{ logDisplayId: 'logs', startTime: '2026-12-25T00:00:00Z' }],
    })
    const scope = effectScope()
    const { logMessages } = scope.run(() =>
      useLogDisplayLogs('https://example.test', filters),
    )!

    filters.value = {
      manual: [],
      system: [{ logDisplayId: 'logs', startTime: '2025-11-12T00:00:00Z' }],
    }
    await nextTick()
    const log = (text: string) => ({
      text,
      taskRunId: 'task',
      entryTime: '2025-11-14T07:00:00Z',
    })
    answers[1]([log('of the FEWS time')])
    await vi.waitFor(() => expect(logMessages.value).toHaveLength(1))
    answers[0]([log('of the computer')])
    await vi.advanceTimersByTimeAsync(0)

    expect(logMessages.value.map(({ text }) => text)).toEqual([
      'of the FEWS time',
    ])
    scope.stop()
  })
})

describe('products', () => {
  /** The end of the period that is asked for */
  async function askedEnd(period: IntervalItem) {
    const asked = vi
      .spyOn(PiArchiveWebserviceProvider.prototype, 'getProductsMetaData')
      .mockReturnValue(new Promise(() => {}))
    const scope = effectScope()
    scope.run(() =>
      useProducts('https://example.test', period, [{ id: 'product' }] as never),
    )
    await vi.advanceTimersByTimeAsync(0)
    scope.stop()
    return asked.mock.lastCall?.[0].endForecastTime
  }

  // The T0 of an upload is on the clock of the computer
  test.each([
    ['5 seconds', -5_000, '2026-12-27T09:00:00Z'],
    ['10 minutes', -600_000, '2026-12-27T09:00:00Z'],
    ['nothing', 0, '2026-12-27T09:00:00Z'],
    ['10 minutes ahead', 600_000, '2026-12-27T09:10:00Z'],
  ])(
    'until now end at the later clock, with FEWS %s behind',
    async (_, offset, end) => {
      systemTimeAuthority.setFallbackRunningNow(
        new Date(COMPUTER_NOW.getTime() + offset),
      )
      const period = { start: { days: -1 }, end: { days: 0 } }
      expect(await askedEnd(period)).toBe(end)
    },
  )

  test('of a period in the past end in FEWS time', async () => {
    systemTimeAuthority.setFallbackRunningNow(FEWS_NOW)
    const period = { start: { days: -2 }, end: { days: -1 } }
    expect(await askedEnd(period)).toBe('2025-11-13T08:31:00Z')
  })

  test('are loading while FEWS is awaited', () => {
    vi.spyOn(systemTimeAuthority, 'isAwaitingFews').mockReturnValue(true)
    const scope = effectScope()
    const { isLoading } = scope.run(() =>
      useProducts('https://example.test', {}, []),
    )!
    expect(isLoading.value).toBe(true)
    scope.stop()
  })

  test('are not loading anymore when there is no period to ask for', async () => {
    vi.spyOn(
      PiArchiveWebserviceProvider.prototype,
      'getProductsMetaData',
    ).mockReturnValue(new Promise(() => {}))
    const period = shallowRef<IntervalItem>({
      start: { days: -1 },
      end: { days: 0 },
    })
    const scope = effectScope()
    const { isLoading } = scope.run(() =>
      useProducts('https://example.test', period, [{ id: 'product' }] as never),
    )!
    expect(isLoading.value).toBe(true)

    period.value = {}
    await nextTick()
    expect(isLoading.value).toBe(false)
    scope.stop()
  })
})
