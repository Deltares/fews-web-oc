/** Named buttons, icon buttons, or one button with a menu */
export type DisplayTabsLayout = 'labels' | 'icons' | 'menu'

// Estimates in CSS pixels, on the safe side: the logo gives way first
const BUTTON_WIDTH = 44
const LABEL_PADDING = 48
const CHARACTER_WIDTH = 8
/** The other controls in the app bar, with the search field */
const OTHER_CONTROLS = 700
/** The other controls when the logo and the search field have given way */
const OTHER_CONTROLS_MIN = 460

/** What fits in one row of an app bar of this width */
export function displayTabsLayout(
  titles: string[],
  width: number,
  options: { phone: boolean; desktop: boolean },
): DisplayTabsLayout {
  if (options.phone) return 'menu'
  const labels = titles.reduce(
    (total, title) => total + LABEL_PADDING + CHARACTER_WIDTH * title.length,
    0,
  )
  if (options.desktop && labels <= width - OTHER_CONTROLS) return 'labels'
  const icons = titles.length * BUTTON_WIDTH
  return icons <= width - OTHER_CONTROLS_MIN ? 'icons' : 'menu'
}
