import { shallowRef } from 'vue'
import { createI18n, I18n, I18nOptions } from 'vue-i18n'
import { getResourcesStaticUrl } from '@/lib/fews-config'
import { displayDateFormats } from '@/lib/date/formats'

/**
 * Increases whenever locale messages are set. vue-i18n's setLocaleMessage
 * mutates the messages object in place, so watchers on `messages` do not
 * fire; code that derives from them, such as syncVuetifyLocale, watches this
 * instead. Always set messages through setLocaleMessage below.
 */
export const localeMessagesRevision = shallowRef(0)

function setLocaleMessage(locale: string, messages: Record<string, any>) {
  i18n.global.setLocaleMessage(locale, messages)
  localeMessagesRevision.value++
}

const FALLBACK_LOCALE = 'en-GB'

type LocaleModule = () => Promise<{ default: Record<string, any> }>

const vuetifyLocales: Record<string, LocaleModule> = {
  en: () => import('vuetify/lib/locale/en.js'),
  de: () => import('vuetify/lib/locale/de.js'),
}

const appLocales: Record<string, LocaleModule> = {
  en: () => import('@/locales/en.json'),
  de: () => import('@/locales/de.json'),
}

// Locale used for each supported language code, e.g. for date formats.
const languageLocales: Record<string, string> = {
  en: 'en-GB',
  de: 'de',
}

/**
 * Resolves the `ui.locale` user setting to a locale: `default` is the
 * application locale (VITE_I18N_LOCALE), `system` the first supported
 * OS/browser language, otherwise a two-letter language code.
 */
export function resolveLocaleSetting(
  setting: string,
  defaultLocale: string,
  preferredLanguages: readonly string[] = globalThis.navigator?.languages ?? [],
): string {
  if (setting === 'system') {
    for (const language of preferredLanguages) {
      const locale = languageLocales[language.split('-')[0].toLowerCase()]
      if (locale) return locale
    }
    return defaultLocale
  }
  return languageLocales[setting] ?? defaultLocale
}

export async function loadLocale(locale: string) {
  const messages: Record<string, any> = {}

  // Use only the language code (e.g., 'en' from 'en-US')
  const languageCode = locale.split('-')[0]

  if (vuetifyLocales[languageCode]) {
    const v = await vuetifyLocales[languageCode]()
    Object.assign(messages, { $vuetify: v.default })
  }

  if (appLocales[languageCode]) {
    const a = await appLocales[languageCode]()
    Object.assign(messages, a.default)
  }
  setLocaleMessage(locale, messages)
}

export async function loadLocaleMessages(locale: string) {
  const response = await fetch(
    `${import.meta.env.BASE_URL}locales/${locale}.json`,
  )
  return response.json()
}

/**
 * An organisation can use a language that WebOC has no texts for, with a file
 * of its own in the WebResources. The texts that file lacks are shown in
 * English, which has to be loaded for that.
 */
async function loadFallbackLocale(locale: string) {
  if (appLocales[locale.split('-')[0]]) return
  const loaded = i18n.global.getLocaleMessage(FALLBACK_LOCALE)
  if (Object.keys(loaded).length === 0) await loadLocale(FALLBACK_LOCALE)
}

export async function setI18nLanguage(
  i18n: I18n<{}, {}, {}, string, false>,
  locale: string,
) {
  i18n.global.locale.value = locale
  await loadLocale(locale)
  await loadFallbackLocale(locale)
  document.querySelector('html')?.setAttribute('lang', locale)
}

/**
 * Merges a deep partial messages object into existing i18n locale messages.
 */
function mergeMessages(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
): Record<string, unknown> {
  const result = { ...target }
  for (const key of Object.keys(source)) {
    const sourceVal = source[key]
    const targetVal = result[key]
    if (
      typeof sourceVal === 'object' &&
      sourceVal !== null &&
      !Array.isArray(sourceVal) &&
      typeof targetVal === 'object' &&
      targetVal !== null &&
      !Array.isArray(targetVal)
    ) {
      result[key] = mergeMessages(
        targetVal as Record<string, unknown>,
        sourceVal as Record<string, unknown>,
      )
    } else {
      result[key] = sourceVal
    }
  }
  return result
}

/**
 * Fetches locale-specific translations from FEWS WebResources and merges them
 * into the active vue-i18n messages.
 *
 * The file is expected at: <FEWS WebResources>/locales/<language code>.json
 * It is optional, so a missing file is ignored; an unreadable one is reported.
 */
export async function loadWebResourcesTranslations(
  locale: string,
): Promise<void> {
  const languageCode = locale.split('-')[0]
  const url = getResourcesStaticUrl(`locales/${languageCode}.json`)

  let remoteMessages: unknown
  try {
    // FEWS sends no Cache-Control header; revalidate so config edits apply.
    const response = await fetch(url, { cache: 'no-cache' })
    if (!response.ok) return
    const contentType = response.headers.get('Content-Type') ?? ''
    if (contentType.includes('text/html')) return
    remoteMessages = await response.json()
  } catch (error) {
    console.warn(`[i18n] could not load translations from ${url}:`, error)
    return
  }

  if (
    typeof remoteMessages !== 'object' ||
    remoteMessages === null ||
    Array.isArray(remoteMessages)
  ) {
    console.warn(
      `[i18n] ignoring translations from ${url}: expected a JSON object.`,
    )
    return
  }

  const existing = i18n.global.getLocaleMessage(locale) as Record<
    string,
    unknown
  >
  setLocaleMessage(
    locale,
    mergeMessages(existing, remoteMessages as Record<string, unknown>),
  )
}

const datetimeFormats: I18nOptions['datetimeFormats'] = Object.fromEntries(
  Object.values(languageLocales).map((locale) => [
    locale,
    { ...displayDateFormats },
  ]),
)

export const i18n = createI18n({
  locale: 'en-GB',
  legacy: false,
  fallbackLocale: FALLBACK_LOCALE,
  messages: {},
  datetimeFormats,
  fallbackWarn: false,
})
