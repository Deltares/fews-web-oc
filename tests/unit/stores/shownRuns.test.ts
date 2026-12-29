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
