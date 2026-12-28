import { describe, expect, it } from 'vite-plus/test'
import {
  alignToTimeStep,
  canStepDateTime,
  constrainDateTime,
  limitToRange,
  stepDateTime,
  type DateTimeConstraints,
} from './dateTime'

const at = (iso: string) => new Date(iso)
const iso = (date: Date) => date.toISOString()

describe('alignToTimeStep', () => {
  it('rounds, floors and ceils to the time step since the epoch', () => {
    const date = at('2024-03-01T07:40:00Z')
    expect(iso(alignToTimeStep(date, 6))).toBe('2024-03-01T06:00:00.000Z')
    expect(iso(alignToTimeStep(date, 6, 'floor'))).toBe(
      '2024-03-01T06:00:00.000Z',
    )
    expect(iso(alignToTimeStep(date, 6, 'ceil'))).toBe(
      '2024-03-01T12:00:00.000Z',
    )
    expect(iso(alignToTimeStep(at('2024-03-01T09:00:00Z'), 6))).toBe(
      '2024-03-01T12:00:00.000Z',
    )
  })

  it('supports time steps shorter than an hour', () => {
    expect(iso(alignToTimeStep(at('2024-03-01T07:22:00Z'), 0.25))).toBe(
      '2024-03-01T07:15:00.000Z',
    )
  })

  it('returns the same object when already aligned', () => {
    const date = at('2024-03-01T06:00:00Z')
    expect(alignToTimeStep(date, 6)).toBe(date)
  })
})

describe('limitToRange', () => {
  const range: [Date, Date] = [
    at('2024-03-01T01:30:00Z'),
    at('2024-03-02T22:30:00Z'),
  ]

  it('keeps dates within the range', () => {
    const date = at('2024-03-01T12:00:00Z')
    expect(limitToRange(date, range, null)).toBe(date)
  })

  it('moves to the start or end without a time step', () => {
    expect(limitToRange(at('2024-02-01T00:00:00Z'), range, null)).toBe(range[0])
    expect(limitToRange(at('2024-04-01T00:00:00Z'), range, null)).toBe(range[1])
  })

  it('moves to the first or last aligned time within the range', () => {
    expect(iso(limitToRange(at('2024-02-01T00:00:00Z'), range, 6))).toBe(
      '2024-03-01T06:00:00.000Z',
    )
    expect(iso(limitToRange(at('2024-04-01T00:00:00Z'), range, 6))).toBe(
      '2024-03-02T18:00:00.000Z',
    )
  })
})

describe('constrainDateTime', () => {
  it('aligns, then limits', () => {
    const constraints: DateTimeConstraints = {
      timeStepHours: 1,
      range: [at('2024-03-01T00:00:00Z'), at('2024-03-01T12:00:00Z')],
    }
    expect(
      iso(constrainDateTime(at('2024-03-01T05:29:00Z'), constraints)),
    ).toBe('2024-03-01T05:00:00.000Z')
    expect(
      iso(constrainDateTime(at('2024-03-03T05:29:00Z'), constraints)),
    ).toBe('2024-03-01T12:00:00.000Z')
  })

  it('leaves the date alone without constraints', () => {
    const date = at('2024-03-01T05:29:13Z')
    expect(constrainDateTime(date, { timeStepHours: null, range: null })).toBe(
      date,
    )
  })
})

describe('stepDateTime and canStepDateTime', () => {
  const constraints: DateTimeConstraints = {
    timeStepHours: 6,
    range: [at('2024-03-01T00:00:00Z'), at('2024-03-02T00:00:00Z')],
  }

  it('steps by the time step', () => {
    const date = at('2024-03-01T06:00:00Z')
    expect(iso(stepDateTime(date, true, constraints))).toBe(
      '2024-03-01T12:00:00.000Z',
    )
    expect(iso(stepDateTime(date, false, constraints))).toBe(
      '2024-03-01T00:00:00.000Z',
    )
  })

  it('moves an unaligned date to the next or previous time step', () => {
    const date = at('2024-03-01T07:00:00Z')
    expect(iso(stepDateTime(date, true, constraints))).toBe(
      '2024-03-01T12:00:00.000Z',
    )
    expect(iso(stepDateTime(date, false, constraints))).toBe(
      '2024-03-01T06:00:00.000Z',
    )
  })

  it('moves a date outside the range into it', () => {
    expect(
      iso(stepDateTime(at('2024-02-20T00:00:00Z'), true, constraints)),
    ).toBe('2024-03-01T00:00:00.000Z')
    expect(
      iso(stepDateTime(at('2024-03-05T00:00:00Z'), false, constraints)),
    ).toBe('2024-03-02T00:00:00.000Z')
  })

  it('cannot step past the ends of the range', () => {
    expect(
      canStepDateTime(at('2024-03-01T00:00:00Z'), false, constraints),
    ).toBe(false)
    expect(canStepDateTime(at('2024-03-01T00:00:00Z'), true, constraints)).toBe(
      true,
    )
    expect(canStepDateTime(at('2024-03-02T00:00:00Z'), true, constraints)).toBe(
      false,
    )
  })

  it('only steps towards the range from outside it', () => {
    const before = at('2024-02-20T00:00:00Z')
    expect(canStepDateTime(before, true, constraints)).toBe(true)
    expect(canStepDateTime(before, false, constraints)).toBe(false)
    const after = at('2024-03-05T00:00:00Z')
    expect(canStepDateTime(after, true, constraints)).toBe(false)
    expect(canStepDateTime(after, false, constraints)).toBe(true)
  })

  it('does not step without a time step', () => {
    const date = at('2024-03-01T07:00:00Z')
    const none = { timeStepHours: null, range: null }
    expect(stepDateTime(date, true, none)).toBe(date)
    expect(canStepDateTime(date, true, none)).toBe(false)
  })
})
