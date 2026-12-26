import type { ActionRequest } from '@deltares/fews-pi-requests'
import type { ThresholdLine } from '@/lib/charts/types/ThresholdLine'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { SeriesHeader } from '@/lib/timeseries/types/SeriesHeader'
import { getResources } from './chartMarks'
import type { ThresholdLevel } from './thresholds'

export interface ThresholdGroup {
  id: string
  name: string
}

/** The groups of each level, by its id */
export type LevelGroups = ReadonlyMap<string, ThresholdGroup[]>

type HeaderThreshold = NonNullable<SeriesHeader['thresholds']>[number]

const getTexts = ({ name, label }: HeaderThreshold) =>
  [name, label].map((text) => text?.trim()).filter((text) => !!text)

function getValue({ value }: HeaderThreshold): number {
  // An empty text is no number, although `Number` makes it zero
  return value?.trim() ? Number(value) : Number.NaN
}

/** FEWS can have 152.09999 for 152.1, as a number of single precision */
export function isSameValue(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a))
}

const countUnique = (values: unknown[]) => new Set(values).size

/**
 * What the header of a series says about one of its configured thresholds.
 * More than one when it is in several groups.
 */
function findHeaderThresholds(
  { value, description }: ThresholdLine,
  configured: ThresholdLine[],
  headers: HeaderThreshold[],
): HeaderThreshold[] {
  const name = description.trim()
  const sameValue = headers.filter((header) =>
    isSameValue(value, getValue(header)),
  )
  const sameName = headers.filter((header) => getTexts(header).includes(name))
  const same = sameValue.filter((header) => sameName.includes(header))
  if (same.length > 0) return same

  // Another value after a conversion of the datum or the unit
  const isOnlyName =
    countUnique(sameName.map(getValue)) === 1 &&
    configured.filter((other) => other.description.trim() === name).length === 1
  if (isOnlyName) return sameName

  // The display can have a text of its own
  const isOnlyValue =
    countUnique(sameValue.map((header) => getTexts(header)[0])) === 1 &&
    configured.filter((other) => isSameValue(value, other.value)).length === 1
  return isOnlyValue ? sameValue : []
}

export function getLevelGroups(
  levels: ThresholdLevel[],
  resources: Record<string, Series>,
): LevelGroups {
  const result = new Map<string, ThresholdGroup[]>()
  for (const { id, sources } of levels) {
    const groups = new Map<string, ThresholdGroup>()
    for (const { item, threshold } of sources) {
      const headers = item.dataResources
        .flatMap((resource) => getResources(resource, resources))
        .flatMap(({ header }) => header.thresholds ?? [])
      for (const { groupId, groupName } of findHeaderThresholds(
        threshold,
        item.thresholds ?? [],
        headers,
      )) {
        const groupKey = groupId || groupName
        if (!groupKey || groups.has(groupKey)) continue
        groups.set(groupKey, { id: groupKey, name: groupName || groupKey })
      }
    }
    if (groups.size > 0) result.set(id, [...groups.values()])
  }
  return result
}

/**
 * The requests of the charts, which also ask the groups of the thresholds. Only
 * for series with configured thresholds, as others have nothing to group.
 */
export function getRequestsWithThresholds(
  config: Pick<DisplayConfig, 'requests' | 'subplots'>,
): ActionRequest[] {
  const keys = new Set(
    config.subplots
      .flatMap(({ series }) => series)
      .filter(
        ({ thresholds, thresholdAxis }) =>
          !!thresholds?.length && thresholdAxis !== 'none',
      )
      .flatMap(({ dataResources }) => dataResources),
  )
  return config.requests.map((item) => {
    const { key, request } = item
    if (
      key === undefined ||
      !keys.has(key) ||
      request.includes('/timeseries/grid?') ||
      /[?&]showThresholds=/.test(request)
    ) {
      return item
    }
    const separator = request.includes('?') ? '&' : '?'
    return { ...item, request: `${request}${separator}showThresholds=true` }
  })
}
