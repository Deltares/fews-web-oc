import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it } from 'vite-plus/test'
import { useShownRunsStore } from '@/stores/shownRuns'

beforeEach(() => setActivePinia(createPinia()))

it('has no number that another run has in one of the charts', () => {
  const store = useShownRunsStore()
  store.setRuns('left', [
    ['a', 1],
    ['b', 2],
  ])
  store.setRuns('right', [
    ['a', 1],
    ['c', 2],
  ])
  expect(store.getNumber('a')).toBe(1)
  expect(store.getNumber('b')).toBeUndefined()
  expect(store.getNumber('c')).toBeUndefined()

  store.setRuns('right', [])
  expect(store.getNumber('b')).toBe(2)
})

it('has the number of a run in the charts, until they close', () => {
  const store = useShownRunsStore()
  store.setRuns('left', [
    ['run-a', 1],
    ['run-b', 2],
  ])
  expect(store.getNumber('run-b')).toBe(2)
  expect(store.getNumber('run-c')).toBeUndefined()
  store.setRuns('left', [])
  expect(store.getNumber('run-b')).toBeUndefined()
})

it('has none when two displays number the run differently', () => {
  const store = useShownRunsStore()
  store.setRuns('left', [['run-a', 1]])
  store.setRuns('right', [['run-a', 1]])
  expect(store.getNumber('run-a')).toBe(1)
  store.setRuns('right', [['run-a', 2]])
  expect(store.getNumber('run-a')).toBeUndefined()
})

it('has the runs of all charts, also without an id, until they close', () => {
  const store = useShownRunsStore()
  const t0 = new Date('2026-12-28T12:00:00Z')
  const now = { taskRunId: 'now', name: 'Coastal', t0 }
  const newer = { name: 'Coastal', t0 }
  store.setRuns('left', [['now', 1]], [now])
  store.setRuns('right', [], [newer])
  expect(store.runs).toEqual([now, newer])
  expect(store.getNumber('now')).toBe(1)
  store.setRuns('left', [])
  store.setRuns('right', [])
  expect(store.runs).toEqual([])
})
