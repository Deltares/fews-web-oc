import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import { createPinia, setActivePinia } from 'pinia'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vite-plus/test'
import { effectScope, nextTick, ref, type EffectScope } from 'vue'

import {
  useDisplayConfig,
  useDisplayConfigFilter,
  type UseDisplayConfigReturn,
} from '@/services/useDisplayConfig'
import { useAlertsStore } from '@/stores/alerts'

vi.mock('@/stores/taskRunColors', () => ({
  useTaskRunColorsStore: () => ({ getColor: () => undefined }),
}))

interface Asked {
  subject: string
  taskRunIds: string
  answer: () => Promise<void>
  fail: () => Promise<void>
}
const asked: Asked[] = []

const flush = () => new Promise((resolve) => setTimeout(resolve))

/** A response with one display, titled after what was asked */
function hold(filter: Record<string, unknown>) {
  const subject = String(filter.nodeId ?? filter.filterId)
  const taskRunIds = String(filter.taskRunIds ?? '')
  return new Promise((resolve, reject) => {
    asked.push({
      subject,
      taskRunIds,
      answer: () => {
        const title = `${subject} ${taskRunIds}`.trim()
        const timeSeriesDisplay = { title, plotId: 'plot', subplots: [] }
        resolve({
          results: [{ config: { timeSeriesDisplay }, requests: [] }],
        })
        return flush()
      },
      fail: () => {
        reject(new Error('offline'))
        return flush()
      },
    })
  })
}

const unhandled = vi.fn()
let scope: EffectScope

beforeEach(() => {
  setActivePinia(createPinia())
  asked.length = 0
  scope = effectScope()
  vi.spyOn(PiWebserviceProvider.prototype, 'getTopologyActions')
    //
    .mockImplementation(hold as never)
  vi.spyOn(PiWebserviceProvider.prototype, 'getFilterActions')
    //
    .mockImplementation(hold as never)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  process.on('unhandledRejection', unhandled)
})
afterEach(() => {
  scope.stop()
  process.off('unhandledRejection', unhandled)
  unhandled.mockReset()
  vi.restoreAllMocks()
})

const subject = ref('')
const picks = ref<string[]>([])

const cases = {
  'of a node': () =>
    useDisplayConfig(
      'https://example.test/rest',
      () => ({ nodeId: subject.value }),
      'plot',
      picks,
    ),
  'of a filter': () =>
    useDisplayConfigFilter(
      'https://example.test/rest',
      () => ({ filterId: subject.value }),
      picks,
    ),
}

describe.each(Object.entries(cases))('the display %s', (_, create) => {
  let display: UseDisplayConfigReturn
  const title = () => display.displayConfig.value?.title
  const alerts = () => useAlertsStore().alerts

  beforeEach(() => {
    subject.value = 'first'
    picks.value = []
    display = scope.run(create)!
  })

  async function change(to: { subject?: string; picks?: string[] }) {
    if (to.subject) subject.value = to.subject
    if (to.picks) picks.value = to.picks
    await nextTick()
  }

  test('ignores a late answer for an earlier choice', async () => {
    await change({ subject: 'second' })
    await asked[1].answer()
    await asked[0].answer()
    expect(title()).toBe('second')

    await change({ picks: ['a'] })
    await change({ picks: ['b'] })
    await asked[3].answer()
    await asked[2].answer()
    expect(title()).toBe('second b')
  })

  test('keeps the charts while a pick is exchanged in steps', async () => {
    await change({ picks: ['a'] })
    await asked[1].answer()
    // As "Show result" does with runs picked, see useShowRun
    await change({ picks: [] })
    await change({ picks: ['b'] })
    await change({ picks: ['b', 'a'] })
    const titles = [title()]
    for (const request of asked.slice(2)) {
      await request.answer()
      titles.push(title())
    }
    expect(titles).toEqual(['first a', 'first a', 'first a', 'first b,a'])
  })

  test('keeps the display when only the picks could not be loaded', async () => {
    await asked[0].answer()
    await change({ picks: ['a'] })
    await asked[1].fail()
    expect(title()).toBe('first')
    expect(alerts()).toMatchObject([{ type: 'error' }])
    expect(unhandled).not.toHaveBeenCalled()
  })

  test('shows nothing of the former subject when the new one fails', async () => {
    await asked[0].answer()
    await change({ subject: 'second' })
    await asked[1].fail()
    expect(title()).toBeUndefined()
    expect(display.displays.value ?? []).toEqual([])
    expect(alerts()).toHaveLength(1)

    // And loads again after that
    await change({ subject: 'first' })
    await asked[2].answer()
    expect(title()).toBe('first')
  })

  test('says nothing of a failed request that was overtaken', async () => {
    await change({ subject: 'second' })
    await asked[1].answer()
    await asked[0].fail()
    expect(title()).toBe('second')
    expect(alerts()).toEqual([])
    expect(unhandled).not.toHaveBeenCalled()
  })
})
