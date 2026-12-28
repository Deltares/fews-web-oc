import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { systemTimeAuthority } from '@/services/system-time'
import {
  createV5ChartGroup,
  initializeV5ElevationScale,
  initializeV5TimeScale,
  resetTimeScaleDomain,
  updateBrushSelection,
  updateTimeScaleDomain,
} from './v5'

describe('v5 chart group synchronization', () => {
  it('initializes elevation independently and preserves interactive domains', () => {
    const group = createV5ChartGroup()
    initializeV5ElevationScale(group, {
      kind: 'value',
      domain: [-10, 100],
      defaultDomain: [-20, 120],
      reverse: true,
      nice: false,
    })
    expect(group.elevationScale.domain.get()).toEqual([-10, 100])
    expect(group.elevationScale.options.get().resolved).toMatchObject({
      defaultDomain: [-20, 120],
      reverse: true,
      nice: false,
      includeZero: false,
    })
    group.elevationScale.update({ domain: [20, 40] })
    initializeV5ElevationScale(group, { kind: 'value', domain: [0, 200] })
    expect(group.elevationScale.domain.get()).toEqual([20, 40])
    expect(group.timeScale.domain.get()).toEqual([0, 1])
    expect(group.pointer.by).toBe('x')
    expect(group.elevationPointer.by).toBe('y')
    expect(createV5ChartGroup().elevationScale).not.toBe(group.elevationScale)
  })

  it('shares time domains and brush selections within a chart group', () => {
    const group = createV5ChartGroup()
    const fullDomain: [Date, Date] = [
      new Date('2025-01-01T00:00:00Z'),
      new Date('2025-01-02T00:00:00Z'),
    ]
    const selectedDomain: [Date, Date] = [
      new Date('2025-01-01T06:00:00Z'),
      new Date('2025-01-01T18:00:00Z'),
    ]

    initializeV5TimeScale(group, 'timeScale', fullDomain)
    initializeV5TimeScale(group, 'brushTimeScale', fullDomain)
    updateBrushSelection(group, selectedDomain)

    expect(group.timeScale.domain.get()).toEqual(
      fullDomain.map((date) => date.getTime()),
    )
    expect(group.selection.selection.get()?.ranges).toEqual([
      {
        scale: group.brushTimeScale,
        axis: 'x',
        range: selectedDomain.map((date) => date.getTime()),
      },
    ])

    updateTimeScaleDomain(group.timeScale, selectedDomain)

    expect(group.timeScale.domain.get()).toEqual(
      selectedDomain.map((date) => date.getTime()),
    )
    updateBrushSelection(group, undefined)
    expect(group.selection.selection.get()).toBeUndefined()
  })

  it('keeps an equal brush selection when echoing a truncated domain', () => {
    const group = createV5ChartGroup()
    group.selection.setSelection({
      mode: 'x',
      ranges: [
        { scale: group.brushTimeScale, axis: 'x', range: [1000.4, 2000.7] },
      ],
    })
    const before = group.selection.selection.get()

    updateBrushSelection(group, [new Date(1000), new Date(2000)])

    expect(group.selection.selection.get()).toBe(before)
  })

  it('preserves zoom and the full domain when reapplying the same configured period', () => {
    const group = createV5ChartGroup()
    const firstDomain: [Date, Date] = [
      new Date('2025-01-01T00:00:00Z'),
      new Date('2025-01-02T00:00:00Z'),
    ]
    const laterDomain: [Date, Date] = [
      new Date('2025-02-01T00:00:00Z'),
      new Date('2025-02-02T00:00:00Z'),
    ]

    initializeV5TimeScale(group, 'timeScale', firstDomain)
    updateTimeScaleDomain(group.timeScale, laterDomain)
    initializeV5TimeScale(group, 'timeScale', firstDomain)

    expect(group.timeScale.domain.get()).toEqual(
      laterDomain.map((date) => date.getTime()),
    )
    expect(group.timeScale.options.get().resolved.defaultDomain).toEqual(
      firstDomain.map((date) => date.getTime()),
    )
  })

  it.each(['timeScale', 'brushTimeScale'] as const)(
    'updates %s when the configured period changes, but preserves zoom on equivalent config refreshes',
    (scale) => {
      const group = createV5ChartGroup()
      const initial: [Date, Date] = [new Date(1000), new Date(5000)]
      const zoomed: [Date, Date] = [new Date(2000), new Date(3000)]
      const next: [Date, Date] = [new Date(10000), new Date(20000)]

      initializeV5TimeScale(group, scale, initial)
      updateTimeScaleDomain(group[scale], zoomed)
      initializeV5TimeScale(group, scale, [new Date(1000), new Date(5000)])
      expect(group[scale].domain.get()).toEqual([2000, 3000])

      // The time scale keeps a zoom until it is reset, the brush overview
      // shows its whole period
      initializeV5TimeScale(group, scale, next)
      expect(group[scale].domain.get()).toEqual(
        scale === 'timeScale' ? [2000, 3000] : [10000, 20000],
      )
      expect(group[scale].options.get().resolved.defaultDomain).toEqual([
        10000, 20000,
      ])

      updateTimeScaleDomain(group[scale], [new Date(12000), new Date(15000)])
      initializeV5TimeScale(group, scale, next)
      expect(group[scale].domain.get()).toEqual([12000, 15000])
    },
  )

  it('follows a running period, keeps a zoom and follows again after a reset', () => {
    const group = createV5ChartGroup()
    const minute = 60_000

    initializeV5TimeScale(group, 'timeScale', [
      new Date(0),
      new Date(10 * minute),
    ])
    initializeV5TimeScale(group, 'timeScale', [
      new Date(minute),
      new Date(11 * minute),
    ])
    expect(group.timeScale.domain.get()).toEqual([minute, 11 * minute])

    updateTimeScaleDomain(group.timeScale, [
      new Date(2 * minute),
      new Date(3 * minute),
    ])
    initializeV5TimeScale(group, 'timeScale', [
      new Date(2 * minute),
      new Date(12 * minute),
    ])
    expect(group.timeScale.domain.get()).toEqual([2 * minute, 3 * minute])

    resetTimeScaleDomain(group.timeScale)
    expect(group.timeScale.domain.get()).toEqual([2 * minute, 12 * minute])
    expect(group.timeScale.options.get().explicit.domain).toBeUndefined()
  })

  it('moves the brush overview with a running period, even when its domain differs', () => {
    const group = createV5ChartGroup()
    const minute = 60_000
    initializeV5TimeScale(group, 'brushTimeScale', [
      new Date(0),
      new Date(10 * minute),
    ])
    updateTimeScaleDomain(group.brushTimeScale, [
      new Date(2 * minute),
      new Date(3 * minute),
    ])

    initializeV5TimeScale(group, 'brushTimeScale', [
      new Date(minute),
      new Date(11 * minute),
    ])

    expect(group.brushTimeScale.domain.get()).toEqual([minute, 11 * minute])
  })

  it('resets the time scale to its default domain', () => {
    const group = createV5ChartGroup()
    initializeV5TimeScale(group, 'timeScale', [new Date(1000), new Date(5000)])
    updateTimeScaleDomain(group.timeScale, [new Date(2000), new Date(3000)])

    resetTimeScaleDomain(group.timeScale)

    expect(group.timeScale.domain.get()).toEqual([1000, 5000])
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

afterEach(() => {
  vi.restoreAllMocks()
})
