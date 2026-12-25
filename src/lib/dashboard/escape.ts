/** Inputs that are operated, not typed in: Escape is not theirs */
const NOT_TEXT_INPUTS = [
  'range',
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'image',
  'file',
  'color',
  'hidden',
]
  .map((type) => `[type="${type}"]`)
  .join(', ')
/** What takes Escape for itself: a text field or an editor */
const EDITABLE = [
  `input:not(${NOT_TEXT_INPUTS})`,
  'textarea',
  'select',
  '[contenteditable]:not([contenteditable="false"])',
].join(', ')
/** Overlays that close with Escape */
const OPEN_OVERLAYS = [
  ':popover-open',
  'dialog[open]',
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[role="menu"]',
  '.v-overlay--active',
]

function hasVisibleMatch(root: ParentNode, selector: string): boolean {
  let matches: Element[]
  try {
    matches = [...root.querySelectorAll(selector)]
  } catch {
    // A browser without :popover-open
    return false
  }
  return matches.some((element) => element.checkVisibility?.() ?? true)
}

/**
 * Whether a keydown is not an Escape for the page: it is another key, it is
 * already handled, it is typed in a text field or editor, or a menu, dialog,
 * popover or tooltip is open and closes with it.
 */
export function isEscapeUsedElsewhere(
  event: KeyboardEvent,
  root: ParentNode = document,
): boolean {
  if (event.key !== 'Escape') return true
  if (event.defaultPrevented || event.isComposing) return true
  const target = event.target
  if (target instanceof Element && target.closest(EDITABLE)) return true
  return OPEN_OVERLAYS.some((selector) => hasVisibleMatch(root, selector))
}
