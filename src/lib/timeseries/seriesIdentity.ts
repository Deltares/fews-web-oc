import type { Header } from '@deltares/fews-pi-requests'
import type { SeriesHeader } from './types/SeriesHeader'

/** The ids of qualifiers have no order; FEWS can give a single one as text */
function getQualifiers({ qualifierId }: Header): string[] {
  const ids: string[] = qualifierId === undefined ? [] : [qualifierId].flat()
  return ids.toSorted((a, b) => a.localeCompare(b))
}

/**
 * What a series says something about: its location, parameter and qualifiers.
 * Equal for e.g. a hindcast and the forecast after it, that are of two models.
 */
export function getSeriesPlace(
  header: Pick<SeriesHeader, 'identity'> | undefined,
): string | undefined {
  if (!header?.identity) return undefined
  const [, , locationId, parameterId, qualifiers] = JSON.parse(header.identity)
  return JSON.stringify([locationId, parameterId, qualifiers])
}

/**
 * What a time series is apart from its run and values: equal for two runs only
 * when model, location, parameter, qualifiers, time step and member are.
 */
export function getSeriesIdentity(header: Header): string {
  return JSON.stringify([
    header.type,
    header.moduleInstanceId,
    header.locationId,
    header.parameterId,
    getQualifiers(header),
    Object.entries(header.timeStep ?? {}).toSorted(([a], [b]) =>
      a.localeCompare(b),
    ),
    header.ensembleId,
    header.ensembleMemberId ?? header.ensembleMemberIndex,
  ])
}
