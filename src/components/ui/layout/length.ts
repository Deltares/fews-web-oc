/** A number without a unit, as a static attribute such as width="350" gives */
const NUMBER = /^(?:\d+(?:\.\d+)?|\.\d+)$/

/**
 * A size prop as CSS: a number is px, also as a string; another string is a
 * CSS length as is
 */
export function cssLength(value: number | string): string
export function cssLength(
  value: number | string | undefined,
): string | undefined
export function cssLength(value: number | string | undefined) {
  if (value === undefined) return undefined
  return typeof value === 'number' || NUMBER.test(value) ? `${value}px` : value
}
