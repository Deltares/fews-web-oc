import { describe, expect, it } from 'vite-plus/test'
import { getRunNotice, type ShownRun } from './shownRun'

const hour = (hour: number) => new Date(Date.UTC(2026, 11, 28, hour))
const run: ShownRun = {
  isCurrent: false,
  timeZero: hour(0),
  workflow: 'Reach model',
  output: { start: hour(3), end: hour(12) },
}
const notice = (more: Partial<Parameters<typeof getRunNotice>[0]> = {}) =>
  getRunNotice({
    run,
    isPicked: true,
    hasOnlyScenarios: false,
    time: hour(6),
    from: more.time ?? hour(6),
    ...more,
  })

describe('getRunNotice', () => {
  it('says nothing of the current run that was not picked', () => {
    expect(notice({ isPicked: false })).toBeUndefined()
  })

  it('warns for a run that is not the current one', () => {
    expect(notice()).toMatchObject({ kind: 'nonCurrent', isWarning: true })
  })

  it('claims no status that is not known', () => {
    const unknown = notice({ run: { timeZero: hour(0) } })
    expect(unknown).toMatchObject({ kind: undefined, isWarning: false })
    expect(notice({ run: undefined })?.kind).toBeUndefined()
  })

  it('has nothing to warn for with a picked run that is current', () => {
    const current = notice({ run: { ...run, isCurrent: true } })
    expect(current?.kind).toBeUndefined()
  })

  it('calls a what-if so, and warns when there are forecasts too', () => {
    const whatIf = { ...run, isWhatIf: true, name: 'Spill' }
    expect(notice({ run: whatIf })).toMatchObject({
      kind: 'whatIf',
      isWarning: true,
      name: 'Spill',
    })
    expect(notice({ run: whatIf, hasOnlyScenarios: true })).toMatchObject({
      kind: 'whatIf',
      isWarning: false,
    })
  })

  it('names the current run where there are only scenarios', () => {
    const current = { ...run, isCurrent: true, isWhatIf: true }
    const options = { isPicked: false, hasOnlyScenarios: true, run: current }
    expect(notice(options)?.kind).toBe('whatIf')
    expect(notice(options)?.outside).toBeUndefined()
  })

  it.each([
    [hour(2), { edge: 'starts', time: hour(3) }],
    [hour(3), undefined],
    [hour(12), undefined],
    [hour(13), { edge: 'ends', time: hour(12) }],
  ])('tells that %s is outside the run', (time, outside) => {
    expect(notice({ time })?.outside).toEqual(outside)
  })

  it('counts a sum as outside only when all of it is', () => {
    // Its window starts within the output, or with its end
    expect(notice({ time: hour(15), from: hour(9) })?.outside).toBeUndefined()
    expect(notice({ time: hour(15), from: hour(12) })?.outside).toBeUndefined()
    expect(notice({ time: hour(20), from: hour(14) })?.outside).toEqual({
      edge: 'ends',
      time: hour(12),
    })
    // Before the output, however long the sum is
    expect(notice({ time: hour(2), from: hour(0) })?.outside?.edge).toBe(
      'starts',
    )
    // Where the sum starts is not known
    expect(notice({ time: hour(20), from: undefined })?.outside).toBeUndefined()
  })

  it('claims nothing about times without the output or the time', () => {
    const open = { ...run, output: {} }
    expect(notice({ run: open, time: hour(23) })?.outside).toBeUndefined()
    expect(notice({ time: undefined })?.outside).toBeUndefined()
  })
})
