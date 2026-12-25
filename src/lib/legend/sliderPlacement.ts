/** Track of the elevation slider, and how short it may get */
const TRACK = 200
const MIN_TRACK = 100
const SLIDER_PADDING = 14
/** Between legend and slider, as the value of the slider sticks out below */
const GAP = 24
const TOP_MARGIN = 8
const MIN_LEGEND = 60

export interface SliderPlacement {
  /** Distance to the bottom of the map */
  bottom: number
  /** Height of the track */
  track: number
}

/**
 * The height the legend may have to stay on the map, below what is at the top
 * of it, and to leave room for the elevation slider when it reaches under it.
 */
export function maxLegendHeight(
  mapHeight: number,
  legendBottom: number,
  underSlider: boolean,
  topInset = 0,
): number {
  const slider = underSlider ? GAP + MIN_TRACK + SLIDER_PADDING : 0
  const room = mapHeight - legendBottom - TOP_MARGIN - slider - topInset
  return Math.max(MIN_LEGEND, room)
}

/**
 * Where the elevation slider goes when the legend reaches under it: it starts
 * above the legend and its track gets shorter, to stay on the map.
 *
 * @param base bottom of the slider without a legend
 * @param legendTop top of the legend, from the bottom of the map
 * @returns nothing when the slider can stay where it is
 */
export function placeSlider(
  mapHeight: number,
  base: number,
  legendTop: number,
): SliderPlacement | undefined {
  const bottom = legendTop + GAP
  if (bottom <= base) return undefined
  const room = mapHeight - bottom - SLIDER_PADDING - TOP_MARGIN
  const track = Math.min(TRACK - (bottom - base), room)
  return { bottom, track: Math.max(MIN_TRACK, track) }
}
