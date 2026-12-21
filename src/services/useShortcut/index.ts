import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  useShortcut,
  useShortcutHint,
  type ShortcutHandler,
  type UseShortcutOptions,
} from '@ui-sdk/vue/shortcuts'
import {
  getShortcutDefinition,
  isSingleKeyShortcut,
  shortcutDescriptionKey,
  type RegisteredShortcutId,
} from '@/lib/shortcuts/definitions'
import { useUserSettingsStore } from '@/stores/userSettings'

export const SINGLE_KEY_SHORTCUTS_SETTING = 'ui.singleKeyShortcuts'

/** Whether the user allows shortcuts without Command, Control or Option */
export function useSingleKeyShortcutsEnabled() {
  const settings = useUserSettingsStore()
  return computed(
    () => settings.get(SINGLE_KEY_SHORTCUTS_SETTING)?.value !== false,
  )
}

/**
 * Registers a shortcut from `src/lib/shortcuts/definitions.ts` with ui-sdk,
 * for the life of the component, with its keys and translated description.
 * The options are those of ui-sdk's `useShortcut`, without `description`.
 * A single key shortcut, like `?`, does not run while the "Single key
 * shortcuts" user setting is off (WCAG 2.1.4).
 */
export function useDefinedShortcut(
  id: RegisteredShortcutId,
  handler: ShortcutHandler,
  options?: MaybeRefOrGetter<Omit<UseShortcutOptions, 'description'>>,
): void {
  const { t } = useI18n()
  const { keys } = getShortcutDefinition(id)
  const singleKey = isSingleKeyShortcut(keys)
  const singleKeyEnabled = useSingleKeyShortcutsEnabled()

  useShortcut(keys, handler, () => {
    const resolved = toValue(options)
    return {
      ...resolved,
      description: t(shortcutDescriptionKey(id)),
      when: () =>
        (!singleKey || singleKeyEnabled.value) && (resolved?.when?.() ?? true),
    }
  })
}

/** The keys of a defined shortcut, formatted for this platform, and its `aria-keyshortcuts` */
export function useDefinedShortcutHint(id: RegisteredShortcutId) {
  return useShortcutHint(getShortcutDefinition(id).keys)
}
