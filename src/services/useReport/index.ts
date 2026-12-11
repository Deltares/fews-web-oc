import {
  createTransformRequestFn,
  getRequestHeaders,
} from '@/lib/requests/transformRequest'
import { PiWebserviceProvider, ReportFilter } from '@deltares/fews-pi-requests'
import { MaybeRefOrGetter, ref, shallowRef, toValue, watchEffect } from 'vue'

export function useReport(
  baseUrl: string,
  moduleInstanceId: MaybeRefOrGetter<string | undefined>,
  taskRunId: MaybeRefOrGetter<string | undefined>,
  reportId: MaybeRefOrGetter<number | undefined>,
) {
  const contentAsBlob = shallowRef<Blob>()
  const contentType = shallowRef<string>()
  const isReady = ref(false)
  const isLoading = ref(false)
  const error = shallowRef<string>()
  let requestId = 0

  async function loadReport() {
    const _requestId = ++requestId
    const _moduleInstanceId = toValue(moduleInstanceId)
    const _taskRunId = toValue(taskRunId)
    const _reportId = toValue(reportId)

    if (
      _moduleInstanceId === undefined ||
      _taskRunId === undefined ||
      _reportId === undefined
    ) {
      contentAsBlob.value = undefined
      contentType.value = undefined
      return
    }

    isLoading.value = true
    isReady.value = false
    error.value = undefined
    contentAsBlob.value = undefined
    contentType.value = undefined
    try {
      const url = getReportUrl(baseUrl, {
        moduleInstanceId: _moduleInstanceId,
        taskRunId: _taskRunId,
        reportId: _reportId,
      })
      const response = await fetch(url, { headers: await getRequestHeaders() })
      if (!response.ok) throw new Error(`Status ${response.status}`)
      const headerType = response.headers.get('Content-Type') ?? ''
      const buffer = await response.arrayBuffer()
      // Fall back to the PDF magic number when the content type is generic.
      const isPdf =
        /application\/pdf/i.test(headerType) ||
        new TextDecoder().decode(buffer.slice(0, 5)) === '%PDF-'
      if (_requestId !== requestId) return
      const type = isPdf ? 'application/pdf' : 'text/html'
      contentType.value = type
      contentAsBlob.value = new Blob([buffer], { type })
    } catch {
      if (_requestId !== requestId) return
      error.value = 'Error loading report'
      contentAsBlob.value = undefined
      contentType.value = undefined
    } finally {
      if (_requestId === requestId) {
        isLoading.value = false
        isReady.value = true
      }
    }
  }

  watchEffect(loadReport)

  return {
    contentAsBlob,
    contentType,
    isReady,
    isLoading,
    error,
  }
}

export function getReportUrl(baseUrl: string, filter: ReportFilter) {
  const provider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })
  return provider.reportUrl(filter)
}
