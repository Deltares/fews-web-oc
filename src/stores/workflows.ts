import { i18n } from '@/plugins/i18n'
import {
  PiWebserviceProvider,
  ProcessDataFilter,
  RunTaskFilter,
} from '@deltares/fews-pi-requests'
import { defineStore } from 'pinia'

import { downloadFileWithXhr } from '@/lib/download'
import {
  createTransformRequestFn,
  getRequestHeaders,
} from '@/lib/requests/transformRequest'
import { configManager } from '@/services/application-config'
import type { BoundingBox } from '@/services/useBoundingBox'
import type { LngLat } from 'maplibre-gl'
import { toISOString } from '@/lib/date'

interface WorkflowsState {
  startTime: string | null
  endTime: string | null
  boundingBox: BoundingBox | null
  isDrawingBoundingBox: boolean
  coordinate: LngLat | null
  isSelectingCoordinate: boolean
}

export enum WorkflowType {
  RunTask = 'RunTask',
  ProcessData = 'ProcessData',
}

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const webServiceProvider = new PiWebserviceProvider(baseUrl, {
  transformRequestFn: createTransformRequestFn(),
})

type OmitForWorkflow<T> = Omit<T, 'startTime' | 'endTime'>
export type PartialProcessDataFilter = OmitForWorkflow<ProcessDataFilter>

export interface StartWorkflowOptions {
  body?: string
  fileName?: string
  /** Of a download; by default the period that is chosen now */
  period?: Pick<WorkflowsState, 'startTime' | 'endTime'>
}

function isPartialProcessDataFilter(
  config: RunTaskFilter | PartialProcessDataFilter,
): config is PartialProcessDataFilter {
  return (config as PartialProcessDataFilter).xCellSize !== undefined
}

export const useWorkflowsStore = defineStore('workflows', {
  state: (): WorkflowsState => ({
    startTime: null,
    endTime: null,
    boundingBox: null,
    isDrawingBoundingBox: false,
    isSelectingCoordinate: false,
    coordinate: null,
  }),

  actions: {
    async startWorkflow(
      type: WorkflowType,
      filter: RunTaskFilter | PartialProcessDataFilter,
      options?: StartWorkflowOptions,
    ) {
      if (
        type === WorkflowType.ProcessData &&
        isPartialProcessDataFilter(filter)
      ) {
        const { startTime, endTime } = options?.period ?? this
        if (startTime === null || endTime === null) {
          throw new Error(i18n.global.t('whatIfForm.noPeriod'))
        }
        const completeFilter: ProcessDataFilter = {
          ...filter,
          startTime,
          endTime,
        }
        const url = webServiceProvider.processDataUrl(completeFilter)
        const now = toISOString(new Date())
          .replaceAll('-', '')
          .replaceAll(':', '')
        const fileName = `${now}${options?.fileName ?? '_DATA'}`
        const headers = await getRequestHeaders()

        await downloadFileWithXhr(url.toString(), fileName, headers)
      } else if (type === WorkflowType.RunTask) {
        return await webServiceProvider.postRunTask(
          filter as RunTaskFilter,
          options?.body ?? '',
        )
      }
    },
  },
})
