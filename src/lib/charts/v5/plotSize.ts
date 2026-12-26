/**
 * In a plot that is lower or narrower than this, the value labels would cover
 * the lines, so the values are in the legend instead.
 */
export const LOW_PLOT_HEIGHT = 200
export const NARROW_PLOT_WIDTH = 360

/**
 * From this width of a chart with two value axes the names of the thresholds
 * find a free place as often with their unit as without, measured with names of
 * up to 19 letters. In a narrower one a unit could cost the highest its name.
 */
export const THRESHOLD_UNITS_WIDTH = 780

/** The font size of the charts, 14.4px, and the room the library adds to it */
export const VALUE_LABEL_HEIGHT = 22.4

/** A plot has to be this much larger than needed before the labels are back */
const HYSTERESIS = 16

export function isSmallPlot(
  { width, height }: { width: number; height: number },
  wasSmall: boolean,
): boolean {
  const margin = wasSmall ? HYSTERESIS : 0
  return height < LOW_PLOT_HEIGHT + margin || width < NARROW_PLOT_WIDTH + margin
}

/** Whether the names of the thresholds have room for their unit */
export function hasThresholdUnitRoom(width: number, hadRoom: boolean): boolean {
  return width >= THRESHOLD_UNITS_WIDTH + (hadRoom ? 0 : HYSTERESIS)
}

/**
 * Whether a legend of several rows covers too much of a low plot: more than a
 * third of its height
 */
export function isLegendTooHigh(
  legendHeight: number,
  plotHeight: number,
  wasTooHigh: boolean,
): boolean {
  const margin = wasTooHigh ? HYSTERESIS : 0
  return (
    plotHeight < LOW_PLOT_HEIGHT + margin &&
    plotHeight < 3 * legendHeight + margin
  )
}

/** Whether that many value labels cannot be below each other without overlap */
export function isCrowdedPlot(
  height: number,
  labelCount: number,
  wasCrowded: boolean,
): boolean {
  const margin = wasCrowded ? HYSTERESIS : 0
  return height < labelCount * VALUE_LABEL_HEIGHT + margin
}
