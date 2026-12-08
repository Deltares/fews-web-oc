import { computed, effectScope, readonly, ref, watch, type Ref } from 'vue'
import { usePreferredDark } from '@vueuse/core'

/** The theme a user can choose; `auto` follows the operating system. */
export type ThemeSetting = 'auto' | 'light' | 'dark'
/** The theme that is shown. */
export type ThemeName = 'light' | 'dark'

function isThemeSetting(value: unknown): value is ThemeSetting {
  return value === 'auto' || value === 'light' || value === 'dark'
}

/*
 * The one source of truth for the theme of the WebOC: the user's choice and
 * the system preference, both shared by the whole application. The media
 * query lives in a detached scope, so it keeps following the operating
 * system for the lifetime of the page and not of one component.
 */
const setting = ref<ThemeSetting>('auto')
let systemDark: Readonly<Ref<boolean>> | undefined

function prefersDark(): boolean {
  systemDark ??= effectScope(true).run(() => usePreferredDark())
  return systemDark?.value ?? false
}

const themeName = computed<ThemeName>(() => {
  if (setting.value !== 'auto') return setting.value
  return prefersDark() ? 'dark' : 'light'
})
const isDark = computed(() => themeName.value === 'dark')

/**
 * Sets the theme setting. Unknown values, e.g. from an outdated stored
 * setting, fall back to `auto`.
 */
export function setThemeSetting(value: unknown): void {
  setting.value = isThemeSetting(value) ? value : 'auto'
}

/**
 * The current theme: the setting (light, dark or auto), the theme that is
 * shown, and whether it is dark. Works inside and outside components.
 */
export function useTheme() {
  return {
    setting: readonly(setting),
    name: themeName,
    isDark,
    setSetting: setThemeSetting,
  }
}

/** Something that can show a theme, like the Vuetify theme instance. */
export interface ThemeTarget {
  change: (name: ThemeName) => unknown
}

/**
 * Shows a theme on an element, normally `<html>`: `data-theme` for our own
 * tokens (see `src/styles/ui.css`) and the `dark` class that custom style
 * sheets and reports use, e.g. `.dark { --canvas-fill: … }`.
 */
export function applyTheme(element: HTMLElement, name: ThemeName): void {
  element.dataset.theme = name
  element.classList.toggle('dark', name === 'dark')
}

/**
 * Keeps `<html>` and other theme targets, like Vuetify, in step with the
 * theme, so screens that still use Vuetify and the new components always
 * show the same theme. Returns a function that stops it.
 */
export function syncTheme(
  targets: ThemeTarget[] = [],
  element: HTMLElement = document.documentElement,
): () => void {
  return watch(
    themeName,
    (name) => {
      applyTheme(element, name)
      for (const target of targets) target.change(name)
    },
    { immediate: true },
  )
}
