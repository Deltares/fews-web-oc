import type {
  TooltipEntryContext,
  TooltipHeaderContext,
  TooltipMissingContext,
  TooltipMoreContext,
} from '@deltares/fews-web-oc-charts'
import { describe, expect, it } from 'vitest'
import { createTooltipFormatters, createTooltipRows } from './tooltipText'

const t = (key: string, values?: Record<string, string | number>) =>
  [key, values?.time ?? values?.count].filter(Boolean).join(' ')
const d = (value: number, key: string) => `${key}(${value})`
const { formatHeader, formatEntry, formatMissing } = createTooltipFormatters(
  t,
  d,
)

const header = (context: object) =>
  formatHeader(context as TooltipHeaderContext)
const missing = (context: object) =>
  formatMissing({ name: 'Level', ...context } as TooltipMissingContext)

describe('createTooltipFormatters', () => {
  it('has the time of the pointer as header', () => {
    expect(header({ x: 5, scale: 'x' })).toBe('dateTime(5)')
    expect(header({ x: undefined, scale: 'x' })).toBeUndefined()
  })

  it('adds the time of a value that is of another moment', () => {
    const entry = {
      name: 'Level',
      details: [{ key: 'y' as const, text: '1.2 m' }],
    }
    const format = (context: object) =>
      formatEntry(entry, context as TooltipEntryContext)
    expect(format({ kind: 'series', ownX: 7 })).toEqual({
      details: [entry.details[0], 'shortDateTime(7)'],
    })
    expect(format({ kind: 'series', ownX: undefined })).toBeUndefined()
    expect(format({ kind: 'ensemblePart', ownX: 7 })).toBeUndefined()
  })

  it('says when a series ended, without its last value', () => {
    expect(missing({ state: 'ended', lastX: 3 })).toBe(
      'charts.endedAt shortDateTime(3)',
    )
  })

  it('says when a series starts, without its first value', () => {
    expect(missing({ state: 'notStarted', nextX: 9 })).toBe(
      'charts.startsAt shortDateTime(9)',
    )
  })

  it('says that there is no value in a gap', () => {
    expect(missing({ state: 'gap', lastX: 3, nextX: 9 })).toBe('charts.noValue')
  })

  it('has no row for a series without a name', () => {
    expect(missing({ name: ' ', state: 'gap' })).toBeNull()
  })
})

describe('createTooltipRows', () => {
  it('says how many series are left out', () => {
    const { formatMore } = createTooltipRows(t)
    expect(formatMore({ hidden: 7 } as TooltipMoreContext)).toBe(
      'charts.moreRows 7',
    )
  })
})
