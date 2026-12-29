import { watchEffect } from 'vue'
import { useUserSettingsStore } from '@/stores/userSettings'
import { setDocumentDimming } from '.'

/** Id of the user setting that dims white documents in the dark theme. */
export const DIM_DOCUMENTS_SETTING_ID = 'ui.dimDocuments'

/**
 * Reads from the user settings whether white documents are dimmed. Call it
 * once, from a component inside the router, like `App.vue`.
 */
export function useDocumentDimmingFromUserSettings(): void {
  const userSettings = useUserSettingsStore()
  watchEffect(() => {
    setDocumentDimming(userSettings.get(DIM_DOCUMENTS_SETTING_ID)?.value)
  })
}
