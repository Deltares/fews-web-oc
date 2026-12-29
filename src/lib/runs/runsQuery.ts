import type { LocationQuery } from 'vue-router'

/**
 * The picked runs in the URL query, by their ids alone:
 *
 * - `runs`: the picked runs, in the order in which they were picked;
 * - `mapRun`: the one of them that the maps show. Without it they show the
 *   current run, also when that is a newer one by then.
 */
export const RUNS_QUERY = 'runs'
export const MAP_RUN_QUERY = 'mapRun'

/** More would make a long address, and charts that nobody can read */
export const MAX_RUNS = 20

/** What FEWS uses in an id. No commas, spaces, slashes, quotes or brackets */
const TASK_RUN_ID = /^[\p{L}\p{N}_.:@+-]{1,100}$/u

export interface RunsOfQuery {
  ids: string[]
  mapRunId?: string
  /** Something was left out: too many, or a text that is no id */
  isCut: boolean
}

/** Only texts that can be ids; everything else in the address is ignored */
export function runsFromQuery(query: LocationQuery): RunsOfQuery {
  const read = (name: string) =>
    [query[name]].flat().flatMap((value) => value?.split(',') ?? [])
  const asked = [...new Set(read(RUNS_QUERY).filter(Boolean))]
  const ids = asked.filter((id) => TASK_RUN_ID.test(id)).slice(0, MAX_RUNS)
  const mapRunId = ids.find((id) => id === read(MAP_RUN_QUERY)[0])
  return { ids, mapRunId, isCut: ids.length < asked.length }
}

/** The parts of the query, undefined for those that are not in the address */
export function runsToQuery(
  pickedIds: readonly string[],
  mapRunId: string | undefined,
): Record<typeof RUNS_QUERY | typeof MAP_RUN_QUERY, string | undefined> {
  const usable = pickedIds.filter((id) => TASK_RUN_ID.test(id))
  const mapId = usable.find((id) => id === mapRunId)
  // The one on the map goes along, also when it was picked last
  const others = new Set(
    usable
      .filter((id) => id !== mapId)
      .slice(0, mapId ? MAX_RUNS - 1 : MAX_RUNS),
  )
  const ids = usable.filter((id) => id === mapId || others.has(id))
  return {
    [RUNS_QUERY]: ids.join(',') || undefined,
    [MAP_RUN_QUERY]: mapId,
  }
}
