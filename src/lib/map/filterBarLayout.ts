/** Widths in px of what the locations control and the filter label can show. */
export interface FilterBarWidths {
  /** The row, without what other controls take of it */
  available: number
  /** The parts of the locations control that are always there */
  control: number
  /** What the menu takes more when the kinds are only in there */
  menuIcon: number
  /** The buttons of the kinds, without and with the names next to the icons */
  kinds: number
  namedKinds: number
  /** The forms of the label, the longest first; none without a label */
  labels: number[]
  /** The name of the selected location */
  selection: number
}

export interface FilterBarLayout {
  kinds: 'named' | 'icons' | 'menu'
  /** The index of the form of the label */
  label: number
  /** In px; 0 when there is no room for a name that can be read */
  selection: number
}

/** The shortest label with room for three digits: an icon and a number */
export const SHORT_LABEL = 64
/** Room for a label that says it all, with a long name of a level */
const FULL_LABEL = 260
const MIN_SELECTION = 48
const MAX_SELECTION = 160

/**
 * What keeps the map bar on one row. The kinds depend only on the room there
 * is, never on what is filtered: a button must not go from under the pointer
 * that switches a kind off. The name of the selected location, which its chart
 * shows too, gives way to the label.
 */
export function getFilterBarLayout(w: FilterBarWidths): FilterBarLayout {
  let free = w.available - w.control
  const layout: FilterBarLayout = { kinds: 'menu', label: 0, selection: 0 }

  if (free >= w.namedKinds + FULL_LABEL) {
    layout.kinds = 'named'
    free -= w.namedKinds
  } else if (free >= w.kinds + SHORT_LABEL) {
    layout.kinds = 'icons'
    free -= w.kinds
  } else {
    free -= w.menuIcon
  }

  if (w.labels.length > 0) {
    const fitting = w.labels.findIndex((width) => width <= free)
    layout.label = fitting < 0 ? w.labels.length - 1 : fitting
    free -= w.labels[layout.label]
  }

  const selection = Math.min(w.selection, free, MAX_SELECTION)
  if (selection >= Math.min(w.selection, MIN_SELECTION)) {
    layout.selection = selection
  }
  return layout
}
