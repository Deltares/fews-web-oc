import { type MaybeRefOrGetter, shallowRef, toValue, watch } from 'vue'
import type { FeatureCollection, Geometry } from 'geojson'
import {
  DocumentFormat,
  PiWebserviceProvider,
  type Location,
  type LocationsFilter,
} from '@deltares/fews-pi-requests'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'

// The FEWS web services accept layerId, but the types of
// @deltares/fews-pi-requests do not list it yet.
type LayerLocationsFilter = LocationsFilter & { layerId: string }

const emptyFeatureCollection: FeatureCollection<Geometry, Location> = {
  type: 'FeatureCollection',
  features: [],
}

/**
 * Loads the locations (points and polygons) of a WMS layer, i.e. of the
 * series of a FEWS gridPlot, as GeoJSON.
 *
 * @param layerName WMS layer name (the gridPlotId), or undefined to load
 *                  nothing.
 */
export function useLayerLocations(
  baseUrl: string,
  layerName: MaybeRefOrGetter<string | undefined>,
  filterOptions?: MaybeRefOrGetter<Partial<LocationsFilter> | undefined>,
) {
  const provider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  const geojson = shallowRef<FeatureCollection<Geometry, Location>>(
    emptyFeatureCollection,
  )
  const locations = shallowRef<Location[]>([])
  const error = shallowRef<string>()

  watch(
    () => JSON.stringify([toValue(layerName), toValue(filterOptions)]),
    async (_key, _old, onCleanup) => {
      const name = toValue(layerName)
      geojson.value = emptyFeatureCollection
      locations.value = []
      error.value = undefined
      if (!name) return

      let cancelled = false
      onCleanup(() => (cancelled = true))
      try {
        const filter: LayerLocationsFilter = {
          ...toValue(filterOptions),
          layerId: name,
          documentFormat: DocumentFormat.GEO_JSON,
        }
        const response = (await provider.getLocations(filter)) as unknown as
          FeatureCollection<Geometry, Location> | undefined
        if (cancelled) return
        if (response?.type !== 'FeatureCollection') {
          throw new Error('Expected GeoJSON FeatureCollection')
        }
        geojson.value = response
        locations.value = response.features.map((feature) => feature.properties)
      } catch (e) {
        if (cancelled) return
        console.error(`Failed to load locations of layer ${name}`, e)
        error.value = 'error-loading'
      }
    },
    { immediate: true },
  )

  return { geojson, locations, error }
}
