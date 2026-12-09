import { computed, readonly, ref, watch, type Ref } from 'vue'
import { useInputModality } from '@/services/useBreakpoints'
import { usePreset } from '@/services/usePreset'

/**
 * The density a user can choose; `auto` follows the pointer (and for a mouse
 * the theme preset).
 */
export type DensitySetting = 'auto' | DensityName
/**
 * The density that is shown: compact for a mouse, comfortable in between,
 * touch (targets of at least 44×44px) for a finger.
 */
export type DensityName = 'compact' | 'comfortable' | 'touch'

const densitySettings: ReadonlySet<unknown> = new Set<DensitySetting>([
  'auto',
  'compact',
  'comfortable',
  'touch',
])

function isDensitySetting(value: unknown): value is DensitySetting {
  return densitySettings.has(value)
}

/*
 * The one source of truth for the density of the WebOC, shared by the whole
 * application like the theme (src/services/useTheme). The pointer media query
 * is shared with useInputModality and lives as long as the page.
 */
const setting = ref<DensitySetting>('auto')
let coarsePointer: Readonly<Ref<boolean>> | undefined

function isCoarsePointer(): boolean {
  coarsePointer ??= useInputModality().coarsePointer
  return coarsePointer.value
}

const densityName = computed<DensityName>(() => {
  if (setting.value !== 'auto') return setting.value
  // A mouse gets the density of the theme preset (#2470)
  return isCoarsePointer() ? 'touch' : usePreset().density.value
})

/**
 * Sets the density setting. Unknown values, e.g. from an outdated stored
 * setting, fall back to `auto`.
 */
export function setDensitySetting(value: unknown): void {
  setting.value = isDensitySetting(value) ? value : 'auto'
}

/**
 * The current density: the setting (auto, compact, comfortable or touch) and
 * the density that is shown. Works inside and outside components.
 */
export function useDensity() {
  return {
    setting: readonly(setting),
    name: densityName,
    isTouch: computed(() => densityName.value === 'touch'),
    setSetting: setDensitySetting,
  }
}

/**
 * Shows a density on an element, normally `<html>`: `data-density` selects
 * the density tokens in `src/styles/ui.css`.
 */
export function applyDensity(element: HTMLElement, name: DensityName): void {
  element.dataset.density = name
}

/**
 * Keeps `data-density` on `<html>` in step with the density. Vuetify is not
 * changed, see docs/adr/0001-ui-component-library.md. Returns a function that
 * stops it.
 */
export function syncDensity(
  element: HTMLElement = document.documentElement,
): () => void {
  return watch(densityName, (name) => applyDensity(element, name), {
    immediate: true,
  })
}
