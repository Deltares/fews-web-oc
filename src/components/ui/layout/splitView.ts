export interface SplitOptions {
  /** The width of the split in px */
  space: number
  /** What the user chose, in `unit`; the default size without a choice */
  size: number
  unit: 'px' | '%'
  /** The least width of the main content and of the side in px */
  minMain: number
  minSide: number
  /** In px; what the main content keeps if the side can have its least width */
  preferredMain?: number
}

const isSize = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0

/** A stored size can be anything, so only a real size replaces the default */
export function chosenSize(size: unknown, defaultSize: number): number {
  return isSize(size) ? size : defaultSize
}

/** The least width of the main content in this space */
export function leastMain({
  space,
  minMain,
  minSide,
  preferredMain = 0,
}: Pick<
  SplitOptions,
  'space' | 'minMain' | 'minSide' | 'preferredMain'
>): number {
  return space - preferredMain >= minSide
    ? Math.max(minMain, preferredMain)
    : minMain
}

/**
 * The width of the side as a percentage of the split. The main content keeps
 * its least width first; in a split too narrow for both, the side wins.
 */
export function sidePercentage(options: SplitOptions): number {
  const { space, size, unit, minSide } = options
  // Not measured yet
  if (space <= 0) return unit === '%' ? Math.min(size, 100) : 50
  const wanted = unit === '%' ? (size / 100) * space : size
  const fitted = Math.max(Math.min(wanted, space - leastMain(options)), minSide)
  return (Math.min(fitted, space) / space) * 100
}

/** The other way around, rounded for storage */
export function sizeOfPercentage(
  percentage: number,
  { space, unit }: Pick<SplitOptions, 'space' | 'unit'>,
): number {
  if (unit === '%') return Math.round(percentage * 100) / 100
  return Math.round((percentage / 100) * space)
}
