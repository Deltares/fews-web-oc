import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { nextTick, shallowRef, type WatchStopHandle } from 'vue'
import { createI18n } from 'vue-i18n'
import { createVuetify } from 'vuetify'
import { de } from 'vuetify/locale'
import {
  i18n,
  loadLocale,
  loadWebResourcesTranslations,
  localeMessagesRevision,
} from '@/plugins/i18n'
import { syncVuetifyLocale, vuetifyMessages } from '@/plugins/vuetifyLocale'

vi.mock('@/lib/fews-config', () => ({
  getResourcesStaticUrl: (resource: string) => resource,
}))

const stopSyncs: WatchStopHandle[] = []
const initialAppLocale = i18n.global.locale.value

afterEach(() => {
  stopSyncs.splice(0).forEach((stop) => stop())
  i18n.global.locale.value = initialAppLocale
  vi.unstubAllGlobals()
})

function setup() {
  const i18n = createI18n({ legacy: false, locale: 'en-GB', messages: {} })
  const revision = shallowRef(0)
  const vuetify = createVuetify()
  stopSyncs.push(syncVuetifyLocale(vuetify.locale, i18n.global, revision))
  function setLocaleMessage(locale: string, messages: Record<string, any>) {
    i18n.global.setLocaleMessage(locale, messages)
    revision.value++
  }
  return { i18n, vuetify, setLocaleMessage }
}

describe('vuetifyMessages', () => {
  it('picks the $vuetify messages of each locale and keeps the English fallback', () => {
    const messages = vuetifyMessages({
      de: { $vuetify: { close: 'Schließen' }, app: 'App' },
      'en-GB': { app: 'App' },
    })
    expect(Object.keys(messages).sort()).toEqual(['de', 'en'])
    expect(messages.de).toEqual({ close: 'Schließen' })
  })
})

describe('syncVuetifyLocale', () => {
  it('translates Vuetify texts with the vue-i18n locale and messages', () => {
    const { i18n, vuetify, setLocaleMessage } = setup()
    expect(vuetify.locale.t('$vuetify.close')).toBe('Close')

    setLocaleMessage('de', { $vuetify: de })
    i18n.global.locale.value = 'de'

    expect(vuetify.locale.current.value).toBe('de')
    expect(vuetify.locale.t('$vuetify.close')).toBe('Schließen')
  })

  it('applies $vuetify overrides set in vue-i18n later', () => {
    const { i18n, vuetify, setLocaleMessage } = setup()
    setLocaleMessage('de', { $vuetify: de })
    i18n.global.locale.value = 'de'

    setLocaleMessage('de', { $vuetify: { ...de, close: 'Zumachen' } })

    expect(vuetify.locale.t('$vuetify.close')).toBe('Zumachen')
  })

  it('falls back to Vuetify English for locales without $vuetify messages', () => {
    const { i18n, vuetify } = setup()
    i18n.global.locale.value = 'fr'
    expect(vuetify.locale.t('$vuetify.close')).toBe('Close')
  })

  it('formats dates and numbers in pickers and number inputs with the app locale', async () => {
    const { i18n, vuetify } = setup()
    const date = new Date(2024, 0, 15)
    await nextTick()

    expect(vuetify.locale.decimalSeparator.value).toBe('.')
    expect(vuetify.date.instance.format(date, 'keyboardDate')).toBe(
      '15/01/2024',
    )

    i18n.global.locale.value = 'de'
    await nextTick()

    expect(vuetify.locale.decimalSeparator.value).toBe(',')
    expect(vuetify.locale.n(1234.5)).toBe('1.234,5')
    expect(vuetify.date.instance.format(date, 'keyboardDate')).toBe(
      '15.01.2024',
    )
  })

  it('follows the app i18n instance and its WebResources translations', async () => {
    const vuetify = createVuetify()
    stopSyncs.push(
      syncVuetifyLocale(vuetify.locale, i18n.global, localeMessagesRevision),
    )

    await loadLocale('de')
    i18n.global.locale.value = 'de'

    expect(vuetify.locale.t('$vuetify.close')).toBe('Schließen')

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'Content-Type': 'application/json' }),
        json: async () => ({ $vuetify: { close: 'Zumachen' } }),
      }),
    )
    await loadWebResourcesTranslations('de')

    expect(vuetify.locale.t('$vuetify.close')).toBe('Zumachen')
  })
})
