import { effectScope, nextTick } from 'vue'
import { describe, expect, it, vi } from 'vite-plus/test'
import { useSsdCapabilities } from '@/services/useSsd'

const period = vi.hoisted(() => ({ value: '' }))

vi.mock('@deltares/fews-ssd-requests', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@deltares/fews-ssd-requests')>()),
  SsdWebserviceProvider: class {
    async getCapabilities() {
      const panel = { name: 'panel', dimension: { period: period.value } }
      return { displayGroups: [{ displayPanels: [panel] }] }
    }
  },
}))
vi.mock('@/services/useRefreshCoordinator', () => ({
  useRefreshCoordinator: (refresh: () => Promise<void>) => void refresh(),
}))

async function datesOf(value: string) {
  period.value = value
  const scope = effectScope()
  const { dates } = scope.run(() =>
    useSsdCapabilities('https://example.test/', 'panel'),
  )!
  await vi.waitFor(() => expect(dates.value.length).toBeGreaterThan(0))
  await nextTick()
  const result = dates.value.map((date) => date.toISOString())
  scope.stop()
  return result
}

describe('the dates of an SSD', () => {
  const first = '2026-12-27T00:00:00.000Z'
  const second = '2026-12-27T01:00:00.000Z'

  it('ascend, also for a period that ends before it starts', async () => {
    expect(await datesOf(`${second}/${first}/PT1H`)).toEqual([first, second])
    expect(await datesOf(`${first}/${second}/PT1H`)).toEqual([first, second])
  })
})
