// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { effectScope, nextTick, reactive, ref } from 'vue'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import type { TaskRun } from '@/lib/taskruns'
import type { Series } from '@/lib/timeseries/timeSeries'
import { useTaskRunsStore } from '@/stores/taskRuns'
import { usePreviousRun } from '.'

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  assignColor: vi.fn(),
  releaseColor: vi.fn(),
  route: { path: '' },
}))
const route = reactive(mocks.route)
vi.mock('vue-router', () => ({ useRoute: () => route }))
vi.mock('./findPreviousTaskRun', () => ({ findPreviousTaskRun: mocks.find }))
vi.mock('@/stores/taskRunColors', () => ({
  useTaskRunColorsStore: () => mocks,
}))

const run = (taskRunId: string) =>
  ({
    taskRunId,
    workflowId: 'coastal',
    timeZeroTimestamp: 0,
    dispatchTimestamp: null,
  }) as TaskRun

const series = (key: string, taskRunId: string, name = key) => ({
  id: key,
  name,
  type: 'line',
  dataResources: [key],
  locationId: 'north',
  taskRunId,
})

let scope = effectScope()
beforeEach(() => {
  sessionStorage.clear()
  setActivePinia(createPinia())
  vi.resetAllMocks()
  mocks.find.mockResolvedValue(run('before'))
  scope = effectScope()
})
afterEach(() => scope.stop())

function setup() {
  const config = ref({
    nodeId: 'coast',
    title: 'Station',
    filter: { nodeId: 'coast' },
    subplots: [{ series: [series('flow', 'now')] }],
  } as unknown as DisplayConfig)
  const resources = ref<Record<string, Series>>({
    flow: { header: { identity: 'flow' } } as Series,
  })
  const enabled = ref(true)
  const replacedRunIds = ref<string[]>([])
  const onAsk = vi.fn()
  const previousRun = scope.run(() =>
    usePreviousRun({
      baseUrl: 'fews',
      enabled,
      config,
      charts: () => config.value.subplots as ChartConfig[],
      replacedRunIds,
      series: resources,
      onAsk,
    }),
  )!
  const setSeries = (...items: ReturnType<typeof series>[]) =>
    (config.value = {
      ...config.value,
      subplots: [{ series: items }] as unknown as ChartConfig[],
    })
  const press = async () => {
    previousRun.toggle()
    await vi.dynamicImportSettled()
    await nextTick()
  }
  return {
    ...previousRun,
    config,
    resources,
    enabled,
    replacedRunIds,
    onAsk,
    setSeries,
    press,
  }
}

const picks = () => useTaskRunsStore().selectedTaskRunIds

describe('usePreviousRun', () => {
  it('picks the previous run, that no map goes to, and takes it away', async () => {
    const { isOn, press, onAsk } = setup()
    expect(isOn.value).toBe(false)
    expect(mocks.find).not.toHaveBeenCalled()

    await press()
    expect(picks()).toEqual(['before'])
    expect(useTaskRunsStore().mapTaskRunIds).toEqual([])
    expect(mocks.assignColor).toHaveBeenCalledWith('before')
    expect(isOn.value).toBe(true)
    expect(onAsk).toHaveBeenCalledWith('flow')

    await press()
    expect(picks()).toEqual([])
    expect(mocks.releaseColor).toHaveBeenCalledWith('before')
    expect(isOn.value).toBe(false)
  })

  it('is on again after a reload, for the series it was pressed for', async () => {
    mocks.find.mockResolvedValue(run('before-level'))
    const items = [series('flow', 'now'), series('level', 'now-level')] as const
    const first = setup()
    first.setSeries(...items)
    first.choice.value = 'north|level|0'
    await first.press()
    expect(first.isOn.value).toBe(true)

    // A reload: the address brings the pick back, the rest starts anew
    scope.stop()
    setActivePinia(createPinia())
    useTaskRunsStore().toggleTaskRun(run('before-level'))
    scope = effectScope()
    const second = setup()
    second.setSeries(...items)

    expect(second.isOn.value).toBe(true)
    await second.press()
    expect(picks()).toEqual([])
    expect(mocks.find).toHaveBeenCalledTimes(1)

    // On again: for the same series, not for the one chosen by default
    await second.press()
    expect(mocks.find.mock.calls[1][1]).toBe('now-level')
    expect(picks()).toEqual(['before-level'])
  })

  it('has no second copy of a run that is picked already', async () => {
    const { isOn, press } = setup()
    useTaskRunsStore().toggleTaskRun(run('before'))
    // Nothing known yet: the run can be another one
    expect(isOn.value).toBe(false)
    await press()
    expect(useTaskRunsStore().selectedTaskRuns).toHaveLength(1)
    expect(useTaskRunsStore().mapTaskRunIds).toEqual(['before'])
    expect(isOn.value).toBe(true)
  })

  it('is on for a pick that is known to be the previous run', () => {
    const { isOn } = setup()
    const store = useTaskRunsStore()
    store.toggleTaskRun(run('before'))
    store.previousRunIds.set('now', 'before')
    expect(isOn.value).toBe(true)
    store.clearSelectedTaskRuns()
    expect(isOn.value).toBe(false)
  })

  it('is about the run of the display, not about a picked one', async () => {
    const { press, setSeries, isOn } = setup()
    await press()
    setSeries(series('old', 'before'), series('flow', 'now'))
    expect(isOn.value).toBe(true)
    expect(mocks.find).toHaveBeenCalledTimes(1)
  })

  it.each(['none', 'unknownRun'] as const)(
    'says %s and picks nothing, until the next press',
    async (answer) => {
      mocks.find.mockResolvedValue(answer)
      const { press, state, isOn } = setup()
      await press()
      expect(state.value).toEqual({ type: answer })
      expect(isOn.value).toBe(false)
      expect(picks()).toEqual([])
      await press()
      expect(state.value).toBeUndefined()
      expect(mocks.find).toHaveBeenCalledTimes(1)
    },
  )

  it('says that it failed, and searches again at the next press', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.find.mockRejectedValueOnce(new Error('offline'))
    const { press, state, isOn } = setup()
    await press()
    expect(state.value).toEqual({ type: 'failed' })
    await press()
    expect(state.value).toBeUndefined()
    expect(isOn.value).toBe(true)
  })

  it('forgets a failure when the button is pressed by a tick', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { press, state, isOn } = setup()
    await press()
    await press()
    mocks.find.mockRejectedValueOnce(new Error('offline'))
    await press()
    expect(state.value).toEqual({ type: 'failed' })

    useTaskRunsStore().toggleTaskRun(run('before'))
    expect(isOn.value).toBe(true)
    expect(state.value).toBeUndefined()
    useTaskRunsStore().toggleTaskRun(run('before'))
    expect(state.value).toBeUndefined()
  })

  it('keeps the note while "Try again" searches', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.find.mockRejectedValueOnce(new Error('offline'))
    const { press, state, retry, message } = setup()
    await press()
    expect(message.value).toEqual({ type: 'failed' })
    mocks.find.mockReturnValue(new Promise(() => {}))
    retry()
    expect(state.value).toEqual({ type: 'searching' })
    expect(message.value).toBeUndefined()
  })

  it.each([
    [
      'a tick that is taken away',
      () => {
        useTaskRunsStore().toggleTaskRun(run('other'))
        useTaskRunsStore().toggleTaskRun(run('other'))
      },
    ],
    [
      '"Clear"',
      () => {
        useTaskRunsStore().toggleTaskRun(run('other'))
        useTaskRunsStore().clearSelectedTaskRuns()
      },
    ],
    ['a second press', (chart: ReturnType<typeof setup>) => chart.toggle()],
    [
      'another display',
      (chart: ReturnType<typeof setup>) => {
        chart.config.value = { ...chart.config.value, title: 'Other' }
      },
    ],
    [
      'another page, before its display is there',
      () => {
        route.path = `${route.path}/inland`
      },
    ],
    [
      'another run',
      (chart: ReturnType<typeof setup>) => {
        chart.setSeries(series('flow', 'new'))
      },
    ],
    [
      'the table',
      (chart: ReturnType<typeof setup>) => {
        chart.enabled.value = false
      },
    ],
  ])('stops at %s, and a late answer picks nothing', async (_, act) => {
    let resolve = (_run: TaskRun) => {}
    const promise = new Promise<TaskRun>((settle) => (resolve = settle))
    mocks.find.mockReturnValue(promise)
    const chart = setup()
    chart.toggle()
    expect(chart.isBusy.value).toBe(true)
    act(chart)
    expect(chart.isBusy.value).toBe(false)
    expect(mocks.find.mock.calls[0][2].signal.aborted).toBe(true)
    resolve(run('before'))
    await promise
    await nextTick()
    expect(picks()).toEqual([])
  })

  it('picks nothing for a chart with a newer run than its display', async () => {
    const { press, state, replacedRunIds } = setup()
    replacedRunIds.value = ['now']
    await press()
    expect(state.value).toEqual({ type: 'newerRun' })
    expect(mocks.find).not.toHaveBeenCalled()
  })

  it('says that the display has no series of the run, once it is asked', async () => {
    const { press, state, config, isOn, message } = setup()
    await press()
    expect(state.value).toBeUndefined()
    config.value = { ...config.value, pickedTaskRunIds: ['before'] }
    expect(state.value).toEqual({ type: 'notInDisplay' })
    expect(message.value).toEqual({ type: 'notInDisplay' })
    expect(isOn.value).toBe(true)
  })

  it('says that a series is not in the previous run', async () => {
    const { press, state, setSeries, resources } = setup()
    await press()
    setSeries(series('flow', 'now', 'Flow [1]'), series('raw', 'before'))
    // Not while it is loading
    expect(state.value).toBeUndefined()
    resources.value = {
      ...resources.value,
      raw: { header: { identity: 'raw' } } as Series,
    }
    expect(state.value).toEqual({ type: 'notInRun', series: 'Flow' })
  })

  it('is not there without a filter, or for measurements alone', () => {
    const chart = setup()
    expect(chart.isAvailable.value).toBe(true)
    // Beside a run [1] a task run without number is that of e.g. an import
    chart.config.value = { ...chart.config.value, forecastLegend: '[1] run' }
    chart.setSeries(series('measured', 'import'))
    expect(chart.isAvailable.value).toBe(false)
    chart.config.value = { ...chart.config.value, forecastLegend: undefined }
    chart.setSeries(series('flow', 'now'))
    expect(chart.isAvailable.value).toBe(true)
    chart.config.value = { ...chart.config.value, filter: undefined }
    expect(chart.isAvailable.value).toBe(false)
  })

  it('does not search before a run that was just taken away', async () => {
    const { press, setSeries, config } = setup()
    // Until the display is asked again it still has the series of the pick
    config.value = { ...config.value, pickedTaskRunIds: ['before'] }
    setSeries(series('old', 'before'), series('flow', 'now'))
    await press()
    expect(mocks.find.mock.calls[0][1]).toBe('now')
  })

  it('shows no note for a series that is chosen elsewhere', async () => {
    const { setSeries, chooseSeries, state, choices, resources } = setup()
    resources.value = {
      ...resources.value,
      level: { header: { identity: 'level' } } as Series,
    }
    setSeries(series('flow', 'now'), series('level', 'inland'))
    chooseSeries('level')
    expect(state.value).toBeUndefined()
    expect(choices.value).toEqual([])
  })

  it('closes the choice of the note in another display', async () => {
    mocks.find.mockResolvedValue('none')
    const { press, setSeries, choices, choice, state, config } = setup()
    setSeries(series('flow', 'now'), series('level', 'inland'))
    await press()
    choice.value = choices.value[1].value
    expect(state.value).toEqual({ type: 'choice' })

    config.value = { ...config.value, title: 'Other' }
    expect(state.value).toBeUndefined()
  })

  it('has no note unasked in another display with the same run', async () => {
    const { press, setSeries, choices, state, config, isOn } = setup()
    setSeries(series('flow', 'now'), series('level', 'inland'))
    await press()
    expect(state.value).toEqual({ type: 'choice' })

    config.value = { ...config.value, title: 'Other' }
    expect(isOn.value).toBe(true)
    expect(state.value).toBeUndefined()
    expect(choices.value).toEqual([])
  })

  it('has a choice for a display with several runs', async () => {
    mocks.find.mockResolvedValue('none')
    const { press, setSeries, choices, choice, state, onAsk, resources } =
      setup()
    resources.value = {
      ...resources.value,
      level: { header: { identity: 'level' } } as Series,
    }
    setSeries(series('flow', 'now'), series('level', 'inland'))
    expect(choices.value).toEqual([])
    await press()
    expect(choices.value.map(({ label }) => label)).toEqual(['flow', 'level'])

    choice.value = choices.value[1].value
    await nextTick()
    expect(state.value).toEqual({ type: 'choice' })
    expect(onAsk).toHaveBeenLastCalledWith('level')
    await press()
    expect(mocks.find.mock.calls.at(-1)![1]).toBe('inland')
  })
})
