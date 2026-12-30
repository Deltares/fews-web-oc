/** A number from 0 up to 1, to spread what many pages would do at once */
export function randomFraction(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32
}
