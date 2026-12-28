import { effectScope, nextTick, ref } from 'vue'
import { expect, test, vi } from 'vite-plus/test'
import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import type { CorrelationFilter } from '@deltares/fews-pi-requests'
import { useCorrelation } from '@/services/useCorrelation'

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://example.test/fewswebservices' },
}))

test('a late error of an earlier request does not replace the result', async () => {
  const requests: PromiseWithResolvers<never>[] = []
  vi.spyOn(PiWebserviceProvider.prototype, 'getCorrelation').mockImplementation(
    () => {
      const request = Promise.withResolvers<never>()
      requests.push(request)
      return request.promise
    },
  )
  const scope = effectScope()
  const filter = ref({} as CorrelationFilter)
  const { correlation, error, isLoading, reload } = scope.run(() =>
    useCorrelation(filter),
  )!

  void reload()
  await nextTick()
  requests[1].resolve({ values: [] } as never)
  await vi.waitFor(() => expect(isLoading.value).toBe(false))
  requests[0].reject(new Error('late'))
  await requests[0].promise.catch(() => {})
  await nextTick()

  expect(error.value).toBeUndefined()
  expect(correlation.value).toBeDefined()
  scope.stop()
  vi.restoreAllMocks()
})
