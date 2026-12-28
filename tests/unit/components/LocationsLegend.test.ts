// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { type App, createApp, h, nextTick, reactive } from 'vue'
import { createI18n } from 'vue-i18n'
import LocationsLegend from '@/components/wms/LocationsLegend.vue'
import type { LocationKind } from '@/lib/map'
import en from '@/locales/en.json'

vi.mock('@/components/ui/icon/UiIcon.vue', () => ({
  default: {
    props: ['name'],
    template: '<img :src="name" />',
  },
}))

const kinds: { kind: LocationKind; name: string }[] = [
  {
    kind: { id: 'stations', iconName: 'station.svg', geometry: 'points' },
    name: 'Stations',
  },
  { kind: { id: 'plain', geometry: 'points' }, name: 'Other (points)' },
  { kind: { id: 'basins', geometry: 'areas' }, name: 'Other (areas)' },
]

describe('LocationsLegend', () => {
  let app: App | undefined

  function mountLegend(hiddenKinds: string[] = []) {
    const props = reactive({ kinds, hiddenKinds, isDark: false })
    const container = document.createElement('div')
    app = createApp({
      render: () =>
        h(LocationsLegend, {
          ...props,
          'onUpdate:hiddenKinds': (value: string[]) =>
            (props.hiddenKinds = value),
        }),
    })
    app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
    app.mount(container)
    return {
      props,
      container,
      buttons: [...container.querySelectorAll('button')],
    }
  }

  afterEach(() => {
    app?.unmount()
    app = undefined
  })

  it('has one row per kind, with its name and the icon of the location', () => {
    const { container, buttons } = mountLegend()

    expect(buttons.map((button) => button.textContent?.trim())).toEqual([
      'Stations',
      'Other (points)',
      'Other (areas)',
    ])
    const icons = [...container.querySelectorAll('.locations-legend__icon')]
    expect(icons[0].querySelector('img')?.getAttribute('src')).toBe(
      'fews:station.svg',
    )
    expect(icons[1].querySelector('circle')).not.toBeNull()
    expect(icons[2].querySelector('polygon')).not.toBeNull()
  })

  it('stores what is switched off and leaves the other choices alone', async () => {
    const { props, buttons } = mountLegend(['of-another-node'])

    buttons[0].click()
    await nextTick()
    expect(props.hiddenKinds).toEqual(['of-another-node', 'stations'])
    expect(
      buttons.map((button) => button.getAttribute('aria-pressed')),
    ).toEqual(['false', 'true', 'true'])

    buttons[0].click()
    await nextTick()
    expect(props.hiddenKinds).toEqual(['of-another-node'])
  })
})
