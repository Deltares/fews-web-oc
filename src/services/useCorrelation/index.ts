import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  PiWebserviceProvider,
  type CorrelationFilter,
  type CorrelationResponse,
} from '@deltares/fews-pi-requests'
import type { MaybeRefOrGetter } from 'vue'
import { ref, shallowRef, toValue, watchEffect } from 'vue'
import { configManager } from '@/services/application-config'

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const provider = new PiWebserviceProvider(baseUrl, {
  transformRequestFn: createTransformRequestFn(),
})

export function useCorrelation(
  filter: MaybeRefOrGetter<CorrelationFilter | undefined>,
) {
  const correlation = shallowRef<CorrelationResponse>()
  const isLoading = ref(false)
  const error = shallowRef<string>()

  // A slower earlier request must not replace the result of a later one
  let latestRequest = 0

  async function loadCorrelation() {
    const request = ++latestRequest
    const _filter = toValue(filter)
    if (_filter === undefined) {
      correlation.value = undefined
      isLoading.value = false
      return
    }

    isLoading.value = true
    error.value = undefined
    try {
      const response = await provider.getCorrelation(_filter)
      if (request !== latestRequest) return
      correlation.value = response
    } catch {
      if (request !== latestRequest) return
      error.value = 'Error loading correlation'
      correlation.value = undefined
    }
    isLoading.value = false
  }

  watchEffect(loadCorrelation)

  return {
    correlation,
    isLoading,
    error,
    reload: loadCorrelation,
  }
}
