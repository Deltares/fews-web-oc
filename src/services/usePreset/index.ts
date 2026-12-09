import { computed, readonly, ref, watch } from 'vue'
import { presetsCss } from './css'
import { isPresetName, PRESETS, type PresetName } from './presets'

export type { PresetDefinition, PresetName } from './presets'
export { isPresetName, PRESET_NAMES, PRESETS } from './presets'
export { presetCss, presetsCss } from './css'

/** The preset when nothing is chosen: the look of Vuetify (Material 2) */
export const DEFAULT_PRESET: PresetName = 'material'

/*
 * The one source of truth for the theme preset of the WebOC, shared by the
 * whole application like the theme, density and shape.
 */
const preset = ref<PresetName>(DEFAULT_PRESET)

/**
 * The density of the preset for a mouse, used when the density setting is
 * `auto`. A finger always gets `touch`.
 */
const presetDensity = computed(() =>
  preset.value === 'material' ? 'compact' : PRESETS[preset.value].density,
)

/**
 * Sets the preset. Unknown values, e.g. from an outdated stored setting,
 * fall back to `material`.
 */
export function setPreset(value: unknown): void {
  preset.value = isPresetName(value) ? value : DEFAULT_PRESET
}

/** The current preset. Works inside and outside components. */
export function usePreset() {
  return {
    name: readonly(preset),
    density: presetDensity,
    setPreset,
  }
}

const STYLE_ID = 'weboc-preset-tokens'

/**
 * Adds the tokens of every preset to the page once, as a `<style>` in the
 * `theme.preset` layer of src/styles/ui.css. All presets are in it, so a
 * `data-preset` on a subtree works as well.
 */
export function installPresetStyles(doc: Document = document): void {
  if (doc.getElementById(STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = STYLE_ID
  style.textContent = presetsCss()
  doc.head.appendChild(style)
}

/**
 * Shows a preset on an element, normally `<html>`: `data-preset` selects the
 * tokens of the preset.
 */
export function applyPreset(element: HTMLElement, name: PresetName): void {
  element.dataset.preset = name
}

/**
 * Adds the preset styles and keeps `data-preset` on `<html>` in step with
 * the preset. Returns a function that stops it.
 */
export function syncPreset(
  element: HTMLElement = document.documentElement,
): () => void {
  installPresetStyles(element.ownerDocument)
  return watch(preset, (name) => applyPreset(element, name), {
    immediate: true,
  })
}
