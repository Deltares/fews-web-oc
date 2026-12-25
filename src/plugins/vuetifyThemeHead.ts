import { setDocumentStyles } from '@/lib/css/documentStyles'

type GetHead = () => { style: { id: string; textContent: string }[] }

function apply(getHead: GetHead) {
  for (const { id, textContent } of getHead().style) {
    setDocumentStyles(id, textContent)
  }
}

/**
 * The part of a head manager (Unhead) that Vuetify uses for its theme. A
 * strict `style-src` Content Security Policy blocks the `<style>` element that
 * Vuetify makes without a head manager. Goes away together with Vuetify.
 */
export const themeHead = {
  push(getHead: GetHead) {
    apply(getHead)
    return { patch: apply }
  },
}
