import { watchEffect } from 'vue'
import { useUserSettingsStore } from '@/stores/userSettings'
import { setPreset } from '.'

/** Id of the user setting that holds the theme preset. */
export const PRESET_SETTING_ID = 'ui.preset'

/**
 * Reads the preset from the user settings, so it is stored with the other
 * user settings and can be set with the `ui.preset` query parameter.
 * Organisations choose the default (and can hide the setting) in their
 * default user settings or the branding config. Call it once, from a
 * component inside the router, like `App.vue`.
 */
export function usePresetFromUserSettings(): void {
  const userSettings = useUserSettingsStore()
  watchEffect(() => {
    setPreset(userSettings.get(PRESET_SETTING_ID)?.value)
  })
}
