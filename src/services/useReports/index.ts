import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { PiWebserviceProvider, type Report } from '@deltares/fews-pi-requests'
import type { MaybeRefOrGetter, Ref, ShallowRef } from 'vue'
import { ref, shallowRef, toValue, watch } from 'vue'

export interface UseReportsReturn {
  /** Undefined while loading and after a failure */
  reports: ShallowRef<Report[] | undefined>
  error: Ref<boolean>
  reload: () => Promise<void>
}

/** `moduleInstanceIds` is undefined as long as they are not known yet */
export function useReports(
  baseUrl: string,
  moduleInstanceIds: MaybeRefOrGetter<string[] | undefined>,
): UseReportsReturn {
  const reports = shallowRef<Report[]>()
  const error = ref(false)
  let latestRequestId = 0

  async function reload() {
    const requestId = ++latestRequestId
    const ids = toValue(moduleInstanceIds)
    reports.value = undefined
    error.value = false
    if (!ids) return
    if (ids.length === 0) {
      reports.value = []
      return
    }

    try {
      const provider = new PiWebserviceProvider(baseUrl, {
        transformRequestFn: createTransformRequestFn(),
      })
      const response = await provider.getReports({ moduleInstanceIds: ids })
      if (requestId === latestRequestId) reports.value = response.reports ?? []
    } catch {
      if (requestId === latestRequestId) error.value = true
    }
  }

  watch(
    () => JSON.stringify(toValue(moduleInstanceIds)),
    () => void reload(),
    { immediate: true },
  )

  return { reports, error, reload }
}
