import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import { createPinia, setActivePinia } from 'pinia'
import {
  afterEach,
  beforeAll,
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
  type DisplayRole,
  type UseDisplayConfigReturn,
} from '@/services/useDisplayConfig'
import { loadLocale } from '@/plugins/i18n'
import { useAlertsStore } from '@/stores/alerts'
import { useTaskRunsStore } from '@/stores/taskRuns'

vi.mock('@/stores/taskRunColors', () => ({
  useTaskRunColorsStore: () => ({ getColor: () => undefined }),
}))

interface Asked {
  subject: string
  taskRunIds: string
  answer: () => Promise<void>
  /** An answer of a node without displays */
  answerNothing: () => Promise<void>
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
      answerNothing: () => {
        resolve({ results: [] })
        return flush()
      },
      fail: () => {
        reject(new Error('offline'))
        return flush()
      },
    })
  })
}

beforeAll(() => loadLocale('en-GB'))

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

const PICKS = 'The picked runs could not be loaded. The charts show the'
const messages = () => useAlertsStore().alerts.map((alert) => alert.message)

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

  test('is not that of the former subject while the picks load', async () => {
    const store = useTaskRunsStore()
    await asked[0].answer()
    store.pickByIds(['a'], undefined)
    await nextTick()
    // The same subject, of which nothing is wrong
    expect(title()).toBe('first')
    await change({ subject: 'second' })
    expect(title()).toBeUndefined()
    expect(display.displays.value ?? []).toEqual([])
    expect(asked).toHaveLength(1)

    store.setPickState(['a'], 'failed')
    await nextTick()
    expect(asked).toHaveLength(2)
    await asked[1].answer()
    expect(title()).toBe('second')

    // Nothing waits for a second try
    store.setPickState(['a'], 'retrying')
    await change({ subject: 'third' })
    await asked[2].answer()
    expect(title()).toBe('third')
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

test('has no display of a former node when the new one has none', async () => {
  subject.value = 'first'
  picks.value = []
  const display = scope.run(cases['of a node'])!
  await asked[0].answer()
  expect(display.displayConfig.value?.title).toBe('first')
  subject.value = 'second'
  await nextTick()
  await asked[1].answerNothing()
  expect(display.displayConfig.value).toBeNull()
})

describe('the message of a failed request', () => {
  beforeEach(() => {
    subject.value = 'first'
    picks.value = []
  })

  async function change(to: { subject?: string; picks?: string[] }) {
    if (to.subject) subject.value = to.subject
    if (to.picks) picks.value = to.picks
    await nextTick()
  }

  const create = (role?: DisplayRole) => () =>
    useDisplayConfigFilter(
      'https://example.test/rest',
      () => ({ filterId: subject.value }),
      picks,
      role,
    )

  test('goes with the next answer, and comes with a new failure', async () => {
    scope.run(create())
    await asked[0].fail()
    expect(messages()).toEqual(['Could not load the data of this display.'])

    await change({ subject: 'second' })
    await asked[1].answer()
    expect(messages()).toEqual([])

    await change({ subject: 'third' })
    await asked[2].fail()
    expect(messages()).toHaveLength(1)
    // Also after the user has closed it
    useAlertsStore().removeAlert(useAlertsStore().alerts[0].id)
    await change({ subject: 'fourth' })
    await asked[3].fail()
    expect(messages()).toHaveLength(1)
  })

  test('says that the picks failed when the earlier display stays', async () => {
    scope.run(create())
    await asked[0].answer()
    await change({ picks: ['a'] })
    await asked[1].fail()
    expect(messages()).toEqual([`${PICKS} earlier choice.`])

    // Back to what is on screen: nothing is missing when that fails too
    await change({ picks: [] })
    await asked[2].fail()
    expect(messages()).toEqual([])
  })

  test('is one for several loaders, and stays while one still fails', async () => {
    scope.run(create())
    scope.run(create())
    await asked[0].fail()
    await asked[1].fail()
    expect(messages()).toHaveLength(1)

    await change({ subject: 'second' })
    await asked[2].answer()
    expect(messages()).toHaveLength(1)
    await asked[3].answer()
    expect(messages()).toEqual([])
  })

  test('goes with the display that it was about', async () => {
    const window = effectScope()
    window.run(create())
    await asked[0].fail()
    window.stop()
    expect(messages()).toEqual([])
  })

  test.each([
    ['overview' as const, /full period/],
    ['profile' as const, /^The vertical profile could not be loaded/],
  ])('says what of the %s failed, not the display', async (role, text) => {
    scope.run(create(role))
    await asked[0].fail()
    expect(messages()).toEqual([expect.stringMatching(text)])
  })

  test('is not there when the earlier overview stays', async () => {
    scope.run(create('overview'))
    await asked[0].answer()
    await change({ picks: ['a'] })
    await asked[1].fail()
    expect(messages()).toEqual([])
  })

  test('asks nothing again for a grid when the picks change', async () => {
    const grid = { x: 1, y: 2 }
    const getGrid = vi
      .spyOn(PiWebserviceProvider.prototype, 'getTimeSeriesGridActions')
      .mockRejectedValue(new Error('offline'))
    scope.run(() =>
      useDisplayConfigFilter(
        'https://example.test/rest',
        () => grid as never,
        picks,
        'profile',
      ),
    )
    await flush()
    await change({ picks: ['a'] })
    await flush()
    expect(getGrid).toHaveBeenCalledOnce()
    expect(messages()).toEqual([
      expect.stringMatching(/^The vertical profile could not be loaded/),
    ])
  })

  test.each([
    ['display', [0, 1]],
    ['overview', [1, 0]],
  ])('is one when both fail, the %s first', async (_, order) => {
    scope.run(() => {
      const { hasFailed } = create()()
      useDisplayConfigFilter(
        'https://example.test/rest',
        () => ({ filterId: subject.value }),
        picks,
        'overview',
        hasFailed,
      )
    })
    for (const index of order) await asked[index].fail()
    await nextTick()
    expect(messages()).toEqual(['Could not load the data of this display.'])

    // The overview has its own message once the display is there
    await change({ subject: 'second' })
    await asked[2].answer()
    await asked[3].fail()
    expect(messages()).toEqual([expect.stringMatching(/full period/)])
  })
})
