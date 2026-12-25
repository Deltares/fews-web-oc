import type { ObjectDirective } from 'vue'
import { restoreBlockedStyles } from '@/lib/css/blockedStyles'

const cleanups = new WeakMap<HTMLElement, () => void>()

function restore(element: HTMLElement) {
  cleanups.get(element)?.()
  cleanups.set(element, restoreBlockedStyles(element))
}

/**
 * Next to `v-html`: applies the inline styles in the HTML that a strict
 * `style-src` Content Security Policy blocks.
 */
export const vRestoreStyles: ObjectDirective<HTMLElement> = {
  mounted: restore,
  updated: restore,
  unmounted(element) {
    cleanups.get(element)?.()
    cleanups.delete(element)
  },
}
