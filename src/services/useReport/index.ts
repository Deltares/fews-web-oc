import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  PiWebserviceProvider,
  type ReportFilter,
  type ReportItem,
} from '@deltares/fews-pi-requests'
import {
  type MaybeRefOrGetter,
  type Ref,
  ref,
  shallowRef,
  toValue,
  watch,
} from 'vue'

export type ReportKey = Pick<
  ReportItem,
  'moduleInstanceId' | 'taskRunId' | 'reportId'
>

export interface UseReportReturn {
  reportHtml: Ref<string>
  isLoading: Ref<boolean>
  error: Ref<boolean>
  reload: () => Promise<void>
}

export function useReport(
  baseUrl: string,
  report: MaybeRefOrGetter<ReportKey | undefined>,
): UseReportReturn {
  const reportHtml = shallowRef('')
  const isLoading = ref(false)
  const error = ref(false)
  let latestRequestId = 0

  async function reload() {
    const requestId = ++latestRequestId
    const key = toValue(report)
    reportHtml.value = ''
    error.value = false
    isLoading.value = key !== undefined
    if (!key) return

    try {
      const response = await createProvider(baseUrl).getReport({
        moduleInstanceId: key.moduleInstanceId,
        taskRunId: key.taskRunId,
        reportId: key.reportId,
      })
      if (requestId === latestRequestId) reportHtml.value = response
    } catch {
      if (requestId === latestRequestId) error.value = true
    } finally {
      if (requestId === latestRequestId) isLoading.value = false
    }
  }

  watch(
    () => {
      const key = toValue(report)
      return JSON.stringify([
        key?.moduleInstanceId,
        key?.taskRunId,
        key?.reportId,
      ])
    },
    () => void reload(),
    { immediate: true },
  )

  return { reportHtml, isLoading, error, reload }
}

function createProvider(baseUrl: string) {
  return new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })
}

export function getReportUrl(baseUrl: string, filter: ReportFilter) {
  return createProvider(baseUrl).reportUrl(filter)
}
