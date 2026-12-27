/** Named buttons, icon buttons, or one button with a menu */
export type DisplayTabsLayout = 'labels' | 'icons' | 'menu'

// Estimates in CSS pixels, on the safe side: the logo gives way first
const BUTTON_WIDTH = 44
const LABEL_PADDING = 48
const CHARACTER_WIDTH = 8
/** Mostly digits and small letters */
const TIME_CHARACTER_WIDTH = 7
/** The other controls in the app bar, with the search field */
const OTHER_CONTROLS = 700
/** The other controls when the logo and the search field have given way */
const OTHER_CONTROLS_MIN = 460
/** What the search field gives before the names of the views do */
const SEARCH_ROOM = { framed: 190, classic: 50 }

/** What fits in one row of an app bar of this width */
export function displayTabsLayout(
  titles: string[],
  width: number,
  options: {
    phone: boolean
    desktop: boolean
    /** The framed layout has a wide search field */
    framed?: boolean
    /** The length of the period and the date next to the time */
    timeCharacters?: number
  },
): DisplayTabsLayout {
  if (options.phone) return 'menu'
  const time = TIME_CHARACTER_WIDTH * (options.timeCharacters ?? 0)
  const searchRoom = options.framed ? SEARCH_ROOM.framed : SEARCH_ROOM.classic
  const timeAfterSearch = Math.max(0, time - searchRoom)
  const labels = titles.reduce(
    (total, title) => total + LABEL_PADDING + CHARACTER_WIDTH * title.length,
    0,
  )
  if (options.desktop && labels <= width - OTHER_CONTROLS - timeAfterSearch) {
    return 'labels'
  }
  const icons = titles.length * BUTTON_WIDTH
  return icons <= width - OTHER_CONTROLS_MIN - time ? 'icons' : 'menu'
}
