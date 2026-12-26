import type { Header } from '@deltares/fews-pi-requests'

/** The ids of qualifiers have no order; FEWS can give a single one as text */
function getQualifiers({ qualifierId }: Header): string[] {
  const ids: string[] = qualifierId === undefined ? [] : [qualifierId].flat()
  return ids.toSorted((a, b) => a.localeCompare(b))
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
