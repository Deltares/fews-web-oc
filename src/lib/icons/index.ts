/**
 * Prefix of icons from the FEWS PI webservice icons resources, e.g.
 * 'fews:spatial.png'. Also the name of the Vuetify icon set that renders
 * them in Vuetify icon props (see src/plugins/resourceIconSet.ts).
 */
export const RESOURCE_ICON_SET = 'fews'

const resourcePrefix = `${RESOURCE_ICON_SET}:`

/**
 * Converts the name of an icon in the FEWS PI webservice icons resources
 * (e.g. 'spatial.png') to an icon name for UiIcon and Vuetify icon props.
 *
 * @param iconName - The name of the icon resource.
 * @returns The icon name, e.g. 'fews:spatial.png'.
 */
export function toResourceIcon(iconName: string) {
  return `${resourcePrefix}${iconName}`
}

/** What an icon name refers to, see {@link parseIconName} */
export type ParsedIcon =
  /** A glyph of the MDI webfont; `glyph` are the classes, e.g. 'mdi-close' */
  | { type: 'mdi'; glyph: string }
  /** An icon in the FEWS PI webservice icons resources, e.g. 'spatial.png' */
  | { type: 'resource'; resource: string }
  /** No icon: empty, or a name we don't know */
  | { type: 'none' }

/**
 * Parses an icon name, as used in the FEWS configuration and by UiIcon:
 *
 * - `mdi-<name>`: an MDI webfont glyph. Extra MDI classes are kept, so
 *   'mdi-loading mdi-spin' spins.
 * - `fews:<resource>`: an icon in the FEWS PI webservice icons resources.
 *
 * Anything else (empty, or another prefix) is `none`.
 */
export function parseIconName(name: string | null | undefined): ParsedIcon {
  const trimmed = name?.trim() ?? ''
  if (trimmed.startsWith(resourcePrefix)) {
    const resource = trimmed.slice(resourcePrefix.length).trim()
    return resource ? { type: 'resource', resource } : { type: 'none' }
  }
  if (/^mdi-[a-z0-9-]+(\s+mdi-[a-z0-9-]+)*$/.test(trimmed)) {
    return { type: 'mdi', glyph: trimmed.replace(/\s+/g, ' ') }
  }
  return { type: 'none' }
}

/**
 * Checks if the given character is a digit (0-9).
 *
 * @param char - The character to check.
 * @returns True if the character is a digit, false otherwise.
 */
function isDigit(char: string) {
  return /^\d$/.test(char)
}

/**
 * Converts the first character of the given title to a corresponding Material Design Icon class.
 * If the first character is a digit, it returns a numeric box outline icon.
 * If the first character is a letter, it returns an alpha circle outline icon.
 *
 * @param title - The title from which to extract the first character.
 * @returns The corresponding Material Design Icon class.
 */
export function toCharacterIcon(title: string, postfix: string = '') {
  const firstCharacter = title.trim().toLowerCase().charAt(0)
  if (isDigit(firstCharacter)) {
    return `mdi-numeric-${firstCharacter}${postfix}`
  }
  return `mdi-alpha-${firstCharacter}${postfix}`
}
