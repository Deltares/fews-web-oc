import { describe, expect, it, vi } from 'vite-plus/test'
import { createClickOutcomes, type ClickOutcome } from '@/lib/ssd/clickOutcomes'

const single = 'LEFTSINGLECLICK'
const dashboard = 'WEBOCDASHBOARD'

function setup() {
  const onFailed = vi.fn()
  const add = createClickOutcomes(onFailed)
  const answer = (
    clickType: string,
    outcome: ClickOutcome,
    objectId = 'gate',
  ) => add({ panelId: 'panel', objectId, clickType }, outcome)
  return { onFailed, answer }
}

describe('the outcomes of a click', () => {
  it.each<[ClickOutcome, ClickOutcome, number]>([
    ['worked', 'worked', 0],
    ['worked', 'failed', 0],
    ['failed', 'worked', 0],
    ['nothing', 'nothing', 0],
    ['failed', 'nothing', 1],
    ['nothing', 'failed', 1],
    ['failed', 'failed', 1],
  ])('%s and %s: %i messages', (first, second, count) => {
    const { onFailed, answer } = setup()
    answer(single, first)
    expect(onFailed).not.toHaveBeenCalled()
    answer(dashboard, second)
    expect(onFailed).toHaveBeenCalledTimes(count)
  })

  it('are kept apart for each object and each click', () => {
    const { onFailed, answer } = setup()
    answer(single, 'failed')
    answer(single, 'worked', 'pump')
    answer(single, 'worked')
    answer(dashboard, 'failed', 'pump')
    expect(onFailed).not.toHaveBeenCalled()
    answer(dashboard, 'failed')
    expect(onFailed).toHaveBeenCalledExactlyOnceWith('gate')
    answer(dashboard, 'failed')
    expect(onFailed).toHaveBeenCalledTimes(1)
  })
})
