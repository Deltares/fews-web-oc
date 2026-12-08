import { watchEffect } from 'vue'
import { useUserSettingsStore } from '@/stores/userSettings'
import { setThemeSetting } from '.'

/** Id of the user setting that holds the theme setting. */
export const THEME_SETTING_ID = 'ui.theme'

/**
 * Reads the theme setting from the user settings, so it is stored with the
 * other user settings and can be set with the `ui.theme` query parameter.
 * Call it once, from a component inside the router, like `App.vue`.
 */
export function useThemeFromUserSettings(): void {
  const userSettings = useUserSettingsStore()
  watchEffect(() => {
    setThemeSetting(userSettings.get(THEME_SETTING_ID)?.value)
  })
}
