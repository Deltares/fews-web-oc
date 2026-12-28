import { effectScope } from 'vue'
import { expect, it, vi } from 'vite-plus/test'
import { useFilterLocations } from '@/services/useFilterLocations'

vi.mock('@/lib/topology/locations', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetchLocationsPerFilter: async () =>
    [['a'], undefined, ['a', 'b']].map((ids) =>
      ids?.map((locationId) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [5, 52] },
        properties: { locationId },
      })),
    ),
}))

it('knows the filter of a location, also after a filter that failed', async () => {
  const scope = effectScope()
  const { getFilterId, isReady } = scope.run(() =>
    useFilterLocations('', ['first', 'failed', 'last']),
  )!
  expect(getFilterId('a')).toBeUndefined()
  await vi.waitFor(() => expect(isReady.value).toBe(true))
  expect(getFilterId('a')).toBe('first')
  expect(getFilterId('b')).toBe('last')
  expect(getFilterId('other')).toBeUndefined()
  scope.stop()
})
