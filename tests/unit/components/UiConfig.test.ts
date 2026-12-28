// @vitest-environment jsdom
import { afterEach, describe, expect, test } from 'vite-plus/test'
import { createApp, h, nextTick, ref } from 'vue'
import UiTextField from '@/components/ui/field/UiTextField.vue'
import UiListItem from '@/components/ui/list/UiListItem.vue'
import {
  configureUi,
  getUiLocale,
  getUiTimeZone,
  isUiTouch,
  translateUi,
} from '@/components/ui/config'
import { uiMessages } from '@/components/ui/config/messages'
import { toIsoDateTime } from '@/components/ui/date-time'
import { setDisplayTimeZone } from '@/lib/date/timeZone'
import { i18n } from '@/plugins/i18n'
import { setupUi } from '@/plugins/ui'
import { setDensitySetting } from '@/services/useDensity'
import de from '@/locales/de.json'
import en from '@/locales/en.json'

const instant = new Date('2024-06-01T12:00:00Z')

afterEach(() => {
  configureUi({
    locale: undefined,
    translate: undefined,
    messages: undefined,
    timeZone: undefined,
    touch: undefined,
    resourceIconUrl: undefined,
  })
  setDisplayTimeZone('system')
  setDensitySetting('auto')
  document.documentElement.removeAttribute('lang')
  delete document.documentElement.dataset.density
  document.body.replaceChildren()
})

function mount(render: () => unknown) {
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp({ render })
  app.mount(container)
  return { container, app }
}

describe('without an app', () => {
  test('has English and German texts and follows <html lang>', () => {
    document.documentElement.lang = 'de-AT'
    expect(getUiLocale()).toBe('de-AT')
    expect(translateUi('common.removeItem', { item: 'A' })).toBe('A entfernen')
    // No texts for French: English
    document.documentElement.lang = 'fr'
    expect(translateUi('common.close')).toBe('Close')
  })

  test('takes texts for other languages', () => {
    configureUi({
      locale: 'nl-NL',
      messages: { nl: { 'common.close': 'Sluiten' } },
    })
    expect(translateUi('common.close')).toBe('Sluiten')
    expect(translateUi('common.clear')).toBe('Clear')
  })

  test('takes the touch density from <html data-density>', () => {
    expect(isUiTouch()).toBe(false)
    document.documentElement.dataset.density = 'touch'
    expect(isUiTouch()).toBe(true)
  })

  test('a router location without a router is a plain link', () => {
    const { container, app } = mount(() =>
      h(UiListItem, { title: 'Map', to: '/map' }),
    )
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/map')
    app.unmount()
  })
})

test('mounted components follow a change of the locale', async () => {
  const locale = ref('en')
  configureUi({ locale })
  const { container, app } = mount(() =>
    h(UiTextField, { label: 'Name', modelValue: 'x', clearable: true }),
  )
  const clear = () =>
    container.querySelector('button')?.getAttribute('aria-label')
  // The button shows once the field has mounted
  await nextTick()
  await nextTick()
  expect(clear()).toBe('Clear')
  locale.value = 'de'
  await nextTick()
  expect(clear()).toBe('Leeren')
  app.unmount()
})

describe('in the WebOC', () => {
  test('follows its time zone, density, locale and messages', () => {
    setupUi()
    setDisplayTimeZone('Asia/Tokyo')
    expect(getUiTimeZone()).toBe('Asia/Tokyo')
    expect(toIsoDateTime(instant)).toBe('2024-06-01T21:00')

    setDensitySetting('touch')
    expect(isUiTouch()).toBe(true)

    const { locale } = i18n.global
    const before = locale.value
    i18n.global.setLocaleMessage('de', {
      common: { close: 'Zumachen', removeItem: '{item} weg' },
    })
    locale.value = 'de'
    expect(getUiLocale()).toBe('de')
    expect(translateUi('common.close')).toBe('Zumachen')
    expect(translateUi('common.removeItem', { item: 'A' })).toBe('A weg')
    // Not in the messages of the app: the default of the components
    expect(translateUi('common.clear')).toBe('Leeren')
    locale.value = before
  })
})

test('the default texts are those of the WebOC', () => {
  const lookup = (messages: unknown, key: string) =>
    key
      .split('.')
      .reduce<any>((value, part) => value?.[part] ?? undefined, messages)
  for (const [defaults, app] of [
    [uiMessages.en, en],
    [uiMessages.de, de],
  ] as const) {
    const common = Object.entries(defaults).filter(([key]) =>
      key.startsWith('common.'),
    )
    expect(common.map(([key]) => [key, lookup(app, key)])).toEqual(common)
  }
})
