// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createApp, h, nextTick, ref } from 'vue'
import MapToolsControl from '@/components/map/MapToolsControl.vue'

const mocks = vi.hoisted(() => ({
  control: undefined as { isExpanded: boolean } | undefined,
  idle: [] as (() => void)[],
  styleLoaded: false,
}))

vi.mock('@watergis/maplibre-gl-terradraw', () => ({
  // Like the library: collapsing starts TerraDraw, which needs a loaded style
  MaplibreMeasureControl: class {
    expanded: boolean
    terraDraw = {
      enabled: false,
      start: () => {
        if (!mocks.styleLoaded) throw new Error('Style is not done loading.')
        this.terraDraw.enabled = true
      },
      on: () => {},
      getMode: () => 'static',
      setMode: () => {},
      getSnapshot: () => [],
    }
    constructor(options: { open: boolean }) {
      this.expanded = options.open
      mocks.control = this
    }
    get isExpanded() {
      return this.expanded
    }
    set isExpanded(value: boolean) {
      this.expanded = value
      if (!value && !this.terraDraw.enabled) this.terraDraw.start()
    }
    getTerraDrawInstance() {
      return this.terraDraw
    }
    on() {}
    recalc() {}
  },
}))
vi.mock('@/services/useMap', () => ({
  useMap: () => ({
    map: {
      addControl: () => {},
      removeControl: () => {},
      once: (_: string, callback: () => void) => mocks.idle.push(callback),
      triggerRepaint: () => {},
    },
  }),
}))
vi.mock('@/services/useBaseMap', () => ({
  useBaseMap: () => ({ mapStyle: ref('style') }),
}))
vi.mock('@/services/useMapIsDark', () => ({ useMapIsDark: () => ref(false) }))
vi.mock('@/stores/userSettings', () => ({
  useUserSettingsStore: () => ({ get: () => ({ value: true }) }),
}))
vi.mock('@/stores/alerts', () => ({ useAlertsStore: () => ({}) }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('@/lib/map/terraDraw', () => ({
  getLineLayerLabelSpec: () => ({}),
  getModeOptions: () => ({}),
  getPolygonLayerSpec: () => ({}),
}))

function becomeIdle() {
  mocks.styleLoaded = true
  mocks.idle.splice(0).forEach((callback) => callback())
}

function mountControl() {
  const docked = ref(false)
  const errorHandler = vi.fn()
  const app = createApp({
    render: () => h(MapToolsControl, { docked: docked.value }),
  })
  app.config.errorHandler = errorHandler
  app.mount(document.createElement('div'))
  return { app, docked, errorHandler }
}

describe('MapToolsControl', () => {
  beforeEach(() => {
    mocks.idle = []
    mocks.styleLoaded = false
  })

  it('collapses after the style has loaded when docked before that', async () => {
    const { app, docked, errorHandler } = mountControl()

    docked.value = true
    await nextTick()
    expect(errorHandler).not.toHaveBeenCalled()

    becomeIdle()
    expect(mocks.control?.isExpanded).toBe(false)
    app.unmount()
  })

  it('collapses and expands directly once the map has been idle', async () => {
    const { app, docked } = mountControl()
    becomeIdle()
    expect(mocks.control?.isExpanded).toBe(true)

    docked.value = true
    await nextTick()
    expect(mocks.control?.isExpanded).toBe(false)
    docked.value = false
    await nextTick()
    expect(mocks.control?.isExpanded).toBe(true)
    app.unmount()
  })
})
