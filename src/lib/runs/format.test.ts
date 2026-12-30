import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'
import type { DisplayRun } from './displayRuns'
import {
  formatRunAge,
  formatRunDate,
  formatRunShortT0,
  formatRunStatus,
  formatRunSummary,
  formatRunT0,
  replaceRunsInForecastLegend,
} from './format'

const messages: Record<string, string> = {
  'runLine.t0': 'T0 {date}',
  'runLine.minutes': '{n} min',
  'runLine.hours': '{n} h',
  'runLine.days': '{n} d',
  'runLine.old': '{age} old',
  'runLine.ahead': 'in {age}',
  'runNotice.whatIf': 'What-if',
  'workflow.current': 'Current',
  'workflow.nonCurrent': 'Non-current',
}
const t = (key: string, named: Record<string, unknown> = {}) =>
  messages[key].replace(/\{(\w+)\}/g, (_, name) => String(named[name]))

const T0 = new Date('2026-12-24T00:00:00Z')
const run = (overrides: Partial<DisplayRun> = {}): DisplayRun => ({
  key: 'a',
  name: 'Coastal model',
  t0: T0,
  ...overrides,
})

describe('run texts', () => {
  beforeEach(() => setDisplayTimeZone('Europe/Amsterdam'))
  afterEach(() => setDisplayTimeZone(SYSTEM_TIME_ZONE))

  it('writes T0 in the display time zone, with the zone', () => {
    expect(formatRunDate(T0, 'en-GB')).toBe('24 Dec 2026, 01:00 CET')
    expect(formatRunT0(run(), t, 'en-GB')).toBe('T0 24 Dec 2026, 01:00 CET')
    setDisplayTimeZone('UTC')
    expect(formatRunT0(run(), t, 'en-GB')).toBe('T0 24 Dec 2026, 00:00 UTC')
  })

  it('leaves the year out of a T0 that is near, also over New Year', () => {
    const short = (now: string) =>
      formatRunShortT0(run(), new Date(now), t, 'en-GB')
    expect(short('2026-12-24T18:20:00Z')).toBe('T0 24 Dec, 01:00 CET')
    expect(short('2027-01-02T00:00:00Z')).toBe('T0 24 Dec, 01:00 CET')
    expect(short('2027-12-20T00:00:00Z')).toBe('T0 24 Dec 2026, 01:00 CET')
  })

  it('writes the age in one unit', () => {
    const now = new Date('2026-12-24T18:20:00Z')
    expect(formatRunAge(run(), now, t)).toBe('18 h old')
    expect(formatRunAge(run({ t0: now }), T0, t)).toBe('in 18 h')
  })

  it('writes whether the run is current only when that is known', () => {
    expect(formatRunStatus(run({ isCurrent: true }), t)).toBe('Current')
    expect(formatRunStatus(run({ isCurrent: false }), t)).toBe('Non-current')
    expect(formatRunStatus(run(), t)).toBeUndefined()
  })

  it('writes a summary with the run index', () => {
    expect(
      formatRunSummary(run({ index: 1, isCurrent: true }), t, 'en-GB'),
    ).toBe('[1] Coastal model · T0 24 Dec 2026, 01:00 CET · Current')
    expect(formatRunSummary(run({ isWhatIf: true }), t, 'en-GB')).toBe(
      'Coastal model · What-if · T0 24 Dec 2026, 01:00 CET',
    )
    expect(formatRunSummary(run({ name: '' }), t, 'en-GB')).toBe(
      'T0 24 Dec 2026, 01:00 CET',
    )
  })
})

describe('replaceRunsInForecastLegend', () => {
  const summary = (r: DisplayRun) => `[${r.index}] structured`
  const backend = 'Model: [1] backend text\nModel: [2] backend text'

  it('keeps the backend text without runs', () => {
    expect(replaceRunsInForecastLegend(backend, [], summary)).toBe(backend)
    expect(replaceRunsInForecastLegend(undefined, [], summary)).toBeUndefined()
    // A run without index cannot be matched to a line
    expect(replaceRunsInForecastLegend(backend, [run()], summary)).toBe(backend)
  })

  it('replaces the line of a known run and keeps the others', () => {
    expect(
      replaceRunsInForecastLegend(backend, [run({ index: 2 })], summary),
    ).toBe('Model: [1] backend text\n[2] structured')
  })

  it('keeps the backend text of an index that is not of one run', () => {
    // Forecast and hindcast of [1] with another T0: neither has the index
    const runs = [run({ key: 'x' }), run({ key: 'y' }), run({ index: 2 })]
    expect(replaceRunsInForecastLegend(backend, runs, summary)).toBe(
      'Model: [1] backend text\n[2] structured',
    )
  })

  it('adds a line for a run the backend text does not have', () => {
    expect(
      replaceRunsInForecastLegend(undefined, [run({ index: 1 })], summary),
    ).toBe('[1] structured')
    expect(
      replaceRunsInForecastLegend(backend, [run({ index: 3 })], summary),
    ).toBe(`${backend}\n[3] structured`)
  })
})
