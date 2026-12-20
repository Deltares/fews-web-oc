import { toRaw } from 'vue'

/**
 * The index of a value in a list of values, or -1. Values are compared as
 * the objects behind their reactive proxies, so a value from the store
 * matches the same value from a computed list.
 */
export function indexOfValue<T>(values: readonly T[], value: T): number {
  const raw = toRaw(value)
  return values.findIndex((candidate) => toRaw(candidate) === raw)
}
