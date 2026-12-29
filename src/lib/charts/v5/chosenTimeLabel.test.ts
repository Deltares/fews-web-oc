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

  it('does not change with the digits of the time', () => {
    const widths: string[] = []
    createChosenTimeFormat({
      ...options,
      getTextWidth: (text) => (widths.push(text), 0),
    })(0)
    expect(widths).toEqual(['00 Dec 0000, 00:00'])
  })
})
