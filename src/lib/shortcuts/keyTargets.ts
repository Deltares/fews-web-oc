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

/**
 * Where a letter is for the element itself: lists, menus and trees find an item
 * by the letters that are typed, and in a dialog the page is not addressed.
 */
const TAKES_LETTERS = [
  'alertdialog',
  'combobox',
  'dialog',
  'listbox',
  'menu',
  'menubar',
  'tree',
]
  .map((role) => `[role="${role}"]`)
  .concat('dialog')
  .join(', ')

/**
 * Whether typing in the element writes text or picks a value. Without
 * `instanceof`: the element can be of the document in a frame.
 */
export function takesText(target: EventTarget | null | undefined): boolean {
  const element = target as Partial<HTMLInputElement> | null | undefined
  if (!element?.tagName) return false
  if (element.isContentEditable) return true
  if (element.tagName === 'TEXTAREA' || element.tagName === 'SELECT')
    return true
  return element.tagName === 'INPUT' && !NOT_TEXT_INPUTS.has(element.type!)
}

/** Whether a letter typed on the element is not a shortcut of the page */
export function takesLetters(target: EventTarget | null | undefined): boolean {
  if (takesText(target)) return true
  const element = target as Partial<Element> | null | undefined
  return !!element?.closest?.(TAKES_LETTERS)
}
