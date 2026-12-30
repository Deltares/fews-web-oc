import type {
  TooltipEntryContext,
  TooltipHeaderContext,
  TooltipMissingContext,
  TooltipMissingFormatter,
  TooltipMoreContext,
} from '@deltares/fews-web-oc-charts'
import { describe, expect, it } from 'vite-plus/test'
import { createTooltipFormatters, createTooltipRows } from './tooltipText'

const t = (key: string, values?: Record<string, string | number>) =>
  [key, values?.time ?? values?.count].filter(Boolean).join(' ')
const d = (value: number, key: string) => `${key}(${value})`
const { formatHeader, formatEntry, formatMissing } = createTooltipFormatters(
  t,
  d,
  String,
)

const header = (context: object) =>
  formatHeader(context as TooltipHeaderContext)
const missing = (context: object) =>
  formatMissing({
    mark: {},
    name: 'Level',
    ...context,
  } as TooltipMissingContext)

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
      formatEntry(entry, { mark: {}, ...context } as TooltipEntryContext)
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

describe('series without a value in the tooltip', () => {
  const EMPTY = { state: 'gap' }
  const ENDED = { state: 'ended', lastX: 3 }

  /** The rows and the header, after the tooltip had the time to draw again */
  async function draw(values: number, contexts: object[]) {
    let current: TooltipMissingFormatter
    let draws = 0
    const formatters = createTooltipFormatters(t, d, String, (formatter) => {
      current = formatter
      drawOnce()
    })
    current = formatters.formatMissing
    let texts: (string | null)[] = []
    let head: string | undefined
    function drawOnce() {
      draws++
      for (let index = 0; index < values; index++) {
        formatters.formatEntry({ name: 'a', details: [] }, {
          kind: 'series',
          mark: {},
        } as unknown as TooltipEntryContext)
      }
      texts = contexts.map((context) =>
        current({
          mark: {},
          name: 'Level',
          ...context,
        } as TooltipMissingContext),
      )
      const hasRows = values > 0 || texts.some((text) => text !== null)
      head = hasRows
        ? formatters.formatHeader({
            x: 5,
            scale: 'x',
          } as TooltipHeaderContext)
        : undefined
    }
    drawOnce()
    await Promise.resolve()
    await Promise.resolve()
    expect(draws).toBeLessThanOrEqual(2)
    return { rows: texts.filter((text) => text !== null), head }
  }
  const many = (context: object, count: number) =>
    Array.from({ length: count }, () => context)

  it('have a row each when there are few', async () => {
    expect(await draw(2, [...many(EMPTY, 2), ENDED])).toEqual({
      rows: [
        'charts.noValue',
        'charts.noValue',
        'charts.endedAt shortDateTime(3)',
      ],
      head: 'dateTime(5)',
    })
  })

  it('are counted when there are many, but for few with values', async () => {
    expect(await draw(2, many(EMPTY, 9))).toEqual({
      rows: [],
      head: 'dateTime(5)\ncharts.seriesWithoutValue 9',
    })
    expect(await draw(2, [...many(EMPTY, 9), ENDED])).toEqual({
      rows: ['charts.endedAt shortDateTime(3)'],
      head: 'dateTime(5)\ncharts.otherSeriesWithoutValue 9',
    })
    expect(await draw(2, [...many(EMPTY, 2), ...many(ENDED, 4)])).toEqual({
      rows: [],
      head: 'dateTime(5)\ncharts.seriesWithoutValue 6',
    })
  })

  it('leave one row when no series has a value', async () => {
    expect(await draw(0, many(ENDED, 9))).toEqual({
      rows: ['charts.endedAt shortDateTime(3)'],
      head: 'dateTime(5)\ncharts.otherSeriesWithoutValue 8',
    })
  })

  it('does not count a series without a name', async () => {
    expect((await draw(1, many({ ...EMPTY, name: '' }, 9))).head).toBe(
      'dateTime(5)',
    )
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
