import { matchesShortcut } from '@ui-sdk/core'
import {
  getShortcutDefinition,
  shortcutGroups,
} from '@/lib/shortcuts/definitions'
import { takesLetters } from '@/lib/shortcuts/keyTargets'

/** The keys of the shortcuts of the page; those of a component stay with it */
const passedOn = shortcutGroups()
  .flatMap(({ ids }) => ids.map(getShortcutDefinition))
  .filter((definition) => definition.handledBy === 'registry')
  .map((definition) => definition.keys)

/** The keys that are held and were passed on, to pass on their release */
const held = new Set<string>()

/**
 * The same key, pressed or released on the element: it bubbles from there.
 * Whether the page used it.
 */
export function passOn(event: KeyboardEvent, target: Element): boolean {
  const { key, code, ctrlKey, metaKey, altKey, shiftKey, repeat } = event
  const copy = new KeyboardEvent(event.type, {
    key,
    code,
    ctrlKey,
    metaKey,
    altKey,
    shiftKey,
    repeat,
    bubbles: true,
    cancelable: true,
  })
  return !target.dispatchEvent(copy)
}

function onKeydown(event: KeyboardEvent): void {
  const frame = (event.currentTarget as Window).frameElement
  // Handled by the report itself, or part of writing a character
  if (!frame || event.defaultPrevented || event.isComposing) return
  if (event.getModifierState('AltGraph')) return
  // In a field, list or dialog of the report the key is for that
  if (takesLetters(event.composedPath()[0])) return
  if (!passedOn.some((keys) => matchesShortcut(event, keys))) return

  // Only a key that the page uses is not for the browser any more
  if (passOn(event, frame)) {
    event.preventDefault()
    held.add(event.code)
  }
}

function onKeyup(event: KeyboardEvent): void {
  const frame = (event.currentTarget as Window).frameElement
  if (frame && held.delete(event.code)) passOn(event, frame)
}

/**
 * The document in a frame has its own events, so the shortcuts of the page do
 * not get the keys while it has the focus. This passes them on. Call it each
 * time the frame has loaded. Nothing happens for a frame of another origin.
 */
export function passOnShortcutKeys(frame: HTMLIFrameElement): void {
  if (!frame.contentDocument) return
  // On the window, after every listener of the report
  frame.contentWindow?.addEventListener('keydown', onKeydown)
  frame.contentWindow?.addEventListener('keyup', onKeyup)
}
