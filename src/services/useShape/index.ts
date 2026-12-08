import { readonly, ref, watch } from 'vue'

/**
 * The corner shape of src/components/ui (and of Vuetify through the bridge in
 * src/styles/ui-vuetify.css):
 * - square: no rounded corners
 * - rounded: small rounded corners, the current look (default)
 * - pill: fully rounded controls (buttons, inputs, chips); menus, dialogs and
 *   cards stay rounded
 */
export type ShapeName = 'square' | 'rounded' | 'pill'

/** The shape when nothing is chosen. */
export const DEFAULT_SHAPE: ShapeName = 'rounded'

const shapeNames: ReadonlySet<unknown> = new Set<ShapeName>([
  'square',
  'rounded',
  'pill',
])

export function isShapeName(value: unknown): value is ShapeName {
  return shapeNames.has(value)
}

/*
 * The one source of truth for the shape of the WebOC, shared by the whole
 * application like the theme and the density.
 */
const shape = ref<ShapeName>(DEFAULT_SHAPE)

/**
 * Sets the shape. Unknown values, e.g. from an outdated stored setting, fall
 * back to `rounded`.
 */
export function setShape(value: unknown): void {
  shape.value = isShapeName(value) ? value : DEFAULT_SHAPE
}

/** The current shape. Works inside and outside components. */
export function useShape() {
  return {
    name: readonly(shape),
    setShape,
  }
}

/**
 * Shows a shape on an element, normally `<html>`: `data-shape` selects the
 * radius tokens in `src/styles/ui.css`.
 */
export function applyShape(element: HTMLElement, name: ShapeName): void {
  element.dataset.shape = name
}

/**
 * Keeps `data-shape` on `<html>` in step with the shape. Returns a function
 * that stops it.
 */
export function syncShape(
  element: HTMLElement = document.documentElement,
): () => void {
  return watch(shape, (name) => applyShape(element, name), {
    immediate: true,
  })
}
