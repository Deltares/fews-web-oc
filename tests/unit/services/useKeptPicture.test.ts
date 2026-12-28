import { createPinia, setActivePinia } from 'pinia'
import { effectScope, nextTick, ref, shallowRef, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type { Layer } from '@deltares/fews-wms-requests'
import type { TaskRun } from '@/lib/taskruns'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import { useKeptPicture } from '@/services/useKeptPicture'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<object>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

const at = (time: string) => new Date(`2026-12-26T${time}:00Z`)
const rain = (time: string, more = {}): AnimatedRasterLayerOptions => ({
  name: 'rain',
  time: at(time),
  useLastValue: true,
  elevation: 0,
  taskRunId: undefined,
  ensembleSelection: undefined,
  ...more,
})

/** What FEWS says of the layer, of the run that started at this time */
const dataOf = (run?: string, first = '01:00', last = '23:00') =>
  ({
    name: 'rain',
    times: ['01:00', '18:00', '23:00'].map((time) => at(time).toISOString()),
    firstValueTime: at(first).toISOString(),
    lastValueTime: at(last).toISOString(),
    keywordList: run ? [{ forecastTime: at(run).toISOString() }] : [],
  }) as unknown as Layer

const runOf = (timeZero: string, first = '01:00', last = '23:00') =>
  ({
    taskRunId: `run ${timeZero}`,
    workflowId: 'Rain',
    timeZeroTimestamp: at(timeZero).getTime(),
    outputStartTimestamp: at(first).getTime(),
    outputEndTimestamp: at(last).getTime(),
  }) as TaskRun

let scope: EffectScope
beforeEach(() => {
  vi.useFakeTimers()
  setActivePinia(createPinia())
  scope = effectScope()
})
afterEach(() => {
  scope.stop()
  vi.useRealTimers()
})

function setup(run?: string) {
  const state = {
    layerName: ref('rain'),
    capabilities: shallowRef<Layer>(dataOf(run)),
    isDataRequested: ref(false),
    taskRunId: ref<string>(),
    requested: shallowRef<AnimatedRasterLayerOptions>(rain('17:00')),
    picture: shallowRef<AnimatedRasterLayerOptions | undefined>(rain('17:00')),
    isLayerShown: ref(true),
    isStreamline: ref(false),
    isTimeBusy: ref(false),
    isMapHidden: ref(false),
    elevationUnit: '',
    fetchRunOfLayer: vi.fn(async (): Promise<TaskRun | undefined> => undefined),
  }
  const compare = scope.run(() => useKeptPicture(state))!
  /** As the layer of the kept picture does */
  function load(isSame = false) {
    compare.onDrawn()
    compare.onRequest(isSame)
  }
  async function keepAndMoveOn() {
    compare.keep()
    await nextTick()
    load()
    compare.onDrawn(compare.layer.value)
    state.requested.value = rain('18:00')
    await nextTick()
  }
  return {
    ...state,
    ...compare,
    /** What FEWS says of the chosen run, and of that of the kept picture */
    data: state.capabilities,
    keptData: compare.capabilities,
    load,
    keepAndMoveOn,
  }
}

describe('useKeptPicture', () => {
  it('keeps what is drawn, which can be shown once it is loaded', async () => {
    const map = setup()
    map.requested.value = rain('18:00')
    expect(map.canKeep.value).toBe(true)
    map.keep()
    await nextTick()
    expect(map.layer.value).toEqual(rain('17:00'))
    expect(map.status.value).toBe('loading')
    map.isWanted.value = true
    expect(map.isShown.value).toBe(false)
    map.load()
    map.onDrawn(map.layer.value)
    expect(map.status.value).toBe('ready')
    expect(map.isShown.value).toBe(true)
  })

  it.each([
    [
      'no picture',
      (map: ReturnType<typeof setup>) => (map.picture.value = undefined),
    ],
    [
      'streamlines',
      (map: ReturnType<typeof setup>) => (map.isStreamline.value = true),
    ],
    [
      'the layer off',
      (map: ReturnType<typeof setup>) => (map.isLayerShown.value = false),
    ],
    [
      'another layer',
      (map: ReturnType<typeof setup>) => (map.layerName.value = 'snow'),
    ],
  ])('keeps nothing with %s', (_, change) => {
    const map = setup()
    change(map)
    expect(map.canKeep.value).toBe(false)
    map.keep()
    expect(map.kept.value).toBeUndefined()
  })

  it('asks nothing for another time, and again for another period', async () => {
    const map = setup()
    await map.keepAndMoveOn()
    const { value: before } = map.layer
    map.requested.value = rain('19:00')
    await nextTick()
    expect(map.layer.value).toBe(before)
    expect(map.status.value).toBe('ready')

    map.isWanted.value = true
    map.requested.value = rain('19:00', { aggregationLabel: '6 hours' })
    await nextTick()
    expect(map.layer.value).toEqual(
      rain('17:00', { aggregationLabel: '6 hours' }),
    )
    // Not the picture of the former period
    expect(map.status.value).toBe('loading')
    expect(map.isShown.value).toBe(false)
    // The map does not go to B by itself
    map.onDrawn(map.layer.value)
    await nextTick()
    expect(map.status.value).toBe('ready')
    expect(map.isShown.value).toBe(false)
  })

  it('says that both are the same', async () => {
    const map = setup()
    await map.keepAndMoveOn()
    map.requested.value = rain('17:00')
    expect(map.status.value).toBe('same')
  })

  it('says that it failed, also after it was there', async () => {
    const map = setup()
    await map.keepAndMoveOn()
    map.load(true)
    expect(map.status.value).toBe('ready')
    map.onFailed()
    expect(map.status.value).toBe('failed')
    map.load(true)
    expect(map.status.value).toBe('loading')
  })

  it('asks again with newer data, not with another run', async () => {
    const map = setup()
    await map.keepAndMoveOn()
    const { value: before } = map.layer
    map.taskRunId.value = 'run'
    map.data.value = { ...dataOf(), title: 'of run' } as Layer
    await nextTick()
    expect(map.layer.value).toBe(before)
    expect(map.keptData.value).toEqual(dataOf())
    expect(map.isOfSameRun.value).toBe(false)
    map.data.value = { ...dataOf(), title: 'of run, newer' } as Layer
    await nextTick()
    expect(map.layer.value).toBe(before)

    map.taskRunId.value = undefined
    map.data.value = dataOf()
    await nextTick()
    expect(map.layer.value).not.toBe(before)
    expect(map.layer.value).toEqual(before)
  })

  it('is paused while the time plays, but not for the first picture', async () => {
    const map = setup()
    map.isTimeBusy.value = true
    map.keep()
    await nextTick()
    expect(map.isPaused.value).toBe(false)
    map.load()
    expect(map.isPaused.value).toBe(true)
    map.requested.value = rain('18:00')
    expect(map.status.value).toBe('waiting')
    map.isTimeBusy.value = false
    expect(map.status.value).toBe('loading')
    map.isMapHidden.value = true
    expect(map.isPaused.value).toBe(true)
  })

  it.each([
    [
      'otherLayer',
      (map: ReturnType<typeof setup>) => (map.layerName.value = 'snow'),
    ],
    [
      'streamlines',
      (map: ReturnType<typeof setup>) => (map.isStreamline.value = true),
    ],
    [
      'timeGone',
      (map: ReturnType<typeof setup>) => {
        map.data.value = dataOf(undefined, '18:00')
      },
    ],
    [
      'timeGone',
      (map: ReturnType<typeof setup>) =>
        (map.data.value = { completelyMissing: true } as Layer),
    ],
  ])('is gone for a reason that is told: %s', async (reason, change) => {
    const map = setup()
    await map.keepAndMoveOn()
    change(map)
    await nextTick()
    expect(map.kept.value).toBeUndefined()
    expect(map.layer.value).toBeUndefined()
    expect(map.note.value).toBe(`keptPicture.gone.${reason}`)
    vi.advanceTimersByTime(6000)
    expect(map.note.value).toBe('')
  })

  it('stays on while the time passes that of B', async () => {
    const map = setup()
    await map.keepAndMoveOn()
    map.isWanted.value = true
    map.requested.value = rain('17:00')
    await nextTick()
    expect(map.status.value).toBe('ready')
    expect(map.isShown.value).toBe(true)
    map.isWanted.value = false
    expect(map.status.value).toBe('same')
  })

  it('is not the same once only the map was refreshed', async () => {
    const map = setup('06:00')
    await map.keepAndMoveOn()
    const { value: before } = map.layer
    map.requested.value = rain('17:00')
    expect(map.status.value).toBe('same')
    // A rerun with the same T0 looks like this as well
    map.data.value = dataOf('06:00')
    await nextTick()
    expect(map.layer.value).toBe(before)
    expect(map.status.value).toBe('ready')
    map.load(true)
    map.onDrawn(map.layer.value)
    expect(map.status.value).toBe('same')
  })

  describe('when there is a newer run', () => {
    /** FEWS has still said the same run after the picture had come */
    async function setupCertain() {
      const map = setup('06:00')
      await map.keepAndMoveOn()
      map.data.value = dataOf('06:00')
      await nextTick()
      return map
    }

    it('keeps the loaded picture, under the name of its run', async () => {
      const map = await setupCertain()
      const { value: before } = map.layer
      map.data.value = dataOf('12:00')
      map.requested.value = rain('17:00')
      await nextTick()
      expect(map.layer.value).toBe(before)
      expect(map.isPaused.value).toBe(true)
      // The same time of another run
      expect(map.status.value).toBe('ready')
      expect(map.isOfSameRun.value).toBe(false)
      expect(map.keptData.value).toEqual(dataOf('06:00'))
      expect(map.name.value).toMatch(/^T0 /)
      expect(map.title.value).toMatch(/ · T0 \d\d:00$/)
      map.data.value = dataOf('12:00', '01:00', '18:00')
      await nextTick()
      expect(map.layer.value).toBe(before)
    })

    it.each([
      ['the map moves', (map: ReturnType<typeof setup>) => map.onDrawn()],
      [
        'the period changes',
        (map: ReturnType<typeof setup>) =>
          (map.requested.value = rain('18:00', { aggregationLabel: '1 h' })),
      ],
    ])('is gone as soon as %s', async (_, change) => {
      const map = await setupCertain()
      map.data.value = dataOf('12:00')
      await nextTick()
      change(map)
      await nextTick()
      expect(map.kept.value).toBeUndefined()
      expect(map.note.value).toBe('keptPicture.gone.newerRun')
    })

    it.each([
      ['is loading', (map: ReturnType<typeof setup>) => map.load(true)],
      [
        'came after the last answer about the run',
        (map: ReturnType<typeof setup>) => {
          map.load()
          map.onDrawn(map.layer.value)
        },
      ],
      ['failed', (map: ReturnType<typeof setup>) => map.onFailed()],
    ])('is gone when it %s', async (_, change) => {
      const map = await setupCertain()
      change(map)
      map.data.value = dataOf('12:00')
      await nextTick()
      expect(map.kept.value).toBeUndefined()
    })

    it('is not certain by an answer that was asked for before', async () => {
      const map = await setupCertain()
      map.load()
      map.isDataRequested.value = true
      map.onDrawn(map.layer.value)
      map.isDataRequested.value = false
      map.data.value = dataOf('06:00')
      await nextTick()
      map.data.value = dataOf('12:00')
      await nextTick()
      expect(map.note.value).toBe('keptPicture.gone.newerRun')
    })

    it('is not asked for again without newer data', async () => {
      const map = await setupCertain()
      const { value: before } = map.layer
      map.data.value = dataOf('06:00')
      await nextTick()
      expect(map.layer.value).toBe(before)
      map.data.value = dataOf('06:00', '01:00', '18:00')
      await nextTick()
      expect(map.layer.value).not.toBe(before)
    })
  })

  describe('with a run that FEWS has an id of', () => {
    async function setupPinned(run: TaskRun | undefined = runOf('06:00')) {
      const map = setup('06:00')
      map.fetchRunOfLayer.mockResolvedValue(run)
      await map.keepAndMoveOn()
      await vi.advanceTimersByTimeAsync(0)
      map.load()
      map.onDrawn(map.layer.value)
      return map
    }

    it('asks for that run, and looks it up once', async () => {
      const map = await setupPinned()
      expect(map.layer.value?.taskRunId).toBe('run 06:00')
      expect(map.name.value).not.toContain('T0')
      expect(map.isOfSameRun.value).toBe(true)
      map.requested.value = rain('17:00')
      expect(map.status.value).toBe('same')
      map.data.value = dataOf('12:00')
      await nextTick()
      expect(map.fetchRunOfLayer).toHaveBeenCalledTimes(1)
    })

    it('stays that run after a newer one, also when it is asked again', async () => {
      const map = await setupPinned()
      const { value: before } = map.layer
      map.data.value = dataOf('12:00', '18:00')
      await nextTick()
      expect(map.layer.value).toBe(before)
      expect(map.isPaused.value).toBe(false)
      expect(map.isOfSameRun.value).toBe(false)
      expect(map.name.value).toMatch(/ · T0 \d\d:00$/)
      map.onDrawn()
      map.requested.value = rain('18:00', { aggregationLabel: '1 hour' })
      await nextTick()
      expect(map.layer.value).toEqual(
        rain('17:00', { aggregationLabel: '1 hour', taskRunId: 'run 06:00' }),
      )
    })

    it('does not call a rerun with the same T0 the same', async () => {
      const map = await setupPinned()
      map.requested.value = rain('17:00')
      map.data.value = dataOf('06:00')
      await nextTick()
      expect(map.status.value).toBe('ready')
      map.load()
      map.onDrawn(map.layer.value)
      expect(map.status.value).toBe('ready')
      // The run itself, chosen by the user
      map.taskRunId.value = 'run 06:00'
      map.requested.value = rain('17:00', { taskRunId: 'run 06:00' })
      expect(map.status.value).toBe('same')
    })

    it.each([
      ['no run', undefined],
      ['another run by now', runOf('12:00')],
      ['a time before the run', runOf('06:00', '18:00')],
      ['a time after the run', runOf('06:00', '01:00', '16:00')],
      ['no output period', { ...runOf('06:00'), outputEndTimestamp: null }],
    ])('stays of the current run with %s', async (_, run) => {
      const map = setup('06:00')
      map.fetchRunOfLayer.mockResolvedValue(run)
      await map.keepAndMoveOn()
      await vi.advanceTimersByTimeAsync(0)
      expect(map.layer.value?.taskRunId).toBeUndefined()
      expect(map.status.value).toBe('ready')
    })

    it.each([
      ['first', runOf('06:00', '17:00')],
      ['last', runOf('06:00', '01:00', '17:00')],
    ])('has the id at the %s time of the output', async (_, run) => {
      const map = await setupPinned(run)
      expect(map.layer.value?.taskRunId).toBe('run 06:00')
    })

    it.each([
      ['3 hours', '14:00', 'run 06:00'],
      ['3 hours', '15:00', undefined],
      ['to Display Time', '06:00', 'run 06:00'],
      ['to Display Time', '07:00', undefined],
      ['of the season', '01:00', undefined],
    ])('a sum of %s with output from %s', async (sum, first, id) => {
      const map = setup('06:00')
      map.fetchRunOfLayer.mockResolvedValue(runOf('06:00', first))
      map.requested.value = rain('17:00', { aggregationLabel: sum })
      map.keep()
      await vi.advanceTimersByTimeAsync(0)
      expect(map.layer.value?.aggregationLabel).toBe(sum)
      expect(map.layer.value?.taskRunId).toBe(id)
    })

    it.each([
      ['at once', () => {}],
      [
        'after a newer run',
        (map: ReturnType<typeof setup>) => (map.data.value = dataOf('12:00')),
      ],
      // As after a rerun
      [
        'after a refresh',
        (map: ReturnType<typeof setup>) => (map.data.value = dataOf('06:00')),
      ],
      [
        'after a chosen run',
        (map: ReturnType<typeof setup>) => {
          map.taskRunId.value = 'other'
          map.data.value = dataOf('12:00')
        },
      ],
      // The map can have a rerun before the refresh that tells of it
      [
        'after another time',
        (map: ReturnType<typeof setup>) => {
          map.requested.value = rain('19:00')
          map.onMapRequest()
        },
      ],
    ])('is gone for a longer sum %s', async (_, change) => {
      const map = await setupPinned(runOf('06:00', '15:00'))
      change(map)
      await nextTick()
      expect(map.layer.value?.taskRunId).toBe('run 06:00')
      map.requested.value = rain('18:00', { aggregationLabel: '6 hours' })
      await nextTick()
      expect(map.kept.value).toBeUndefined()
      expect(map.note.value).toBe('keptPicture.gone.sumNotInRun')
    })

    it('keeps the id with another level, range, unit or while it plays', async () => {
      const map = await setupPinned()
      map.isTimeBusy.value = true
      for (const more of [
        { elevation: 5 },
        { colorScaleRange: '0,50' },
        { useDisplayUnits: true },
        { style: 'reds' },
        { aggregationLabel: '6 hours' },
      ]) {
        map.requested.value = rain('19:00', more)
        await nextTick()
        expect(map.layer.value?.taskRunId).toBe('run 06:00')
      }
    })

    it('knows of a rerun that came before the answer', async () => {
      const map = setup('06:00')
      let answer = (_: TaskRun) => {}
      map.fetchRunOfLayer.mockReturnValue(
        new Promise((resolve) => (answer = resolve)),
      )
      await map.keepAndMoveOn()
      map.data.value = dataOf('06:00')
      map.onMapRequest()
      await nextTick()
      // The map moves, so both are asked for
      map.load()
      map.onDrawn(map.layer.value)
      answer(runOf('06:00'))
      await vi.advanceTimersByTimeAsync(0)
      expect(map.layer.value?.taskRunId).toBe('run 06:00')
      expect(map.canMapDiffer.value).toBe(true)
    })

    it('is of its run when a newer one came before the answer', async () => {
      const map = setup('06:00')
      let answer = (_: TaskRun) => {}
      map.fetchRunOfLayer.mockReturnValue(
        new Promise((resolve) => (answer = resolve)),
      )
      await map.keepAndMoveOn()
      map.data.value = dataOf('06:00')
      await nextTick()
      map.data.value = dataOf('12:00')
      await nextTick()
      expect(map.isPaused.value).toBe(true)
      answer(runOf('06:00'))
      await vi.advanceTimersByTimeAsync(0)
      expect(map.layer.value?.taskRunId).toBe('run 06:00')
      expect(map.isPaused.value).toBe(false)
    })

    it('waits with the id until the time rests', async () => {
      const map = setup('06:00')
      let answer = (_: TaskRun) => {}
      map.fetchRunOfLayer.mockReturnValue(
        new Promise((resolve) => (answer = resolve)),
      )
      await map.keepAndMoveOn()
      map.isTimeBusy.value = true
      answer(runOf('06:00'))
      await vi.advanceTimersByTimeAsync(0)
      expect(map.status.value).toBe('ready')
      map.isTimeBusy.value = false
      await vi.advanceTimersByTimeAsync(0)
      expect(map.layer.value?.taskRunId).toBe('run 06:00')
    })

    it('is not called the same once the map asked again', async () => {
      const map = await setupPinned()
      map.requested.value = rain('17:00')
      expect(map.status.value).toBe('same')
      map.onMapRequest()
      expect(map.status.value).toBe('ready')
      // What is known of the data is still of both
      expect(map.canMapDiffer.value).toBe(false)
      map.data.value = dataOf('06:00')
      await nextTick()
      expect(map.canMapDiffer.value).toBe(true)
    })

    it('stays of the current run when the lookup fails', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {})
      const map = setup('06:00')
      map.fetchRunOfLayer.mockRejectedValue(new Error('none'))
      await map.keepAndMoveOn()
      await vi.advanceTimersByTimeAsync(0)
      expect(error).toHaveBeenCalled()
      expect(map.status.value).toBe('ready')
    })

    it('looks nothing up for a chosen run or without a T0', async () => {
      const chosen = setup('06:00')
      chosen.picture.value = rain('17:00', { taskRunId: 'run' })
      chosen.keep()
      const imported = setup()
      imported.keep()
      expect(chosen.fetchRunOfLayer).not.toHaveBeenCalled()
      expect(imported.fetchRunOfLayer).not.toHaveBeenCalled()
    })

    it('can be used while the answer is slow, which does not take it away', async () => {
      const map = setup('06:00')
      let answer = (_: TaskRun) => {}
      map.fetchRunOfLayer.mockReturnValue(
        new Promise((resolve) => (answer = resolve)),
      )
      await map.keepAndMoveOn()
      map.isWanted.value = true
      expect(map.isShown.value).toBe(true)
      answer(runOf('06:00'))
      await vi.advanceTimersByTimeAsync(0)
      expect(map.isShown.value).toBe(true)
      map.isWanted.value = false
      await vi.advanceTimersByTimeAsync(0)
      expect(map.layer.value?.taskRunId).toBe('run 06:00')
    })

    it('leaves another picture alone when the answer is late', async () => {
      const map = setup('06:00')
      let answer = (_: TaskRun) => {}
      map.fetchRunOfLayer.mockReturnValueOnce(
        new Promise((resolve) => (answer = resolve)),
      )
      await map.keepAndMoveOn()
      map.picture.value = rain('18:00')
      map.keep()
      answer(runOf('06:00'))
      await vi.advanceTimersByTimeAsync(0)
      expect(map.layer.value).toEqual(rain('18:00'))
    })
  })

  describe('without an id, while the map has a chosen run', () => {
    async function setupOther() {
      const map = setup('06:00')
      await map.keepAndMoveOn()
      map.taskRunId.value = 'run'
      map.data.value = dataOf('03:00')
      await nextTick()
      return map
    }

    it('stays as long as it is on the map', async () => {
      const map = await setupOther()
      expect(map.status.value).toBe('ready')
      expect(map.isPaused.value).toBe(true)
      map.data.value = dataOf('03:00', '01:00', '18:00')
      await nextTick()
      expect(map.status.value).toBe('ready')
      // The current run again
      map.taskRunId.value = undefined
      map.data.value = dataOf('06:00')
      await nextTick()
      expect(map.status.value).toBe('ready')
      expect(map.isPaused.value).toBe(false)
    })

    it.each([
      ['the map moves', (map: ReturnType<typeof setup>) => map.onDrawn()],
      ['it fails', (map: ReturnType<typeof setup>) => map.onFailed()],
      [
        'the period changes',
        (map: ReturnType<typeof setup>) =>
          (map.requested.value = rain('18:00', { aggregationLabel: '1 hour' })),
      ],
    ])('is gone as soon as %s', async (_, change) => {
      const map = await setupOther()
      change(map)
      await nextTick()
      expect(map.kept.value).toBeUndefined()
      expect(map.note.value).toBe('keptPicture.gone.unknownRun')
    })

    it('may still come when it was asked for before', async () => {
      const map = setup('06:00')
      map.keep()
      await nextTick()
      map.load()
      map.taskRunId.value = 'run'
      map.requested.value = rain('17:00', { taskRunId: 'run' })
      map.data.value = dataOf('03:00')
      await nextTick()
      expect(map.status.value).toBe('loading')
      map.onDrawn(map.layer.value)
      await nextTick()
      expect(map.kept.value).toBeDefined()
      expect(map.status.value).toBe('ready')
    })
  })
})
