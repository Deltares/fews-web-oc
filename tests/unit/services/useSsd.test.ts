import { effectScope, nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vite-plus/test'
import { useSsdCapabilities } from '@/services/useSsd'

const period = vi.hoisted(() => ({ value: '', fails: false, waits: false }))

vi.mock('@deltares/fews-ssd-requests', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@deltares/fews-ssd-requests')>()),
  SsdWebserviceProvider: class {
    async getCapabilities() {
      if (period.waits) await new Promise(() => {})
      if (period.fails) throw new Error('Made-up failure')
      const panel = { name: 'panel', dimension: { period: period.value } }
      const other = { name: 'without dates' }
      return { displayGroups: [{ displayPanels: [panel, other] }] }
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

  it('are not those of the panel before it', async () => {
    period.value = `${first}/${second}/PT1H`
    const scope = effectScope()
    const panelId = ref('panel')
    const { dates } = scope.run(() =>
      useSsdCapabilities('https://example.test/', panelId),
    )!
    await vi.waitFor(() => expect(dates.value).toHaveLength(2))
    panelId.value = 'without dates'
    await nextTick()
    expect(dates.value).toEqual([])
    scope.stop()
  })
})

describe('the list of SSDs', () => {
  it('has failed when there is no answer in a minute', async () => {
    vi.useFakeTimers()
    period.waits = true
    const scope = effectScope()
    const { error, isLoading } = scope.run(() =>
      useSsdCapabilities('https://example.test/', 'panel'),
    )!
    await vi.advanceTimersByTimeAsync(59_000)
    expect(error.value).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1000)
    expect(error.value).toBeDefined()
    expect(isLoading.value).toBe(false)
    period.waits = false
    scope.stop()
    vi.useRealTimers()
  })

  it('has no error any more when a next try succeeds', async () => {
    period.fails = true
    const scope = effectScope()
    const { error, reload } = scope.run(() =>
      useSsdCapabilities('https://example.test/', 'panel'),
    )!
    await vi.waitFor(() => expect(error.value).toBeDefined())
    period.fails = false
    await reload()
    expect(error.value).toBeUndefined()
    scope.stop()
  })
})
