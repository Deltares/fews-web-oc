// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref, type App } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ColourPanel from '@/components/wms/panel/ColourPanel.vue'
import {
  provideColourScalesStore,
  useColourScalesStore,
  type ColourScale,
} from '@/stores/colourScales'
import { i18n, setI18nLanguage } from '@/plugins/i18n'

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'http://example.test/FewsWebServices' },
}))

vi.mock('@/services/useWms', () => ({
  fetchWmsLegend: vi.fn(async () => ({
    title: 'Water level',
    unit: 'm',
    legend: [
      { lowerValue: 0, color: '#0000ff' },
      { lowerValue: 10, color: '#ff0000' },
    ],
  })),
  useWmsLegend: vi.fn(() => ref(undefined)),
}))

describe('ColourPanel store scoping', () => {
  let app: App | undefined
  let host: HTMLDivElement | undefined

  beforeEach(async () => {
    await setI18nLanguage(i18n, 'en-GB')
    host = document.createElement('div')
    document.body.appendChild(host)
  })

  afterEach(() => {
    app?.unmount()
    app = undefined
    host?.remove()
    host = undefined
  })

  it('updates only the scoped dialog store and leaves the app store unchanged', async () => {
    const appPinia = createPinia()
    const dialogPinia = createPinia()
    setActivePinia(appPinia)

    const appStore = useColourScalesStore(appPinia)
    const dialogStore = useColourScalesStore(dialogPinia)
    setActivePinia(appPinia)

    const style = { name: 'water_level', title: 'Water level' }
    await appStore.addScale(style, 'estuary_level', true, [style])
    await dialogStore.addScale(style, 'estuary_level', true, [style])

    const selectedDialogScale = ref<ColourScale | undefined>(
      dialogStore.scales['estuary_level|water_level'],
    )

    const Wrapper = defineComponent({
      setup() {
        provideColourScalesStore(dialogStore)
        return () =>
          h(ColourPanel, {
            modelValue: selectedDialogScale.value,
            'onUpdate:modelValue': (scale?: ColourScale) => {
              selectedDialogScale.value = scale
            },
            items: [dialogStore.scales['estuary_level|water_level']],
          })
      },
    })

    app = createApp(Wrapper)
    app.use(appPinia)
    app.use(i18n)
    app.mount(host!)
    await nextTick()

    const inputs = host!.querySelectorAll('input')
    expect(inputs).toHaveLength(2)

    inputs[0].value = '2'
    inputs[0].dispatchEvent(new Event('input'))
    inputs[1].value = '8'
    inputs[1].dispatchEvent(new Event('input'))
    await nextTick()
    inputs[1].dispatchEvent(new Event('blur'))
    await nextTick()

    expect(dialogStore.scales['estuary_level|water_level'].range).toEqual({
      min: 2,
      max: 8,
    })
    expect(dialogStore.scales['estuary_level|water_level'].requestRange).toBe(
      '2,8',
    )

    // The global store of the app behind the dialog stays untouched
    expect(appStore.scales['estuary_level|water_level'].range).toEqual({
      min: 0,
      max: 10,
    })
    expect(appStore.scales['estuary_level|water_level'].isInitialRange).toBe(
      true,
    )
    expect(
      appStore.scales['estuary_level|water_level'].requestRange,
    ).toBeUndefined()

    const resetButton = host!.querySelector('button[aria-label]')!
    resetButton.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()

    expect(dialogStore.scales['estuary_level|water_level'].range).toEqual({
      min: 0,
      max: 10,
    })
    expect(appStore.scales['estuary_level|water_level'].range).toEqual({
      min: 0,
      max: 10,
    })
  })
})
