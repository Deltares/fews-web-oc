import type { ObjectDirective } from 'vue'

/** For HTML that is only shown: it changes the elements */
export function lowerPageHeadings(element: ParentNode) {
  for (const heading of element.querySelectorAll('h1:not([aria-level])')) {
    heading.setAttribute('aria-level', '2')
  }
}

/**
 * Next to `v-html`: an `h1` in the HTML of the config looks as it did, but is
 * a heading of the second level. The page has its own of the first level.
 */
export const vBelowPageHeading: ObjectDirective<HTMLElement> = {
  mounted: lowerPageHeadings,
  updated: lowerPageHeadings,
}
