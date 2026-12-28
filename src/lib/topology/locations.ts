import {
  DocumentFormat,
  Location,
  LocationsFilter,
  PiWebserviceProvider,
} from '@deltares/fews-pi-requests'
import { Feature, FeatureCollection, Geometry } from 'geojson'
import { createTransformRequestFn } from '../requests/transformRequest'

/**
 * Fetch the locations of each of a list of filterIds as GeoJSON.
 *
 * @returns Per filterId its locations, or undefined when its request failed.
 */
export async function fetchLocationsPerFilter(
  baseUrl: string,
  filterIds: string[],
  filterOptions?: Partial<LocationsFilter>,
  controller?: AbortController,
): Promise<(Feature<Geometry, Location>[] | undefined)[]> {
  controller?.signal.throwIfAborted()
  const provider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn({ controller }),
  })
  const settledResponses = await Promise.allSettled(
    filterIds.map((filterId) =>
      fetchLocationsAsGeoJsonForSingleFilterId(
        provider,
        filterId,
        filterOptions,
      ),
    ),
  )
  controller?.signal.throwIfAborted()
  const error = (
    settledResponses.find((res) => res.status === 'rejected') as
      | PromiseRejectedResult
      | undefined
  )?.reason
  if (error) console.error('Error fetching locations:', error)

  return settledResponses.map((res) =>
    res.status === 'fulfilled' ? res.value.features : undefined,
  )
}

export interface FilterAnswer {
  features: Feature<Geometry, Location>[]
  /** In ms */
  answeredAt: number
}

/**
 * Merges the answers of the filters into one GeoJSON, with each location once,
 * in the order of the filters. Of a location in several answers the latest one
 * counts, and of equally late ones the first.
 *
 * @returns The GeoJSON, and when each of its locations was answered.
 */
export function mergeLocations(answers: (FilterAnswer | undefined)[]) {
  const features: Feature<Geometry, Location>[] = []
  const answeredAt = new Map<string, number>()
  const indexes = new Map<string, number>()
  for (const answer of answers) {
    if (!answer) continue
    for (const feature of answer.features) {
      const locationId = feature.properties?.locationId
      if (locationId === undefined) {
        features.push(feature)
        continue
      }
      const index = indexes.get(locationId)
      if (index === undefined) {
        indexes.set(locationId, features.push(feature) - 1)
      } else if (answer.answeredAt > answeredAt.get(locationId)!) {
        features[index] = feature
      } else {
        continue
      }
      answeredAt.set(locationId, answer.answeredAt)
    }
  }
  const geojson: FeatureCollection<Geometry, Location> = {
    type: 'FeatureCollection',
    features,
  }
  return { geojson, answeredAt }
}

/**
 * Converts GeoJSON result to FEWS PI locations.
 *
 * The "properties" object for each feature in the GeoJSON is a valid FEWS PI location.
 *
 * @param geojson GeoJSON result with locations.
 * @returns List of FEWS PI locations.
 */
export function convertGeoJsonToFewsPiLocation(
  geojson: FeatureCollection<Geometry, Location>,
): Location[] {
  return geojson.features.map((feature) => feature.properties)
}

/**
 * Fetch locations for a single filterId.
 *
 * @param provider FEWS PI Webservices provider.
 * @param filterId FilterId for which to fetch locations as GeoJSON.
 * @returns GeoJSON result with locations for the specified filterId.
 */
async function fetchLocationsAsGeoJsonForSingleFilterId(
  provider: PiWebserviceProvider,
  filterId: string,
  filterOptions?: Partial<LocationsFilter>,
): Promise<FeatureCollection<Geometry, Location>> {
  const filter: LocationsFilter = {
    documentFormat: DocumentFormat.GEO_JSON,
    filterId: filterId,
    showParentLocations: true,
    includeIconNames: true,
    showThresholds: true,
    ...filterOptions,
  }
  const response = await provider.getLocations(filter)
  if (!isFeatureCollection(response)) {
    throw new Error('Expected GeoJSON FeatureCollection')
  }
  return response
}

function isFeatureCollection(
  geojson: unknown,
): geojson is FeatureCollection<Geometry, Location> {
  return (
    (geojson as FeatureCollection<Geometry, Location>).type ===
    'FeatureCollection'
  )
}

const locationSetCache = new Map<
  string,
  FeatureCollection<Geometry, Location>
>()

export async function fetchLocationSetAsGeoJson(
  baseUrl: string,
  locationSetId: string,
): Promise<FeatureCollection<Geometry, Location>> {
  const provider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })
  const filter = {
    documentFormat: DocumentFormat.GEO_JSON,
    locationSetId: locationSetId,
  }
  if (locationSetCache.has(locationSetId)) {
    return locationSetCache.get(locationSetId)!
  }
  const response = await provider.getLocations(filter)
  if (!isFeatureCollection(response)) {
    throw new Error('Expected GeoJSON FeatureCollection')
  }
  locationSetCache.set(locationSetId, response)
  return response
}

/**
 * Fetch locations based on a LocationsFilter.
 *
 * @param baseUrl - The base URL of the FEWS PI Webservice.
 * @param locationsFilter - The filter to apply when fetching locations.
 * @return A promise that resolves to an array of Location objects.
 * @throws Error if the fetch operation fails.
 */
export async function fetchLocations(
  baseUrl: string,
  locationsFilter: LocationsFilter,
): Promise<Location[]> {
  const provider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })
  try {
    const response = await provider.getLocations({
      ...locationsFilter,
      documentFormat: DocumentFormat.PI_JSON,
    })
    return response.locations
  } catch (error) {
    console.error('Error fetching locations:', error)
  }
  return []
}

export function createLocationToChildrenMap(locations: Location[]) {
  const nodeToChildrenMap = new Map<string, Location[]>()

  locations.forEach((loc) => {
    if (loc.parentLocationId === undefined) return

    if (!nodeToChildrenMap.has(loc.parentLocationId)) {
      nodeToChildrenMap.set(loc.parentLocationId, [])
    }
    nodeToChildrenMap.get(loc.parentLocationId)?.push(loc)
  })

  return nodeToChildrenMap
}
