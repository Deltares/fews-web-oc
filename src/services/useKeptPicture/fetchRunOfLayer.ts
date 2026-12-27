import {
  DocumentFormat,
  PiWebserviceProvider,
} from '@deltares/fews-pi-requests'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { convertFewsPiTaskRunToTaskRun, type TaskRun } from '@/lib/taskruns'

/**
 * The current run that a layer of a node is of. Undefined when FEWS has none,
 * as for imported data, or when it can be of more than one.
 */
export async function fetchRunOfLayer(
  baseUrl: string,
  nodeId: string,
  layerName: string,
): Promise<TaskRun | undefined> {
  const provider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })
  const { taskRuns } = await provider.getTaskRuns({
    topologyNodeId: nodeId,
    onlyCurrent: true,
    documentFormat: DocumentFormat.PI_JSON,
  })
  const runs = (taskRuns ?? []).filter(
    ({ current, topologyAssociations }) =>
      current && topologyAssociations?.layerIds?.includes(layerName),
  )
  return runs.length === 1 ? convertFewsPiTaskRunToTaskRun(runs[0]) : undefined
}
