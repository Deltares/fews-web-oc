// @vitest-environment jsdom
import { createApp, defineComponent, h, ref, type PropType } from 'vue'
import { describe, expect, it } from 'vite-plus/test'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { provideMapSync, useMapSync } from '@/services/useMapSync'
import { isAutomaticMove, moveOrigin } from '@/lib/map/moves'

type Listener = (event: object) => void

class FakeMap {
  zoom = 0
  lastEvent: object = {}
  private readonly listeners = new Set<Listener>()
  on = (_name: string, listener: Listener) => this.listeners.add(listener)
  off = (_name: string, listener: Listener) => this.listeners.delete(listener)
  getCenter = () => [0, 0]
  getZoom = () => this.zoom
  getBearing = () => 0
  getPitch = () => 0
  jumpTo = ({ zoom }: { zoom: number }, eventData: object = {}) => {
    this.zoom = zoom
    this.lastEvent = eventData
    ;[...this.listeners].forEach((listener) => listener(eventData))
  }
}

const SyncedMap = defineComponent({
  props: { map: { type: Object as PropType<FakeMap>, required: true } },
  setup(props) {
    useMapSync(props.map as unknown as MapLibreMap)
    return () => null
  },
})

function mountMaps() {
  const maps = [new FakeMap(), new FakeMap(), new FakeMap()]
  const shown = ref([0, 1, 2])
  const app = createApp({
    setup() {
      provideMapSync()
      return () =>
        shown.value.map((key) => h(SyncedMap, { key, map: maps[key] }))
    },
  })
  app.mount(document.createElement('div'))
  return { app, maps, shown }
}

describe('useMapSync', () => {
  it('keeps the other maps together when the first of three is closed', async () => {
    const { app, maps, shown } = mountMaps()
    maps[0].jumpTo({ zoom: 3 })
    expect(maps.map(({ zoom }) => zoom)).toEqual([3, 3, 3])

    shown.value = [1, 2]
    await Promise.resolve()
    maps[1].jumpTo({ zoom: 5 })
    expect(maps.map(({ zoom }) => zoom)).toEqual([3, 5, 5])
    maps[2].jumpTo({ zoom: 7 })
    expect(maps.map(({ zoom }) => zoom)).toEqual([3, 7, 7])
    app.unmount()
  })

  it('says to the others whether the user moved the map', () => {
    const { app, maps } = mountMaps()
    maps[0].jumpTo({ zoom: 3 }, moveOrigin(true))
    expect(isAutomaticMove(maps[2].lastEvent)).toBe(true)
    maps[0].jumpTo({ zoom: 4 })
    expect(isAutomaticMove(maps[2].lastEvent)).toBe(false)
    app.unmount()
  })
})
