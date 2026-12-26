/**
 * What the filters of the map leave out, for the label in the map bar. A
 * location that is dimmed is still on the map; only one that is not drawn
 * counts as hidden.
 */
import type { Location } from '@deltares/fews-pi-requests'
import type { FeatureCollection, Geometry } from 'geojson'
import type { DeepRequiredMapSettings } from '@/lib/topology/componentSettings'
import { getLocationCategory, getZoomRange } from './locations'

export interface FilteredLocation {
  id: string
  kind: string
  isCrossing: boolean
  minZoom: number
  maxZoom: number
}

type LayerSettings = Pick<
  DeepRequiredMapSettings['locationsLayer'],
  'minZoom' | 'maxZoom'
>

export function toFilteredLocations(
  geojson: FeatureCollection<Geometry, Location>,
  settings: LayerSettings,
): FilteredLocation[] {
  return geojson.features.map((feature) => ({
    id: feature.properties.locationId,
    kind: getLocationCategory(feature),
    isCrossing: (feature.properties.thresholdSeverity ?? 0) > 0,
    ...getZoomRange(feature.properties, settings),
  }))
}

export interface MapFilters {
  showLocations: boolean
  hiddenKinds: string[]
  /** The locations of the selected levels; none without a level */
  levelLocationIds?: string[]
  hideOthers: boolean
  zoom: number
  /** These are always drawn */
  selectedLocationIds: string[]
}

export interface MapFilterStatus {
  /** Crossings that are not drawn, whatever the cause */
  hiddenCrossings: number
  /** Locations of the selected levels that are drawn, of all it could be */
  level?: { shown: number; total: number }
  /** Hidden crossings per cause. One can have more than one cause. */
  kinds: { id: string; crossings: number }[]
  locationsOff?: { crossings: number }
  outsideZoom: string[]
  /** Those of `outsideZoom` that no other filter hides */
  onlyOutsideZoom: string[]
}

export function getMapFilterStatus(
  locations: FilteredLocation[],
  filters: MapFilters,
): MapFilterStatus {
  const selected = new Set(filters.selectedLocationIds)
  const hiddenKinds = new Set(filters.hiddenKinds)
  const ofLevels = filters.levelLocationIds && new Set(filters.levelLocationIds)
  const isInZoom = ({ minZoom, maxZoom }: FilteredLocation) =>
    filters.zoom >= minZoom && filters.zoom <= maxZoom
  const passesFilters = (location: FilteredLocation) =>
    filters.showLocations &&
    !hiddenKinds.has(location.kind) &&
    !(filters.hideOthers && ofLevels && !ofLevels.has(location.id))
  const isDrawn = (location: FilteredLocation) =>
    selected.has(location.id) || (passesFilters(location) && isInZoom(location))

  const crossings = locations.filter((location) => location.isCrossing)
  const hidden = crossings.filter((location) => !isDrawn(location))

  const outsideZoom = hidden.filter((location) => !isInZoom(location))

  const kinds = new Map<string, number>()
  if (hiddenKinds.size > 0) {
    for (const { kind } of locations) {
      if (hiddenKinds.has(kind)) kinds.set(kind, 0)
    }
    for (const { kind } of hidden) {
      if (kinds.has(kind)) kinds.set(kind, kinds.get(kind)! + 1)
    }
  }

  return {
    hiddenCrossings: hidden.length,
    level: ofLevels && countLevel(locations, crossings, ofLevels, isDrawn),
    kinds: [...kinds].map(([id, count]) => ({ id, crossings: count })),
    locationsOff: filters.showLocations
      ? undefined
      : { crossings: hidden.length },
    outsideZoom: outsideZoom.map(({ id }) => id),
    onlyOutsideZoom: outsideZoom.filter(passesFilters).map(({ id }) => id),
  }
}

/**
 * Of the locations with a crossing. A level of severity 0 has locations without
 * one, so then it is of all locations.
 */
function countLevel(
  locations: FilteredLocation[],
  crossings: FilteredLocation[],
  ofLevels: Set<string>,
  isDrawn: (location: FilteredLocation) => boolean,
) {
  const matches = locations.filter((location) => ofLevels.has(location.id))
  const isOfCrossings = matches.every((location) => location.isCrossing)
  return {
    shown: matches.filter(isDrawn).length,
    total: isOfCrossings ? crossings.length : locations.length,
  }
}

export function isMapFiltered(status: MapFilterStatus): boolean {
  return (
    status.hiddenCrossings > 0 ||
    !!status.level ||
    status.kinds.length > 0 ||
    !!status.locationsOff
  )
}
