import { watchEffect } from 'vue'
import { useUserSettingsStore } from '@/stores/userSettings'
import { setShape } from '.'

/** Id of the user setting that holds the shape. */
export const SHAPE_SETTING_ID = 'ui.shape'

/**
 * Reads the shape from the user settings, so it is stored with the other user
 * settings and can be set with the `ui.shape` query parameter. Organisations
 * choose the default (and can hide the setting) in their default user
 * settings. Call it once, from a component inside the router, like `App.vue`.
 */
export function useShapeFromUserSettings(): void {
  const userSettings = useUserSettingsStore()
  watchEffect(() => {
    setShape(userSettings.get(SHAPE_SETTING_ID)?.value)
  })
}
