import { describe, expect, it } from 'vite-plus/test'
import { effectScope, nextTick, shallowRef } from 'vue'
import type { SeriesLoadStatus } from '@/lib/timeseries/loadStatus'
import { useLoadedPeriods } from './useLoadedPeriods'

const toPeriod = (end: number): [Date, Date] => [new Date(0), new Date(end)]

const toStatus = (options: Partial<SeriesLoadStatus> = {}) =>
  ({
    keys: ['a', 'b'],
    pendingKeys: [],
    failedKeys: [],
    retryingKeys: [],
    dataKeys: { a: 'series-a', b: 'series-b' },
    retry: () => undefined,
    ...options,
  }) satisfies SeriesLoadStatus

function setup(initial?: SeriesLoadStatus) {
  const status = shallowRef(initial)
  const period = shallowRef(toPeriod(1))
  const getState = effectScope().run(() =>
    useLoadedPeriods(
      () => status.value,
      () => period.value,
    ),
  )!
  return { status, period, getState }
}

describe('useLoadedPeriods', () => {
  it('has the values of another period as loading until the answer', async () => {
    const { status, period, getState } = setup(toStatus())
    expect(getState('a')).toBe('loaded')

    period.value = toPeriod(2)
    status.value = toStatus({ pendingKeys: ['a', 'b'] })
    // Also before the watcher runs
    expect(getState('a')).toBe('loading')
    await nextTick()
    expect(getState('a')).toBe('loading')

    status.value = toStatus({ pendingKeys: ['b'] })
    await nextTick()
    expect(getState('a')).toBe('loaded')
    expect(getState('b')).toBe('loading')

    status.value = toStatus({ failedKeys: ['b'] })
    await nextTick()
    expect(getState('b')).toBe('failed')
  })

  it('keeps the values while the same period loads again, or fails to', async () => {
    const { status, getState } = setup(toStatus())
    await nextTick()
    status.value = toStatus({ pendingKeys: ['a'], failedKeys: ['b'] })
    await nextTick()
    expect(getState('a')).toBe('loaded')
    expect(getState('b')).toBe('loaded')
  })

  it('knows a series by what it asks, not by the key of its request', async () => {
    const { status, getState } = setup(toStatus())
    await nextTick()
    status.value = toStatus({
      pendingKeys: ['a'],
      dataKeys: { a: 'another', b: 'series-b' },
    })
    await nextTick()
    expect(getState('a')).toBe('loading')
  })

  it('has everything as loaded when nothing is known to load', () => {
    expect(setup().getState('a')).toBe('loaded')
  })
})
