import type { Location } from '@deltares/fews-pi-requests'
import type { FeatureCollection, Geometry } from 'geojson'
import {
  getLocationCategory,
  getLocationGroupName,
  isPointGeometry,
  type LocationWithIconLabel,
} from './locations'

/** A group of locations that the user can switch off */
export interface LocationKind {
  /** As `getLocationCategory` gives it */
  id: string
  /** The name of the group: its label, else the file name of its icon */
  groupName?: string
  /** The label FEWS has for the group, when it is not just a file name */
  label?: string
  /** The icon of the location itself, never that of a level */
  iconName?: string
  geometry: 'points' | 'lines' | 'areas'
}

/** The kinds of the locations, those with an icon first, then by name */
export function getLocationKinds(
  geojson: FeatureCollection<Geometry, Location>,
): LocationKind[] {
  const kinds = new Map<string, LocationKind>()
  for (const feature of geojson.features) {
    const location: LocationWithIconLabel = feature.properties
    const id = getLocationCategory(feature)
    const kind = kinds.get(id)
    if (!kind) {
      kinds.set(id, {
        id,
        groupName: getLocationGroupName(location),
        label: getLabel(location),
        iconName: location.iconName || undefined,
        geometry: getGeometry(feature.geometry),
      })
    } else {
      kind.iconName ??= location.iconName || undefined
      if (getGeometry(feature.geometry) === 'areas') kind.geometry = 'areas'
    }
  }
  const hasIcon = (kind: LocationKind) =>
    kind.geometry === 'points' && kind.iconName !== undefined
  return [...kinds.values()].sort(
    (a, b) =>
      Number(hasIcon(b)) - Number(hasIcon(a)) ||
      (a.groupName ?? '').localeCompare(b.groupName ?? '') ||
      a.id.localeCompare(b.id),
  )
}

function getLabel({ iconLabel }: LocationWithIconLabel): string | undefined {
  return iconLabel && !imageExtension.test(iconLabel) ? iconLabel : undefined
}

function getGeometry(geometry: Geometry): LocationKind['geometry'] {
  if (isPointGeometry(geometry)) return 'points'
  return geometry.type === 'LineString' || geometry.type === 'MultiLineString'
    ? 'lines'
    : 'areas'
}

const imageExtension = /\.(svg|png|gif|jpe?g|bmp|ico|webp)$/i

/** "river_gauge.svg" as "river gauge"; other names stay as they are */
function toReadableName(name: string): string {
  if (!imageExtension.test(name)) return name
  return name.replace(imageExtension, '').replaceAll('_', ' ').trim()
}

/**
 * A name for each kind that no other kind has: the name of the group, with its
 * geometry when a group has points and areas, and numbered when that is not
 * enough.
 */
export function nameLocationKinds(
  kinds: LocationKind[],
  texts: { other: string } & Record<LocationKind['geometry'], string>,
): Map<string, string> {
  const base = kinds.map(
    ({ groupName }) => toReadableName(groupName ?? '') || texts.other,
  )
  const isShared = (name: string) =>
    base.indexOf(name) !== base.lastIndexOf(name)
  const names = new Map<string, string>()
  const used = new Set<string>(base.filter((name) => !isShared(name)))
  kinds.forEach((kind, index) => {
    let name = base[index]
    if (isShared(name)) {
      const full = `${name} (${texts[kind.geometry]})`
      name = full
      let number = 2
      while (used.has(name)) {
        name = `${full} ${number}`
        number += 1
      }
      used.add(name)
    }
    names.set(kind.id, name)
  })
  return names
}

/** The choice as the WebOC stored it before, per icon instead of per kind */
export interface FormerChoice {
  known: string[]
  selected: string[]
}

/**
 * What the user chose before for a kind. A kind had a category for each icon of
 * a level, so it is only off when all of these were. Returns the choice without
 * the categories of this kind, so that it is taken over once.
 */
export function takeFormerChoice(kind: LocationKind, former: FormerChoice) {
  const isOfKind = (category: string) =>
    kind.geometry === 'points'
      ? category.startsWith(`${kind.groupName}-`)
      : category === kind.id
  const own = former.known.filter(isOfKind)
  const isOff =
    own.length > 0 && !own.some((id) => former.selected.includes(id))
  return {
    isOff,
    former: {
      known: former.known.filter((category) => !isOfKind(category)),
      selected: former.selected.filter((category) => !isOfKind(category)),
    },
  }
}
