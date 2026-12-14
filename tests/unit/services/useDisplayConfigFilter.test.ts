import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useDisplayConfigFilter } from '@/services/useDisplayConfig'

vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => async (request: Request) => request,
}))
vi.mock('@/lib/requests/transformRequest.js', () => ({
  createTransformRequestFn: () => async (request: Request) => request,
}))

const baseUrl = 'http://fews/FewsWebServices'

function stubFetch() {
  const fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify({ results: [] }), {
        headers: { 'Content-Type': 'application/json' },
      }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function requestedUrls(fetchMock: ReturnType<typeof stubFetch>): URL[] {
  return fetchMock.mock.calls.map(([input]) => {
    const request = input as RequestInfo | URL
    return new URL(
      request instanceof Request ? request.url : request.toString(),
    )
  })
}

async function flush() {
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
    await nextTick()
  }
}

describe('useDisplayConfigFilter', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('requests the actions of locations without a filter', async () => {
    setActivePinia(createPinia())
    const fetchMock = stubFetch()

    useDisplayConfigFilter(baseUrl, {
      locationIds: 'PV24',
      filterId: undefined,
      useDisplayUnits: true,
    })
    await flush()

    const [url] = requestedUrls(fetchMock)
    expect(url.pathname).toMatch(/\/filters\/actions$/)
    expect(url.searchParams.get('locationIds')).toBe('PV24')
    expect(url.searchParams.has('filterId')).toBe(false)
  })

  it('requests nothing for an empty filter', async () => {
    setActivePinia(createPinia())
    const fetchMock = stubFetch()

    useDisplayConfigFilter(baseUrl, {})
    await flush()

    expect(fetchMock).not.toHaveBeenCalled()
  })
})
