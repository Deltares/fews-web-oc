import { readonly, ref } from 'vue'

const count = ref(0)

/**
 * How often the user chose another date by hand, unlike the steps of an
 * animation or of following the current time. Compare it with an earlier value
 * when a date changes, to find out who changed it.
 */
export const dateChangesByHand = readonly(count)

/** Call this when the user changes the date of a time slider by hand. */
export function countDateChangeByHand(): void {
  count.value++
}
