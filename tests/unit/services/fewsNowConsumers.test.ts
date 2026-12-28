// @vitest-environment jsdom
import { createApp, effectScope, h, nextTick, shallowRef } from 'vue'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vite-plus/test'
import { createPinia, setActivePinia } from 'pinia'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'
import TaskRunProgress from '@/components/tasks/TaskRunProgress.vue'
import { configureUi, getUiNow } from '@/components/ui/config'
import {
  fromIsoTime,
  getTimeZoneShortName,
} from '@/components/ui/date-time/conversion'
import { useToday } from '@/components/ui/date-time/useDateTimeField'
import { setupUi } from '@/plugins/ui'
import { systemTimeAuthority } from '@/services/system-time'
import { useChartImage } from '@/services/useChartImage'
import { useCurrentTime } from '@/services/useCurrentTime'
import { useUnavailableText } from '@/services/useSidePanelStatus/unavailableText'

const { imageText } = vi.hoisted(() => ({ imageText: vi.fn() }))

vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useI18n: () => ({
    t: (key: string, named?: { time?: string }) =>
      named?.time ? `${key} ${named.time}` : key,
    locale: shallowRef('en-GB'),
  }),
}))

// Only what the image says is of interest here, not how it is drawn
vi.mock('@/lib/charts/v5/plotImage', () => ({
  canCopyImage: () => false,
  getImageFileName: () => 'chart.png',
  getImageFonts: () => undefined,
  getImageWidth: () => 800,
  getVisibleMarkIds: () => new Set(),
  getPlotImageLegend: () => [],
  getPlotImageText: imageText,
}))

// The computer is a year further than FEWS
const COMPUTER_NOW = new Date('2026-12-27T09:00:00Z')
const FEWS_NOW = new Date('2025-11-14T08:31:00Z')

beforeEach(() => {
  vi.useFakeTimers({ now: COMPUTER_NOW })
  setActivePinia(createPinia())
  setDisplayTimeZone('Europe/Amsterdam')
  systemTimeAuthority.setFallbackRunningNow(FEWS_NOW)
})

afterEach(() => {
  vi.useRealTimers()
  configureUi({ now: undefined })
  setDisplayTimeZone(SYSTEM_TIME_ZONE)
})

test('the current time follows a jump at once', async () => {
  const scope = effectScope()
  const now = scope.run(() => useCurrentTime())!
  expect(now.value).toEqual(FEWS_NOW)

  const later = new Date('2025-12-01T00:00:00Z')
  systemTimeAuthority.setFallbackRunningNow(later)
  await nextTick()
  expect(now.value).toEqual(later)
  scope.stop()
})

test('"not available since" is in FEWS time', () => {
  const unavailableText = useUnavailableText()
  // Five minutes ago on the clock of the computer
  expect(unavailableText('task', COMPUTER_NOW.getTime() - 300_000)).toEqual([
    'status.unavailable.task 09:26',
  ])
})

test('the image of a chart is of the FEWS time', () => {
  imageText.mockReturnValue({ title: 'Chart', lines: [], runs: [] })
  const plot = {
    legend: { entries: { get: () => [] } },
    size: { get: () => ({ width: 800 }) },
    element: document.createElement('div'),
  }
  const image = useChartImage(plot as never, () => ({}) as never)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  image.save()
  expect(imageText.mock.lastCall?.[0].now).toEqual(FEWS_NOW)
})

test('the progress of a task is measured in FEWS time', async () => {
  const element = document.createElement('div')
  const app = createApp({
    render: () =>
      h(TaskRunProgress, {
        dispatchTimestamp: FEWS_NOW.getTime() - 30_000,
        expectedRuntimeSeconds: 60,
      }),
  })
  app.mount(element)
  await nextTick()
  const bar = element.querySelector('[role="progressbar"]')
  expect(bar?.getAttribute('aria-valuenow')).toBe('50')
  app.unmount()
})

describe('the date and time fields', () => {
  test('take today from the configured time', () => {
    configureUi({ now: () => systemTimeAuthority.now() })
    const scope = effectScope()
    const today = scope.run(
      () =>
        useToday(
          () => 'UTC',
          () => undefined,
        ).resolvedToday,
    )!
    expect(today.value).toBe('2025-11-14')
    expect(fromIsoTime('12:00', null, 'UTC')?.toISOString()).toBe(
      '2025-11-14T12:00:00.000Z',
    )
    scope.stop()
  })

  test('name the time zone as it is at the configured time', () => {
    // Summer time, unlike at the time of the computer
    configureUi({ now: () => new Date('2025-07-01T00:00:00Z') })
    expect(getTimeZoneShortName(null, 'Europe/Amsterdam', 'en-GB')).toBe('CEST')
  })

  test('get the FEWS time from the app', () => {
    setupUi()
    expect(getUiNow()).toEqual(FEWS_NOW)
  })
})
