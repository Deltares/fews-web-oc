import {
  getShortcutDefinition,
  shortcutAlternatives,
  shortcutGroups,
} from './definitions'

/** Characters that are a shortcut by themselves, like "?" */
const SHORTCUT_CHARACTERS = new Set(
  shortcutGroups()
    .flatMap(({ ids }) => ids.map(getShortcutDefinition))
    .flatMap(({ keys }) => shortcutAlternatives(keys))
    .filter((keys) => keys.length === 1),
)

/**
 * The digit that a key press is for. On some layouts, such as French AZERTY,
 * the digit keys write another character without Shift; then it is the digit
 * of the key, when `byPlace`. In a name such a character, like "_" or "-", is
 * meant as typed. Not with a modifier: that is a chord or another character.
 */
export function pressedDigit(
  event: KeyboardEvent,
  { byPlace = true } = {},
): string | undefined {
  if (/^\d$/.test(event.key)) return event.key
  if (!byPlace) return
  const hasModifier =
    event.shiftKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.getModifierState('AltGraph')
  if (hasModifier || SHORTCUT_CHARACTERS.has(event.key.toLowerCase())) return
  return /^Digit(\d)$/.exec(event.code)?.[1]
}
