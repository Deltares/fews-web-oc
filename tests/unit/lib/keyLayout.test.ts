import { describe, expect, it } from 'vite-plus/test'
import {
  countLevelsInLine,
  isKeyFolded,
  type KeyRoom,
} from '@/lib/legend/keyLayout'

const room: KeyRoom = {
  mapWidth: 900,
  mapHeight: 700,
  height: 600,
  legendHeight: 50,
  heading: 30,
  row: 26,
  levels: 3,
}

describe('isKeyFolded', () => {
  it('shows the names when there is room for them', () => {
    expect(isKeyFolded(room, '')).toBe(false)
  })

  it.each([
    ['on a phone', { mapWidth: 390 }],
    ['on a low map', { mapHeight: 220, height: 160 }],
    ['when the colours need the room', { legendHeight: 520 }],
    ['with more than four levels', { levels: 5 }],
    ['before it is measured', { mapWidth: 0 }],
    ['in a low window', { isLow: true }],
  ])('is one line %s', (_, change) => {
    expect(isKeyFolded({ ...room, ...change }, '')).toBe(true)
  })

  it('follows the choice of the user', () => {
    expect(isKeyFolded(room, 'folded')).toBe(true)
    expect(isKeyFolded({ ...room, isLow: true }, 'unfolded')).toBe(false)
    expect(isKeyFolded({ ...room, mapWidth: 390, levels: 8 }, 'unfolded')).toBe(
      false,
    )
  })

  it('leaves the room to the colours when two levels do not fit', () => {
    expect(isKeyFolded({ ...room, legendHeight: 530 }, 'unfolded')).toBe(true)
  })
})

describe('countLevelsInLine', () => {
  it('counts those that fit next to the button for the rest', () => {
    expect(countLevelsInLine([60, 60, 60], 4, 50, 250)).toBe(3)
    expect(countLevelsInLine([60, 60, 60], 4, 50, 200)).toBe(2)
  })

  it('never leaves out the highest', () => {
    expect(countLevelsInLine([300, 60], 4, 50, 200)).toBe(1)
  })

  it('goes on in a second row when it may', () => {
    const widths = [50, 50, 50, 50, 50]
    // Two in a row, next to the button
    expect(countLevelsInLine(widths, 5, 30, 150)).toBe(2)
    expect(countLevelsInLine(widths, 5, 30, 150, 2)).toBe(4)
    expect(countLevelsInLine(widths.slice(3), 5, 30, 150, 2)).toBe(2)
    // The highest level is always there
    expect(countLevelsInLine([400, 50], 5, 30, 150, 2)).toBe(1)
  })
})
