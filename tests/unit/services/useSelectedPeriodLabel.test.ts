// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createApp, nextTick, type App } from 'vue'
import { setDisplayTimeZone } from '@/lib/date/timeZone'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import {
  useSelectedPeriodLabel,
  useTimeControlLength,
} from '@/services/useSelectedPeriodLabel'
import { useSystemTimeStore } from '@/stores/systemTime'
import type { IntervalItem } from '@/lib/TimeControl/interval'

const now = new Date('2026-12-27T09:31:00Z')

vi.mock('@/services/system-time', () => ({
  systemTimeAuthority: {
    syncFromBackend: async () => ({
      systemTime: now,
      fetchedAtClientMs: now.getTime(),
    }),
    now: () => now,
    hasAnchor: () => true,
  },
}))

let app: App

async function setup<T>(composable: () => T, locale = 'en-GB') {
  await setI18nLanguage(i18n, locale)
  let result: T
  app = createApp({
    setup() {
      result = composable()
      return () => null
    },
  })
  app.use(i18n)
  app.mount(document.createElement('div'))
  await vi.advanceTimersByTimeAsync(0)
  return result!
}

beforeEach(() => {
  vi.useFakeTimers({ now })
  setActivePinia(createPinia())
  setDisplayTimeZone('UTC')
})
afterEach(() => {
  app.unmount()
  vi.useRealTimers()
  setDisplayTimeZone('system')
})

const cases: [string, IntervalItem, string, string][] = [
  [
    'no end',
    { start: { day: -7 } },
    'from 20 Dec, 09:31',
    'ab 20. Dez., 09:31',
  ],
  [
    'no start',
    { end: { day: 2 } },
    'until 29 Dec, 09:31',
    'bis 29. Dez., 09:31',
  ],
  ['no end, from now', { start: { day: 0 } }, 'from now', 'ab jetzt'],
  ['no start, until now', { end: { day: 0 } }, 'until now', 'bis jetzt'],
  ['neither', {}, 'Set per display', 'Je Display festgelegt'],
  [
    'an end at now',
    { start: { day: -7 }, end: { day: 0 } },
    '20 Dec, 09:31 – now',
    '20. Dez., 09:31 – jetzt',
  ],
]

describe('useSelectedPeriodLabel', () => {
  for (const [name, interval, en, de] of cases) {
    it.each([
      ['en-GB', en],
      ['de', de],
    ])(`names a preset with ${name} (%s)`, async (locale, expected) => {
      const { dates, description } = await setup(useSelectedPeriodLabel, locale)
      useSystemTimeStore().selectPeriod({ interval })
      await nextTick()
      expect(dates.value).toBe(expected)
      expect(description.value).toBe(expected)
    })
  }
})

describe('useTimeControlLength', () => {
  it('is the same after a failed synchronisation', async () => {
    const length = await setup(useTimeControlLength)
    const store = useSystemTimeStore()
    const before = length.value
    store.syncError = 'No answer'
    await nextTick()
    expect(length.value).toBe(before)
  })
})
