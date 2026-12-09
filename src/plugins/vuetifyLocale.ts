import { watch, type Ref, type WatchStopHandle } from 'vue'
import type { LocaleInstance, LocaleMessages } from 'vuetify'
import { en } from 'vuetify/locale'

/** The parts of Vuetify's locale instance (`vuetify.locale`) that are set. */
export type VuetifyLocaleTarget = Pick<
  LocaleInstance,
  'current' | 'fallback' | 'messages'
>

/** The parts of the vue-i18n composer (`i18n.global`) that are read. */
export interface I18nLocaleSource {
  locale: Ref<string>
  messages: Ref<Record<string, unknown>>
}

/** Vuetify's own English messages, used when a key is missing. */
export const VUETIFY_FALLBACK_LOCALE = 'en'

/**
 * Picks the `$vuetify` messages of each vue-i18n locale, so translations
 * from WebResources (`locales/<language>.json`) that override `$vuetify`
 * texts also reach Vuetify components.
 */
export function vuetifyMessages(
  i18nMessages: Record<string, unknown>,
): LocaleMessages {
  const result: LocaleMessages = { [VUETIFY_FALLBACK_LOCALE]: en }
  for (const [locale, messages] of Object.entries(i18nMessages)) {
    const vuetify = (messages as { $vuetify?: unknown } | undefined)?.$vuetify
    if (typeof vuetify === 'object' && vuetify !== null) {
      result[locale] = vuetify as LocaleMessages
    }
  }
  return result
}

/**
 * Keeps Vuetify's built-in locale adapter on the vue-i18n locale and
 * messages. This replaces `createVueI18nAdapter`: vue-i18n stays the single
 * source of the app locale, and Vuetify's texts, date adapter (pickers,
 * date inputs) and number separators (number inputs) follow it.
 *
 * `messagesRevision` must change whenever messages are set. vue-i18n's
 * `setLocaleMessage`/`mergeLocaleMessage` mutate the messages object in
 * place, so watching `messages` itself never fires; all message writes must
 * go through a wrapper that bumps the revision.
 */
export function syncVuetifyLocale(
  target: VuetifyLocaleTarget,
  source: I18nLocaleSource,
  messagesRevision: Ref<number>,
): WatchStopHandle {
  target.fallback.value = VUETIFY_FALLBACK_LOCALE
  return watch(
    [() => source.locale.value, () => messagesRevision.value],
    ([locale]) => {
      target.messages.value = vuetifyMessages(source.messages.value)
      target.current.value = locale
    },
    { immediate: true, flush: 'sync' },
  )
}
