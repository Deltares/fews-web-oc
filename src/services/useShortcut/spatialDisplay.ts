import type { Ref } from 'vue'
import { useDefinedShortcut } from '.'

interface Focusable {
  focus: () => void
}

interface SpatialDisplayShortcutTargets {
  /** The aggregation select, while it is shown */
  aggregation: Readonly<Ref<Focusable | null>>
  /** The ensemble member picker, while it is shown */
  ensemble: Readonly<Ref<Focusable | null>>
  /** The element around both */
  layerSelects: Readonly<Ref<HTMLElement | null>>
}

/**
 * The spatial display shortcuts: A and E move focus to the aggregation and
 * ensemble member selects, whose arrow keys then select an item, and Escape
 * moves focus from them back to the map.
 */
export function useSpatialDisplayShortcuts({
  aggregation,
  ensemble,
  layerSelects,
}: SpatialDisplayShortcutTargets): void {
  useDefinedShortcut(
    'spatialDisplay.aggregation',
    () => aggregation.value?.focus(),
    { when: () => aggregation.value !== null },
  )
  useDefinedShortcut('spatialDisplay.ensemble', () => ensemble.value?.focus(), {
    when: () => ensemble.value !== null,
  })
  useDefinedShortcut('spatialDisplay.focusMap', () => focusMap(), {
    when: () =>
      layerSelects.value?.contains(document.activeElement ?? null) ?? false,
  })

  function focusMap(): void {
    const canvas = nearestMapCanvas(layerSelects.value)
    if (canvas) {
      canvas.focus()
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  }
}

/**
 * The map canvas closest to an element: the selects are not inside the
 * map container, so look in each ancestor in turn.
 */
function nearestMapCanvas(element: HTMLElement | null): HTMLElement | null {
  for (let node = element; node !== null; node = node.parentElement) {
    const canvas = node.querySelector<HTMLElement>('.maplibregl-canvas')
    if (canvas) return canvas
  }
  return null
}
