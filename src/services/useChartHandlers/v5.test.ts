import { afterEach, describe, expect, it, vi } from 'vitest'
import { systemTimeAuthority } from '@/services/system-time'
import { createV5ChartGroup } from './v5'

describe('createV5ChartGroup clock', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('initializes and ticks its shared clock from FEWS systemTimeAuthority', () => {
    let fewsNow = Date.UTC(2026, 11, 24, 15, 0)
    vi.spyOn(systemTimeAuthority, 'now').mockImplementation(
      () => new Date(fewsNow),
    )

    const group = createV5ChartGroup()
    expect(group.clock.time.get()).toBe(fewsNow)

    fewsNow = Date.UTC(2026, 11, 24, 15, 30)
    group.clock.tick()
    expect(group.clock.time.get()).toBe(fewsNow)
  })
})
