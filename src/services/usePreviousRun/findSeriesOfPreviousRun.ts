import {
  DocumentFormat,
  PiWebserviceProvider,
  type Header,
  type TaskRunsFilter,
} from '@deltares/fews-pi-requests'
import type { ChartSeries } from '@/lib/charts/types/ChartSeries'
import { convertTimestampToFewsPiParameter } from '@/lib/date'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  findPreviousRun,
  getSeriesOfRun,
  type ModelRun,
} from '@/lib/runs/previousRun'
import { getSeriesIdentity } from '@/lib/timeseries/seriesIdentity'
import { fetchDisplaysOfRun } from '@/services/useDisplayConfig'

export interface PreviousRunQuery {
  display: DisplayConfig
  item: ChartSeries
  taskRunId: string
  /** Of the loaded series, see `getSeriesIdentity` */
  identity: string
}

/** Why there is no series to compare with */
export type NotFound =
  /** FEWS does not know the run of the series any more */
  | 'unknownRun'
  /** The model has no earlier run with the same settings */
  | 'none'
  /** That run does not have this series */
  | 'notInRun'

export type PreviousRunResult =
  | { type: NotFound; t0?: Date }
  | { type: 'found'; t0: Date; taskRunId: string; request: string }

const DAY = 86_400_000
/** How far to look back for a run; most models run each day or more often */
const SEARCH_DAYS = [7, 90]
const FIRST_TIME = Date.UTC(1900, 0, 1)

/** What one display needs for all of its series */
interface RunOfDisplay {
  previous: ModelRun
  displays: DisplayConfig[]
}

/**
 * Finds the previous run of a series and the request for the same series of
 * that run. FEWS has no request for "the run before this one": a time series id
 * is of one run, so the run comes from the task runs, and the id from the
 * display as FEWS gives it for that run.
 */
export function createPreviousRunFinder(baseUrl: string) {
  // The display of a run can be large and does not change
  let known: { key: string; value: RunOfDisplay } | undefined

  async function find(
    { display, item, taskRunId, identity }: PreviousRunQuery,
    controller: AbortController,
  ): Promise<PreviousRunResult> {
    const provider = new PiWebserviceProvider(baseUrl, {
      transformRequestFn: createTransformRequestFn({ controller }),
    })
    async function fetchRuns(filter: TaskRunsFilter): Promise<ModelRun[]> {
      const { taskRuns } = await provider.getTaskRuns({
        ...filter,
        documentFormat: DocumentFormat.PI_JSON,
      })
      return taskRuns ?? []
    }

    async function findRun(): Promise<ModelRun | 'unknownRun' | 'none'> {
      const runs = await fetchRuns({ taskRunIds: taskRunId })
      const run = runs.find(({ id }) => id === taskRunId)
      const t0 = Date.parse(run?.time0 ?? '')
      if (!run || Number.isNaN(t0)) return 'unknownRun'
      const starts = [...SEARCH_DAYS.map((days) => t0 - days * DAY), FIRST_TIME]
      for (const start of starts) {
        const previous = findPreviousRun(
          run,
          await fetchRuns({
            workflowId: run.workflowId,
            startForecastTime: convertTimestampToFewsPiParameter(start),
            endForecastTime: convertTimestampToFewsPiParameter(t0),
          }),
        )
        if (previous) return previous
      }
      return 'none'
    }

    async function fetchHeader(request: string): Promise<Header | undefined> {
      const [path, search] = request.split('?')
      const parameters = new URLSearchParams(search)
      parameters.set('onlyHeaders', 'true')
      const { timeSeries } = await provider.getTimeSeriesWithRelativeUrl(
        `${path}?${parameters}`,
      )
      return timeSeries?.length === 1 ? timeSeries[0].header : undefined
    }

    /** By their headers: a name says nothing about e.g. the qualifiers */
    async function findRequest(requests: string[]) {
      const headers = await Promise.all(requests.map(fetchHeader))
      return requests.find((_, index) => {
        const header = headers[index]
        return header && getSeriesIdentity(header) === identity
      })
    }

    const filter = display.filter!
    const key = JSON.stringify([filter, taskRunId])
    if (known?.key !== key) {
      const previous = await findRun()
      if (typeof previous === 'string') return { type: previous }
      const displays = await fetchDisplaysOfRun(
        baseUrl,
        filter,
        previous.id,
        controller,
      )
      known = { key, value: { previous, displays } }
    }
    const { previous, displays } = known.value
    const t0 = new Date(previous.time0)
    const { sameName, others } = getSeriesOfRun(
      displays,
      display,
      item,
      previous.id,
    )
    const request = (await findRequest(sameName)) ?? (await findRequest(others))
    return request
      ? { type: 'found', t0, taskRunId: previous.id, request }
      : { type: 'notInRun', t0 }
  }

  return {
    find,
    /** So that switching on again looks for a newer run */
    forget: () => (known = undefined),
  }
}
