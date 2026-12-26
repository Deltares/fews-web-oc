import { onUnmounted, onMounted, inject, provide, type InjectionKey } from 'vue'
import type { Map as MaplibreMap, MapLibreEvent } from 'maplibre-gl'
import { isAutomaticMove, moveOrigin } from '@/lib/map/moves'

interface SynchronizedMap {
  map: MaplibreMap
  onMove: (event: MapLibreEvent) => void
}

const MAP_SYNC_KEY = Symbol('mapSync') as InjectionKey<Set<SynchronizedMap>>

export function provideMapSync() {
  provide(MAP_SYNC_KEY, new Set<SynchronizedMap>())
}

/**
 * Synchronize movements of multiple maps.
 *
 * This ensures that interactions resulting in map movements
 * are mirrored across all synchronized maps without causing
 * infinite loops or interrupting prolonged movements.
 */
export function useMapSync(mapInstance: MaplibreMap | undefined) {
  const maps = inject(MAP_SYNC_KEY, undefined)
  // Do nothing if mapSync is not provided
  if (!maps || !mapInstance) return

  const self: SynchronizedMap = {
    map: mapInstance,
    onMove: (event) => {
      maps.forEach(({ map, onMove }) => map.off('move', onMove))
      const camera = {
        center: mapInstance.getCenter(),
        zoom: mapInstance.getZoom(),
        bearing: mapInstance.getBearing(),
        pitch: mapInstance.getPitch(),
      }
      maps.forEach((other) => {
        if (other === self) return
        other.map.jumpTo(camera, moveOrigin(isAutomaticMove(event)))
      })
      maps.forEach(({ map, onMove }) => map.on('move', onMove))
    },
  }

  onMounted(() => {
    maps.add(self)
    mapInstance.on('move', self.onMove)
  })

  onUnmounted(() => {
    maps.delete(self)
    mapInstance.off('move', self.onMove)
  })
}

/** The other maps that move together with this one */
export function useSynchronizedMaps(mapInstance: MaplibreMap | undefined) {
  const maps = inject(MAP_SYNC_KEY, undefined)
  return () =>
    [...(maps ?? [])].map(({ map }) => map).filter((map) => map !== mapInstance)
}
