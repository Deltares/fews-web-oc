import { breakpoints } from '@/services/useBreakpoints'

/**
 * `hidden`: closed, and over the page when opened. `rail`: only the icons,
 * the labels show on hover. `full`: next to the content.
 */
export type NavigationMode = 'hidden' | 'rail' | 'full'

/**
 * How the main navigation shows, so that the display keeps the room on small
 * screens. The rail needs a pointer that can hover to show its labels.
 */
export function navigationMode(
  width: number,
  options: { canHover: boolean; minimal: boolean },
): NavigationMode {
  if (width < breakpoints.lg) return 'hidden'
  const small = width < breakpoints.xl
  if (!options.canHover) return small ? 'hidden' : 'full'
  return small || options.minimal ? 'rail' : 'full'
}
