// @vitest-environment jsdom
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vite-plus/test'
import {
  PiWebserviceProvider,
  type LocationsTooltipFilter,
} from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { useLocationTooltip } from '@/services/useLocationTooltip'

const scopes: EffectScope[] = []

function runInScope<T>(fn: () => T): T {
  const scope = effectScope()
  scopes.push(scope)
  return scope.run(fn)!
}

async function flushPromises(): Promise<void> {
  await Promise.resolve()
  await nextTick()
  await Promise.resolve()
}

describe('useLocationTooltip', () => {
  let getLocationsTooltipSpy: MockInstance<
    PiWebserviceProvider['getLocationsTooltip']
  >

  beforeEach(() => {
    provideHostWebserviceContext({
      getBaseUrl: () => 'https://example.test/FewsWebServices',
      getAuthorizationHeaders: async () => new Headers(),
    })
    provideHostRefreshContext({
      systemTick: ref<Date | undefined>(undefined),
    })
    getLocationsTooltipSpy = vi.spyOn(
      PiWebserviceProvider.prototype,
      'getLocationsTooltip',
    )
  })

  afterEach(() => {
    scopes.splice(0).forEach((scope) => scope.stop())
    resetHostWebserviceContext()
    resetHostRefreshContext()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('returns an HTML tooltip string as-is', async () => {
    const html = '<div><strong>Station A</strong><p>Details</p></div>'
    getLocationsTooltipSpy.mockResolvedValueOnce(html)

    const result = runInScope(() =>
      useLocationTooltip({
        filter: { filterId: 'filter-1', locationId: 'loc-1' },
      }),
    )

    await flushPromises()

    expect(getLocationsTooltipSpy).toHaveBeenCalledTimes(1)
    expect(getLocationsTooltipSpy).toHaveBeenCalledWith({
      filterId: 'filter-1',
      locationId: 'loc-1',
    })
    expect(result.tooltip.value).toBe(html)
    expect(result.error.value).toBeNull()
    expect(result.loading.value).toBe(false)
    expect(result.hasLoaded.value).toBe(true)
    expect(result.isEmpty.value).toBe(false)
  })

  it('wraps a plain-text tooltip string in <pre> tags', async () => {
    getLocationsTooltipSpy.mockResolvedValueOnce('Station A\nLevel: 1.25 m')

    const result = runInScope(() =>
      useLocationTooltip({
        filter: { filterId: 'filter-1', locationId: 'loc-2' },
      }),
    )

    await flushPromises()

    expect(result.tooltip.value).toBe('<pre>Station A\nLevel: 1.25 m</pre>')
    expect(result.error.value).toBeNull()
    expect(result.hasLoaded.value).toBe(true)
  })

  it('does not request and yields null when filter is undefined', async () => {
    const result = runInScope(() =>
      useLocationTooltip({
        filter: () => undefined,
      }),
    )

    await flushPromises()

    expect(getLocationsTooltipSpy).not.toHaveBeenCalled()
    expect(result.tooltip.value).toBeNull()
    expect(result.hasLoaded.value).toBe(false)
    expect(result.isEmpty.value).toBe(false)
    expect(result.loading.value).toBe(false)
    expect(result.error.value).toBeNull()
  })

  it('yields null and isEmpty when response is whitespace-only', async () => {
    getLocationsTooltipSpy.mockResolvedValueOnce('   \n\t  ')

    const result = runInScope(() =>
      useLocationTooltip({
        filter: { filterId: 'filter-1', locationId: 'loc-empty' },
      }),
    )

    await flushPromises()

    expect(result.tooltip.value).toBeNull()
    expect(result.hasLoaded.value).toBe(true)
    expect(result.isEmpty.value).toBe(true)
    expect(result.error.value).toBeNull()
  })

  it('updates the formatted tooltip when the filter changes reactively', async () => {
    getLocationsTooltipSpy
      .mockResolvedValueOnce('Plain text tooltip')
      .mockResolvedValueOnce('<p>Updated HTML tooltip</p>')

    const filter = ref<LocationsTooltipFilter | undefined>({
      filterId: 'filter-1',
      locationId: 'loc-1',
    })

    const result = runInScope(() => useLocationTooltip({ filter }))

    await flushPromises()
    expect(result.tooltip.value).toBe('<pre>Plain text tooltip</pre>')

    filter.value = { filterId: 'filter-1', locationId: 'loc-2' }
    await flushPromises()
    expect(result.tooltip.value).toBe('<p>Updated HTML tooltip</p>')

    filter.value = undefined
    await flushPromises()
    expect(result.tooltip.value).toBeNull()
    expect(result.hasLoaded.value).toBe(false)
    expect(getLocationsTooltipSpy).toHaveBeenCalledTimes(2)
  })

  it('returns an empty tooltip instead of the previous one while loading another location', async () => {
    let rejectSecond!: (error: Error) => void
    getLocationsTooltipSpy
      .mockResolvedValueOnce('<p>Station A</p>')
      .mockReturnValueOnce(
        new Promise<string>((_resolve, reject) => {
          rejectSecond = reject
        }),
      )

    const filter = ref<LocationsTooltipFilter>({
      filterId: 'filter-1',
      locationId: 'loc-1',
    })
    const result = runInScope(() => useLocationTooltip({ filter }))

    // Nothing has been shown yet, so the first load yields null
    expect(result.tooltip.value).toBeNull()
    await flushPromises()
    expect(result.tooltip.value).toBe('<p>Station A</p>')

    filter.value = { filterId: 'filter-1', locationId: 'loc-2' }
    expect(result.tooltip.value).toBe('')

    await flushPromises()
    rejectSecond(new Error('Network failure'))
    await flushPromises()
    expect(result.tooltip.value).toBeNull()
    expect(result.error.value?.message).toBe('Network failure')
  })

  it.each([
    { status: 400, requests: 1 },
    { status: 503, requests: 2 },
  ])(
    'asks $requests time(s) for a location after answer $status',
    async ({ status, requests }) => {
      getLocationsTooltipSpy.mockRejectedValue(
        new Error('No tooltip', { cause: new Response('', { status }) }),
      )
      const location = { filterId: 'filter-1', locationId: `refused-${status}` }
      const filter = ref<LocationsTooltipFilter | undefined>(location)
      const result = runInScope(() => useLocationTooltip({ filter }))
      await flushPromises()
      expect(result.tooltip.value).toBeNull()

      filter.value = undefined
      await flushPromises()
      filter.value = { ...location }
      await flushPromises()
      expect(getLocationsTooltipSpy).toHaveBeenCalledTimes(requests)
      expect(result.tooltip.value).toBeNull()
    },
  )

  it('does not refetch on a system tick or after time passes', async () => {
    vi.useFakeTimers()
    const systemTick = ref<Date | undefined>(undefined)
    provideHostRefreshContext({ systemTick })
    getLocationsTooltipSpy.mockResolvedValue('<p>Station A</p>')

    const result = runInScope(() =>
      useLocationTooltip({
        filter: { filterId: 'filter-1', locationId: 'loc-1' },
      }),
    )
    await vi.advanceTimersByTimeAsync(0)
    expect(getLocationsTooltipSpy).toHaveBeenCalledTimes(1)

    systemTick.value = new Date('2026-01-01T00:01:00Z')
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000)

    expect(getLocationsTooltipSpy).toHaveBeenCalledTimes(1)
    expect(result.tooltip.value).toBe('<p>Station A</p>')
  })

  it('exposes request errors as Error | null and keeps tooltip null on initial failure', async () => {
    const requestError = new Error('Network failure')
    getLocationsTooltipSpy.mockRejectedValueOnce(requestError)

    const result = runInScope(() =>
      useLocationTooltip({
        filter: { filterId: 'filter-1', locationId: 'loc-error' },
        refresh: { immediate: false },
      }),
    )

    await expect(result.fetch()).rejects.toThrow('Network failure')

    expect(result.tooltip.value).toBeNull()
    expect(result.error.value).toBeInstanceOf(Error)
    expect(result.error.value?.message).toBe('Network failure')
    expect(result.loading.value).toBe(false)
  })
})
