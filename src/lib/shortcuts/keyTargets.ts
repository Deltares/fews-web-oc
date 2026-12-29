/** Inputs that are operated, not typed in: letters are not theirs */
const NOT_TEXT_INPUTS = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
])

/** A dialog that the rest of the page waits for */
export const MODAL_DIALOG =
  '[aria-modal="true"], [role="alertdialog"], dialog[open]'

/** Lists and menus that are open: their letters find an item */
const OPEN_LIST = [
  '[role="listbox"]',
  '[role="menu"]',
  '[role="menubar"]',
  '[role="combobox"][aria-expanded="true"]',
  // A part that says so, like a list with its search in a popover
  '[data-takes-letters]',
].join(', ')

/** These find an item by its letters too, but are part of the page */
const TREE_OR_SELECT = '[role="tree"], [role="combobox"], select'

/**
 * Whether typing in the element writes text. Without `instanceof`: the element
 * can be of the document in a frame.
 */
export function takesText(target: EventTarget | null | undefined): boolean {
  const element = target as Partial<HTMLInputElement> | null | undefined
  if (!element?.tagName) return false
  if (element.isContentEditable || element.tagName === 'TEXTAREA') return true
  return element.tagName === 'INPUT' && !NOT_TEXT_INPUTS.has(element.type!)
}

const isIn = (target: EventTarget | null | undefined, selector: string) =>
  !!(target as Partial<Element> | null | undefined)?.closest?.(selector)

/**
 * Whether the letters of the element are its own only while the user got there
 * with the keyboard: a tree or a closed select, not in a modal dialog.
 */
export function isTreeOrClosedSelect(
  target: EventTarget | null | undefined,
): boolean {
  if (takesText(target) || isIn(target, MODAL_DIALOG)) return false
  return !isIn(target, OPEN_LIST) && isIn(target, TREE_OR_SELECT)
}

/**
 * Whether a letter typed on the element is not a shortcut of the page. After a
 * click in a tree or on a closed select it is (`byPointer`). A select with
 * `data-leaves-letters` leaves the letters that it does not use to the page.
 */
export function takesLetters(
  target: EventTarget | null | undefined,
  { byPointer = false } = {},
): boolean {
  if (takesText(target) || isIn(target, MODAL_DIALOG)) return true
  if (isIn(target, OPEN_LIST)) return true
  return (
    !byPointer &&
    isTreeOrClosedSelect(target) &&
    !isIn(target, '[data-leaves-letters]')
  )
}
