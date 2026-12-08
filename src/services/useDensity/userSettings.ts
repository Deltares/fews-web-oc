import { watchEffect } from 'vue'
import { useUserSettingsStore } from '@/stores/userSettings'
import { setDensitySetting } from '.'

/** Id of the user setting that holds the density setting. */
export const DENSITY_SETTING_ID = 'ui.density'

/**
 * Reads the density setting from the user settings, so it is stored with the
 * other user settings and can be set with the `ui.density` query parameter.
 * Call it once, from a component inside the router, like `App.vue`.
 */
export function useDensityFromUserSettings(): void {
  const userSettings = useUserSettingsStore()
  watchEffect(() => {
    setDensitySetting(userSettings.get(DENSITY_SETTING_ID)?.value)
  })
}
