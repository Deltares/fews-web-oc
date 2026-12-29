import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vite-plus/test'
import { useShownRunsStore } from './shownRuns'

describe('useShownRunsStore', () => {
  beforeEach(() => setActivePinia(createPinia()))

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
})
