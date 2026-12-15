/** A size prop as CSS: a number is px, a string a CSS length as is */
export function cssLength(value: number | string): string {
  return typeof value === 'number' ? `${value}px` : value
}
