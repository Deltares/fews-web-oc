import { PiArchiveWebserviceProvider } from '@deltares/fews-pi-requests'
import { afterEach, expect, test, vi } from 'vite-plus/test'
import { effectScope } from 'vue'
import { systemTimeAuthority } from '@/services/system-time'
import { useProducts } from '@/services/useProducts'

afterEach(() => vi.restoreAllMocks())

test('only the last request for products sets the error', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  systemTimeAuthority.setFallbackRunningNow(new Date('2026-02-05T09:00:00Z'))
  const requests: PromiseWithResolvers<never>[] = []
  vi.spyOn(
    PiArchiveWebserviceProvider.prototype,
    'getProductsMetaData',
  ).mockImplementation(() => {
    requests.push(Promise.withResolvers())
    return requests.at(-1)!.promise
  })
  const period = { start: { days: -1 }, end: { days: 0 } }
  const scope = effectScope()
  const { error, isLoading, refresh } = scope.run(() =>
    useProducts('https://example.test', period, [{ id: 'product' }] as never),
  )!
  // A request that the next one overtakes
  const first = refresh()
  const second = refresh()
  requests.at(-2)!.reject(new Error('offline'))
  await expect(first).rejects.toThrow()
  expect(error.value).toBeNull()
  expect(isLoading.value).toBe(true)

  requests.at(-1)!.reject(new Error('offline'))
  await expect(second).rejects.toThrow()
  expect(error.value).not.toBeNull()
  expect(isLoading.value).toBe(false)

  // A new request starts without the old error
  void refresh()
  expect(error.value).toBeNull()
  scope.stop()
})
