import { describe, expect, it } from 'vite-plus/test'
import { createChosenTimeFormat } from './chosenTimeLabel'

const options = {
  plotWidth: 100,
  isLongPeriod: false,
  formatFull: () => '29 Dec 2026, 23:00',
  formatShort: () => '29 Dec, 23:00',
  getTextWidth: (text: string) => text.length * 8,
}

describe('createChosenTimeFormat', () => {
  it('is whole where it fits in the plot, also its box', () => {
    const format = createChosenTimeFormat({ ...options, plotWidth: 156 })
    expect(format(0)).toBe('29 Dec 2026, 23:00')
  })

  it('leaves the year out in a narrower plot', () => {
    const format = createChosenTimeFormat({ ...options, plotWidth: 155 })
    expect(format(0)).toBe('29 Dec, 23:00')
  })

  it('keeps the year in a long period', () => {
    const format = createChosenTimeFormat({ ...options, isLongPeriod: true })
    expect(format(0)).toBe('29 Dec 2026, 23:00')
  })

  it('is whole while the plot has no size', () => {
    const format = createChosenTimeFormat({ ...options, plotWidth: 0 })
    expect(format(0)).toBe('29 Dec 2026, 23:00')
  })

  it('decides on the widest date, not on the chosen one', () => {
    const months = 'Jan Feb Mar Apr May Jun Jul Aug Sept Oct Nov Dec'.split(' ')
    const formatFull = (time: number) =>
      `${new Date(time).getUTCDate()} ${months[new Date(time).getUTCMonth()]}`
    // "20 Sept" is wider than "1 May"
    const format = (plotWidth: number) =>
      createChosenTimeFormat({
        ...options,
        plotWidth,
        formatFull,
        formatShort: () => 'short',
      })(Date.UTC(2026, 4, 1))
    expect(format(7 * 8 + 12)).toBe('1 May')
    expect(format(7 * 8 + 11)).toBe('short')
  })

  it('does not change with the digits of the time', () => {
    const widths = new Set<string>()
    createChosenTimeFormat({
      ...options,
      getTextWidth: (text) => (widths.add(text), 0),
    })
    expect([...widths]).toEqual(['00 Dec 0000, 00:00'])
  })

  it('allows for an hour of two digits on a 12-hour clock anywhere', () => {
    const zones = [
      'UTC',
      'Europe/Amsterdam',
      'America/Los_Angeles',
      'Asia/Kolkata',
      'Asia/Kathmandu',
      'Australia/Eucla',
      'Pacific/Kiritimati',
      'Pacific/Pago_Pago',
    ]
    for (const timeZone of zones) {
      const { format } = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hour: 'numeric',
        minute: '2-digit',
      })
      const texts = new Set<string>()
      createChosenTimeFormat({
        ...options,
        formatFull: format,
        getTextWidth: (text) => (texts.add(text.replaceAll(/\s/g, ' ')), 0),
      })
      expect(texts, timeZone).toContain('00:00 AM')
      expect(texts, timeZone).toContain('00:00 PM')
    }
  })
})
