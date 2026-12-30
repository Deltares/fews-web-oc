import { describe, expect, it } from 'vite-plus/test'
import { divideRoom, fitAxisTitle } from './useFittedAxisTitles'

/** Each character is 10 wide */
const width = (text: string) => [...text].length * 10
const fit = (title: string, room: number) => fitAxisTitle(title, room, width)

describe('fitAxisTitle', () => {
  it('keeps a title that fits', () => {
    expect(fit('Level (m)', 90)).toBe('Level (m)')
  })

  it('cuts the name before the unit', () => {
    expect(fit('Water quality (mg/l)', 140)).toBe('Water… (mg/l)')
    expect(fit('Water quality [mg/l]', 140)).toBe('Water… [mg/l]')
    expect(fit('Water quality (mg/l)', 80)).toBe('… (mg/l)')
  })

  it('shows only the unit when the "…" does not fit beside it', () => {
    expect(fit('Water quality (mg/l)', 60)).toBe('(mg/l)')
  })

  it('cuts off a title without a unit, or without room for it', () => {
    expect(fit('Water quality', 70)).toBe('Water…')
    expect(fit('Water quality (mg/l)', 50)).toBe('Wate…')
    expect(fit('Water quality', 0)).toBe('…')
  })

  it('leaves a bracket in the middle of a name', () => {
    expect(fit('Level (NAP) at sea', 100)).toBe('Level (NA…')
  })
})

describe('divideRoom', () => {
  it('gives each what it needs when that fits', () => {
    expect(divideRoom(100, 50, 200)).toEqual([100, 50])
  })

  it('gives the spare room of a short title to the other', () => {
    expect(divideRoom(60, 300, 200)).toEqual([60, 140])
    expect(divideRoom(300, 60, 200)).toEqual([140, 60])
  })

  it('halves the room of two long titles', () => {
    expect(divideRoom(300, 150, 200)).toEqual([100, 100])
  })
})
