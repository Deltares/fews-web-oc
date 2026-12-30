import { describe, expect, it } from 'vite-plus/test'
import {
  maxLegendHeight,
  nearestReach,
  placeSlider,
  type SliderObstacle,
} from '@/lib/legend/sliderPlacement'

const map = { width: 400, height: 500 }
const box = (
  left: number,
  top: number,
  right: number,
  bottom: number,
  rank: SliderObstacle['rank'] = 3,
): SliderObstacle => ({ left, top, right, bottom, rank })
const place = (obstacles: SliderObstacle[], size = map) =>
  placeSlider(size, obstacles, 56, 127)

/** The box of the slider with its value, from the top left of the map */
function covered(
  { right, bottom, track }: ReturnType<typeof place>,
  size = map,
) {
  return {
    left: size.width - right - 56,
    right: size.width - right,
    top: size.height - bottom - track - 14 - 9,
    bottom: size.height - bottom + 9,
  }
}

describe('placeSlider', () => {
  it('stays at its base in the corner when that is free', () => {
    expect(place([])).toEqual({ right: 5, bottom: 127, track: 200 })
    expect(place([box(5, 400, 200, 480, 2)])).toEqual(place([]))
  })

  it('starts above a legend that reaches under it', () => {
    const slider = place([box(5, 350, 390, 480, 2)])
    expect(slider.track).toBe(200)
    expect(covered(slider).bottom).toBeLessThan(350)
  })

  it('gets shorter between the buttons and the legend', () => {
    const slider = place([box(360, 10, 395, 100), box(5, 300, 390, 480, 2)])
    expect(slider.right).toBe(5)
    expect(slider.track).toBeGreaterThanOrEqual(100)
    expect(slider.track).toBeLessThan(200)
    expect(covered(slider).top).toBeGreaterThan(100)
    expect(covered(slider).bottom).toBeLessThan(300)
  })

  it('goes past a column of tools that leaves no room', () => {
    const tools = box(360, 10, 395, 460)
    const slider = place([tools])
    expect(covered(slider).right).toBeLessThan(tools.left)
    expect(slider).toEqual({ right: 44, bottom: 127, track: 200 })
  })

  it('takes the longest part when no part is of a good length', () => {
    const size = { width: 100, height: 250 }
    const slider = place([box(0, 120, 100, 250)], size)
    expect(slider.track).toBe(80)
    expect(covered(slider, size).bottom).toBeLessThan(120)
  })

  it('covers the scale bar before the legend and the buttons', () => {
    const size = { width: 100, height: 200 }
    const obstacles = [
      box(0, 0, 100, 40),
      box(0, 130, 100, 170, 2),
      box(0, 60, 100, 100, 1),
    ]
    const slider = place(obstacles, size)
    expect(covered(slider, size).top).toBeGreaterThan(40)
    expect(covered(slider, size).bottom).toBeLessThan(130)
  })

  it('keeps a track of a target on a map without any room', () => {
    const size = { width: 100, height: 80 }
    expect(place([box(0, 0, 100, 80)], size).track).toBe(44)
  })
})

describe('nearestReach', () => {
  it('is that of the corner when it is free', () => {
    expect(nearestReach(map, [], 70)).toBe(75)
  })

  it('is that of a short slider near the side, not of a longer one', () => {
    // Between the buttons and the scale bar there is room for a short one
    const low = { width: 400, height: 190 }
    const others = [box(350, 0, 400, 56), box(290, 160, 400, 190, 1)]
    expect(nearestReach(low, others, 70)).toBe(75)
    expect(placeSlider(low, others, 70, 40).right).toBeGreaterThan(5)
  })

  it('is past the buttons without room below them', () => {
    const low = { width: 400, height: 90 }
    expect(nearestReach(low, [box(350, 0, 400, 56)], 70)).toBe(124)
  })
})

describe('maxLegendHeight', () => {
  it('keeps the legend on the map', () => {
    expect(maxLegendHeight(500, 74, false)).toBe(418)
  })

  it('stays below the controls at the top', () => {
    expect(maxLegendHeight(500, 74, false, 60)).toBe(358)
  })

  it('has a minimum on a very short map', () => {
    expect(maxLegendHeight(150, 74, true)).toBe(60)
  })

  it('gives the legend what it needs before the slider', () => {
    expect(maxLegendHeight(250, 74, true, 0, 90)).toBe(90)
    expect(maxLegendHeight(500, 74, false, 0, 90)).toBe(418)
  })

  it('is never higher than the map', () => {
    expect(maxLegendHeight(100, 74, true)).toBe(25)
    expect(maxLegendHeight(150, 74, true, 0, 90)).toBe(75)
    expect(maxLegendHeight(50, 74, true, 0, 90)).toBe(0)
  })
})
