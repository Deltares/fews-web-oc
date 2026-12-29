import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createClickOutcomes, type ClickOutcome } from '@/lib/ssd/clickOutcomes'

const single = 'LEFTSINGLECLICK'
const dashboard = 'WEBOCDASHBOARD'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

function setup() {
  const onFailed = vi.fn()
  const { onAsked, onOutcome, stop } = createClickOutcomes(onFailed)
  const action = (clickType: string, objectId: string) => ({
    panelId: 'panel',
    objectId,
    clickType,
  })
  const click = (objectId = 'gate') => {
    onAsked(action(single, objectId))
    onAsked(action(dashboard, objectId))
  }
  const answer = (
    clickType: string,
    outcome: ClickOutcome,
    objectId = 'gate',
  ) => onOutcome(action(clickType, objectId), outcome)
  return { onFailed, click, answer, stop }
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
    const { onFailed, click, answer } = setup()
    click()
    answer(single, first)
    expect(onFailed).not.toHaveBeenCalled()
    answer(dashboard, second)
    vi.advanceTimersByTime(60_000)
    expect(onFailed).toHaveBeenCalledTimes(count)
  })

  it('are kept apart for each object', () => {
    const { onFailed, click, answer } = setup()
    click()
    click('pump')
    answer(single, 'failed')
    answer(single, 'worked', 'pump')
    answer(dashboard, 'failed', 'pump')
    expect(onFailed).not.toHaveBeenCalled()
    answer(dashboard, 'failed')
    expect(onFailed).toHaveBeenCalledExactlyOnceWith('gate')
  })

  it('are of one click each when two clicks are quick', () => {
    const { onFailed, click, answer } = setup()
    click()
    click()
    answer(single, 'failed')
    answer(single, 'failed')
    answer(dashboard, 'worked')
    answer(dashboard, 'worked')
    vi.advanceTimersByTime(60_000)
    expect(onFailed).not.toHaveBeenCalled()
  })

  it('that never come do not shift those of the next clicks', () => {
    const { onFailed, click, answer } = setup()
    click()
    answer(single, 'failed')
    click()
    answer(single, 'worked')
    answer(dashboard, 'worked')
    expect(onFailed).not.toHaveBeenCalled()
    click()
    answer(single, 'failed')
    answer(dashboard, 'failed')
    expect(onFailed).toHaveBeenCalledTimes(1)
    // The first click has failed after all
    vi.advanceTimersByTime(60_000)
    expect(onFailed).toHaveBeenCalledTimes(2)
  })

  it('that come too late, or after the display is gone, say nothing', () => {
    const { onFailed, click, answer, stop } = setup()
    click()
    vi.advanceTimersByTime(60_000)
    expect(onFailed).toHaveBeenCalledTimes(1)
    answer(single, 'failed')
    answer(dashboard, 'failed')
    click()
    stop()
    vi.advanceTimersByTime(60_000)
    expect(onFailed).toHaveBeenCalledTimes(1)
  })
})
