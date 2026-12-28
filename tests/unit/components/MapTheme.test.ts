// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { createApp, h, nextTick, ref, type App } from 'vue'
import MapTheme from '@/components/map/MapTheme.vue'
import MapThemeProvider from '@/components/map/MapThemeProvider.vue'

const { container, isDark } = vi.hoisted(() => ({
  container: document.createElement('div'),
  isDark: { value: undefined as unknown as { value: boolean } },
}))

vi.mock('@/services/useMap', () => ({
  useMap: () => ({ map: { getContainer: () => container } }),
}))
vi.mock('@/services/useMapIsDark', () => ({
  useMapIsDark: () => isDark.value,
}))

let app: App | undefined

function mount(component: object, slot?: () => unknown) {
  const root = document.createElement('div')
  app = createApp({ render: () => h(component, null, slot) })
  app.mount(root)
  return root
}

afterEach(() => {
  app?.unmount()
  app = undefined
})

describe('map theme follows the base map', () => {
  it('sets data-theme and the map class on the map container', async () => {
    const dark = ref(true)
    isDark.value = dark
    mount(MapTheme)
    expect(container.dataset.theme).toBe('dark')
    expect(container.classList.contains('map--dark')).toBe(true)

    dark.value = false
    await nextTick()
    expect(container.dataset.theme).toBe('light')
    expect(container.classList.contains('map--light')).toBe(true)
    expect(container.classList.contains('map--dark')).toBe(false)

    app?.unmount()
    app = undefined
    expect(container.dataset.theme).toBeUndefined()
  })

  it('gives the custom controls the theme of the base map', async () => {
    const dark = ref(false)
    isDark.value = dark
    const root = mount(MapThemeProvider, () => h('button', 'Layers'))
    const provider = root.querySelector('[data-name="ui-theme-provider"]')
    expect(provider?.getAttribute('data-theme')).toBe('light')
    expect(provider?.querySelector('button')).not.toBeNull()

    dark.value = true
    await nextTick()
    expect(provider?.getAttribute('data-theme')).toBe('dark')
    expect(provider?.classList.contains('v-theme--dark')).toBe(true)
  })
})
