import { matchesShortcut } from '@ui-sdk/core'
import { shortcutDefinitions } from '@/lib/shortcuts/definitions'
import { isTreeOrClosedSelect } from '@/lib/shortcuts/keyTargets'
import { passOn } from './frame'

/**
 * How the focus came where it is, and the time keys after a click in a tree or
 * on a closed select. `:focus-visible` does not tell: it is already true when a
 * key is pressed.
 */
const timeKeys = Object.values(shortcutDefinitions.time).map(({ keys }) => keys)

let isPointerLast = false
let isByPointer = false
let isPassing = false
/** The code of the key that the page used last, while it is held */
let usedCode: string | undefined

/** Whether the focus came by pointer, and no arrow key was used since */
export const isFocusByPointer = () => isByPointer

/**
 * The tree or select would use the letter for itself, so the page gets the key
 * first; only a key that the page uses does not reach the element.
 */
function giveToPageFirst(event: KeyboardEvent): boolean {
  const focused = document.activeElement
  if (!isByPointer || event.defaultPrevented || event.isComposing) return false
  if (!isTreeOrClosedSelect(focused)) return false
  if (!timeKeys.some((keys) => matchesShortcut(event, keys))) return false

  if (!event.repeat) usedCode = undefined
  isPassing = true
  const isUsed = passOn(event, document.body) || event.code === usedCode
  isPassing = false
  if (!isUsed) return false
  usedCode = event.code
  event.preventDefault()
  event.stopImmediatePropagation()
  return true
}

function onKeydown(event: KeyboardEvent): void {
  // A modifier alone, as for another window, does not move the focus
  if (isPassing || ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) {
    return
  }
  if (giveToPageFirst(event)) return
  isPointerLast = false
  // Not a key for a `keydown` of the autofill of a browser
  if (event.key?.startsWith('Arrow')) isByPointer = false
}

function onPointerdown(): void {
  isPointerLast = true
  isByPointer = true
}

function onFocusin(): void {
  isByPointer = isPointerLast
}

// From the start: the focus can be there before the first time slider
globalThis.addEventListener?.('keydown', onKeydown, true)
globalThis.addEventListener?.('pointerdown', onPointerdown, true)
globalThis.addEventListener?.('focusin', onFocusin, true)
