/**
 * The number of characters of the longest line when a text is put on two
 * lines, broken between words where that makes the lines shortest. For the
 * width a header needs that may take two lines but is never cut off.
 */
export function getTwoLineLength(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lengthOf = (part: string[]) => part.join(' ').length
  let shortest = lengthOf(words)
  for (let split = 1; split < words.length; split++) {
    const longestLine = Math.max(
      lengthOf(words.slice(0, split)),
      lengthOf(words.slice(split)),
    )
    shortest = Math.min(shortest, longestLine)
  }
  return shortest
}

/**
 * The parts of a text between the places where a long word may be broken:
 * after `_`, `-`, `.` and `/`. Joined they are the text again, so a break
 * adds no character.
 */
export function getBreakParts(text: string): string[] {
  return text.split(/(?<=[_\-./])(?=.)/)
}

/** The most characters a line of the name of a column gets */
export const columnNameLineLength = 24

/**
 * The characters a line of the name of a column gets when the name is too
 * long for one line of {@link columnNameLineLength}: what two lines of it
 * need, and no more than one line may have, so a long name does not make
 * its column wide. Undefined for a name that is on one line.
 */
export function getColumnNameLength(text: string): number | undefined {
  if (text.trim().length <= columnNameLineLength) return undefined
  return Math.min(columnNameLineLength, getTwoLineLength(text))
}
