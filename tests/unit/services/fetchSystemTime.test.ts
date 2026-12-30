import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import {
  fetchFewsIsoTimestamp,
  SystemTimeError,
} from '@/services/system-time/fetch'

const headers = vi.hoisted(() => ({
  get: (request: Request) => Promise.resolve(request),
}))
vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn:
    ({ controller }: { controller: AbortController }) =>
    async (request: Request) =>
      new Request(await headers.get(request), { signal: controller.signal }),
}))
vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://example.com/fews' },
}))

const fetchMock = vi.fn<(request: Request) => Promise<Response>>()

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', fetchMock)
  headers.get = (request) => Promise.resolve(request)
  fetchMock.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const failure = () =>
  fetchFewsIsoTimestamp().then(
    () => 'time',
    (error: SystemTimeError) => error.failure,
  )

test('tells a request without an answer from one with an error', async () => {
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
  expect(await failure()).toBe('failed')

  fetchMock.mockResolvedValue(new Response('', { status: 503 }))
  expect(await failure()).toBe('answered')

  fetchMock.mockResolvedValue(new Response('<html>Sign in</html>'))
  expect(await failure()).toBe('answered')

  fetchMock.mockResolvedValue(new Response('2026-10-29T12:00:00Z'))
  expect(await failure()).toBe('time')
})

test('gives up after 60 s without an answer', async () => {
  fetchMock.mockReturnValue(new Promise(() => {}))
  const result = failure()

  await vi.advanceTimersByTimeAsync(60_000)

  expect(await result).toBe('timedOut')
  expect(fetchMock.mock.calls[0][0].signal.aborted).toBe(true)
})

test('takes an answer after 40 s', async () => {
  fetchMock.mockImplementation(
    () =>
      new Promise((resolve) =>
        setTimeout(() => resolve(new Response('2026-10-29T12:00:00Z')), 40_000),
      ),
  )
  const result = failure()

  await vi.advanceTimersByTimeAsync(40_000)

  expect(await result).toBe('time')
})

test('knows when the request never left', async () => {
  headers.get = () => new Promise(() => {})
  const result = failure()

  await vi.advanceTimersByTimeAsync(60_000)

  expect(await result).toBe('unsent')
  expect(fetchMock).not.toHaveBeenCalled()
})

test('can take a redirect as the answer', async () => {
  fetchMock.mockImplementation(async () => new Response('2026-10-29T12:00:00Z'))

  await fetchFewsIsoTimestamp()
  await fetchFewsIsoTimestamp({ keepRedirect: true })

  expect(fetchMock.mock.calls.map(([request]) => request.redirect)).toEqual([
    'follow',
    'manual',
  ])
})
