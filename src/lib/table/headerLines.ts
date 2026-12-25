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
