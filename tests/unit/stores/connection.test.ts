// @vitest-environment jsdom
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import { nextTick, shallowRef } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { noteFewsRequest } from '@/lib/requests/fewsRequests'
import { configManager } from '@/services/application-config'
import { SystemTimeError } from '@/services/system-time/fetch'
import { useSystemTimeStore } from '@/stores/systemTime'

type Answer = 'time' | SystemTimeError['failure'] | 'hangs'

let answer: Answer = 'time'
/** How a check that does not follow redirects is answered, when not as `answer` */
let retryAnswer: Answer | undefined
/** Gives what is asked and hangs its answer */
let answers: (() => void)[] = []
const asked = vi.fn()

vi.mock('@/services/system-time', () => ({
  systemTimeAuthority: {
    syncFromBackend: async (options?: { keepRedirect?: boolean }) => {
      asked(options)
      const given = (options?.keepRedirect && retryAnswer) || answer
      if (given === 'hangs') {
        await new Promise<void>((resolve) => answers.push(resolve))
      } else if (given !== 'time') {
        throw new SystemTimeError('failed', given as 'failed')
      }
      return { systemTime: new Date(), fetchedAtClientMs: Date.now() }
    },
    now: () => new Date(),
    fromClientTime: (time: number) => new Date(time),
    hasAnchor: () => true,
  },
}))

/** The requests of the composables that are in flight */
const shared = shallowRef<{ startedAt: number }[]>([])
vi.mock('@deltares/fews-web-oc-composables', () => ({
  useSharedRequestRegistrations: () => shared,
}))

const fews = 'http://localhost:3000/fews'
/** What a retry asks: less time than a request in turn */
const retry = { keepRedirect: true, limitMs: 30_000 }
/** An answer of another origin without Timing-Allow-Origin */
const noSizes = { transferSize: 0, encodedBodySize: 0 }
let observers: PerformanceObserverCallback[] = []

class FakeObserver {
  constructor(private callback: PerformanceObserverCallback) {}
  observe() {
    observers.push(this.callback)
  }
  disconnect() {
    observers = observers.filter((callback) => callback !== this.callback)
  }
}

/** The browser lists a request that ended, as it does for a successful one */
function ended(url: string, entry: object = {}) {
  const entries = [
    {
      name: url,
      responseStatus: 200,
      transferSize: 300,
      encodedBodySize: 5,
      ...entry,
    },
  ]
  for (const callback of observers) {
    callback(
      { getEntries: () => entries } as unknown as PerformanceObserverEntryList,
      {} as PerformanceObserver,
    )
  }
}

let pinia: Pinia
const start = new Date('2026-10-29T23:10:00Z')

async function advance(ms: number) {
  await vi.advanceTimersByTimeAsync(ms)
  await nextTick()
}

async function connectedStore() {
  const store = useSystemTimeStore()
  await advance(0)
  return store
}

/** Lets the page see that it is hidden or shown again */
function setVisibility(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}

/** How often FEWS was asked within each of these steps */
async function askedWithin(...steps: number[]) {
  const counts: number[] = []
  for (const step of steps) {
    asked.mockClear()
    await advance(step - 1)
    expect(asked).not.toHaveBeenCalled()
    await advance(1)
    counts.push(asked.mock.calls.length)
  }
  return counts
}

describe('no connection with FEWS', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: start })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    // Halfway: waits are as long as their step
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((values) => {
      ;(values as Uint32Array)[0] = 2 ** 31
      return values
    })
    vi.stubGlobal('PerformanceObserver', FakeObserver)
    configManager.update({ VITE_FEWS_WEBSERVICES_URL: fews })
    answer = 'time'
    retryAnswer = undefined
    shared.value = []
    observers = []
    answers = []
    asked.mockClear()
    pinia = createPinia()
    setActivePinia(pinia)
  })

  afterEach(() => {
    useSystemTimeStore().$dispose()
    disposePinia(pinia)
    // What still waits from this test is too old for the next
    vi.advanceTimersByTime(10 * 60_000)
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('follows one request without an answer with another one', async () => {
    const store = await connectedStore()
    answer = 'failed'

    await advance(60_000)
    expect(store.noConnectionSince).toBeUndefined()
    expect(asked).toHaveBeenCalledTimes(2)

    await advance(4_999)
    expect(asked).toHaveBeenCalledTimes(2)
    await advance(1)
    expect(asked).toHaveBeenLastCalledWith(retry)
    // The time of the last answer, not of the failure
    expect(store.noConnectionSince).toEqual(start)
  })

  it('says nothing about one request without an answer', async () => {
    const store = await connectedStore()
    answer = 'failed'
    await advance(60_000)
    answer = 'time'

    await advance(5_000)

    expect(store.noConnectionSince).toBeUndefined()
    await advance(20_000)
    expect(asked).toHaveBeenCalledTimes(3)
  })

  it('lets only a check that follows no redirect lose the connection', async () => {
    const store = await connectedStore()
    // An expired login: the sign-in page is elsewhere, which fails as a lost
    // network does, unless the redirect to it is taken as the answer
    answer = 'failed'
    retryAnswer = 'answered'
    await advance(57_000)
    setVisibility('visible')
    await advance(3_000)
    window.dispatchEvent(new Event('online'))
    await advance(0)
    expect(store.noConnectionSince).toBeUndefined()

    await advance(300_000)
    expect(store.noConnectionSince).toBeUndefined()
  })

  it('asks again after ever longer waits', async () => {
    const store = await connectedStore()
    answer = 'failed'
    window.dispatchEvent(new Event('offline'))
    await advance(0)

    expect(await askedWithin(5_000, 10_000, 20_000)).toEqual([1, 1, 1])
    // The turn of the minute comes before the next
    await advance(25_000)
    asked.mockClear()
    await advance(4_999)
    expect(asked).not.toHaveBeenCalled()
    await advance(1)
    expect(asked).toHaveBeenCalledWith(retry)
    expect(store.noConnectionSince).toEqual(start)
  })

  it('takes an answer with an error as a connection', async () => {
    const store = await connectedStore()
    answer = 'answered'
    await advance(180_000)

    expect(store.noConnectionSince).toBeUndefined()
    expect(asked).toHaveBeenCalledTimes(4)

    answer = 'failed'
    await advance(65_000)
    expect(store.noConnectionSince).toBeDefined()
    answer = 'answered'
    await advance(10_000)
    expect(store.noConnectionSince).toBeUndefined()
  })

  it('takes nothing from a request that was never sent', async () => {
    const store = await connectedStore()
    answer = 'unsent'
    await advance(180_000)
    expect(store.noConnectionSince).toBeUndefined()

    answer = 'failed'
    await advance(65_000)
    answer = 'unsent'
    await advance(10_000)
    expect(store.noConnectionSince).toBeDefined()
    // And goes on asking
    answer = 'time'
    await advance(20_000)
    expect(store.noConnectionSince).toBeUndefined()
  })

  it('has no mark while FEWS answers other requests', async () => {
    const store = await connectedStore()
    // The request for the time is slow, or broken
    answer = 'timedOut'

    for (let i = 0; i < 40; i++) {
      await advance(4_000)
      ended(`${fews}/rest/fewspiservice/v1/locations?i=${i}`)
      expect(store.noConnectionSince).toBeUndefined()
    }
  })

  it.each([
    ['an error status', { responseStatus: 503 }],
    ['an answer that WebKit lists', { responseStatus: undefined }],
  ])('takes %s to another request as contact', async (_, entry) => {
    const store = await connectedStore()
    answer = 'failed'
    await advance(70_000)
    expect(store.noConnectionSince).toEqual(start)

    ended(`${fews}/wms?request=GetMap`, entry)

    expect(store.noConnectionSince).toBeUndefined()
  })

  it.each([
    ['a failed request', `${fews}/wms`, { responseStatus: 0 }],
    ['an answer from the cache', `${fews}/wms`, { deliveryType: 'cache' }],
    ['one that cost no transfer', `${fews}/wms`, { transferSize: 0 }],
    ['a tile of another server', 'https://tiles.example.com/1.png', {}],
    ['the request for the time itself', `${fews}/rest/v1/systemtime`, {}],
  ])('takes no contact from %s', async (_, url, entry) => {
    const store = await connectedStore()
    answer = 'failed'
    await advance(70_000)

    ended(url, entry)

    expect(store.noConnectionSince).toEqual(start)
  })

  it('takes an answer without sizes as contact before the mark', async () => {
    const store = await connectedStore()
    answer = 'timedOut'
    for (let i = 0; i < 40; i++) {
      await advance(4_000)
      ended(`${fews}/wms?i=${i}`, noSizes)
      expect(store.noConnectionSince).toBeUndefined()
    }
  })

  it('only asks for the time after an unclear answer, with the mark', async () => {
    const store = await connectedStore()
    answer = 'failed'
    await advance(72_000)
    asked.mockClear()

    // It may be the cache of the browser
    ended(`${fews}/wms`, noSizes)
    await advance(0)
    expect(asked).toHaveBeenCalledTimes(1)
    expect(store.noConnectionSince).toEqual(start)

    // Not for each of them
    ended(`${fews}/wms`, noSizes)
    expect(asked).toHaveBeenCalledTimes(1)

    answer = 'time'
    await advance(5_000)
    ended(`${fews}/wms`, noSizes)
    await advance(0)
    expect(store.noConnectionSince).toBeUndefined()
  })

  it('gives a retry more time when FEWS is slow to answer', async () => {
    const store = await connectedStore()
    await advance(65_000)
    answer = 'hangs'
    // An answer that takes 40 s
    void store.checkConnection()
    await advance(40_000)
    answer = 'time'
    for (const resolve of answers.splice(0)) resolve()
    await advance(0)
    answer = 'failed'
    window.dispatchEvent(new Event('offline'))
    await advance(0)
    asked.mockClear()

    await advance(5_000)

    expect(asked).toHaveBeenCalledWith({
      keepRedirect: true,
      limitMs: 60_000,
    })
  })

  it('says since the last contact, and asks the time when it is back', async () => {
    const store = await connectedStore()
    await advance(30_000)
    ended(`${fews}/wms`)
    answer = 'failed'
    await advance(40_000)
    expect(store.noConnectionSince).toEqual(new Date(start.getTime() + 30_000))
    const failed = store.lastSyncAttemptAt

    answer = 'time'
    asked.mockClear()
    ended(`${fews}/wms`)
    await advance(0)
    expect(asked).toHaveBeenCalledTimes(1)
    expect(store.syncError).toBeUndefined()
    await advance(1_500)
    expect(store.lastSyncAttemptAt).not.toEqual(failed)
  })

  describe('with the time given up by the app itself', () => {
    const map = `${fews}/wms?request=GetMap`

    it('is lost after a retry when nothing else waits', async () => {
      const store = await connectedStore()
      answer = 'timedOut'
      await advance(60_000)
      expect(store.noConnectionSince).toBeUndefined()

      await advance(5_000)

      expect(store.noConnectionSince).toEqual(start)
    })

    it('is not lost while an earlier request still waits', async () => {
      const store = await connectedStore()
      await advance(50_000)
      // It may be what holds up the request for the time
      noteFewsRequest(map)
      answer = 'timedOut'

      await advance(100_000)
      expect(store.noConnectionSince).toBeUndefined()

      // It fails too: the next retry tells
      ended(map, { responseStatus: 0 })
      await advance(36_000)
      expect(store.noConnectionSince).toBeDefined()
    })

    it('waits for a few requests for 2 minutes at most', async () => {
      const store = await connectedStore()
      shared.value = [{ startedAt: Date.now() }]
      answer = 'timedOut'

      await advance(115_000)
      expect(store.noConnectionSince).toBeUndefined()
      await advance(30_000)
      expect(store.noConnectionSince).toBeDefined()
    })

    it('waits for longer when they fill the connections', async () => {
      const store = await connectedStore()
      shared.value = [{ startedAt: Date.now() }]
      for (let i = 0; i < 5; i++) noteFewsRequest(`${map}&i=${i}`)
      answer = 'timedOut'

      await advance(295_000)
      expect(store.noConnectionSince).toBeUndefined()
      await advance(60_000)
      expect(store.noConnectionSince).toBeDefined()
    })

    it('does not wait for a request that was sent later', async () => {
      const store = await connectedStore()
      answer = 'timedOut'
      await advance(61_000)
      noteFewsRequest(map)

      await advance(4_000)

      expect(store.noConnectionSince).toBeDefined()
    })

    it('is lost when a request for the time failed, whatever waits', async () => {
      const store = await connectedStore()
      noteFewsRequest(map)
      await advance(10)
      answer = 'timedOut'
      retryAnswer = 'failed'

      await advance(65_000)

      expect(store.noConnectionSince).toBeDefined()
    })
  })

  it('leaves it to the start when FEWS never answered', async () => {
    answer = 'failed'
    const store = await connectedStore()

    await advance(300_000)
    window.dispatchEvent(new Event('offline'))
    await advance(10_000)

    expect(store.noConnectionSince).toBeUndefined()
    expect(store.syncError).toBeDefined()
  })

  it('leaves the views as they are until FEWS answers', async () => {
    const store = await connectedStore()
    answer = 'failed'
    await advance(60_000)
    const failed = store.lastSyncAttemptAt

    await advance(20_000)
    expect(store.noConnectionSince).toBeDefined()
    expect(store.lastSyncAttemptAt).toEqual(failed)

    answer = 'time'
    await advance(20_000)
    expect(store.noConnectionSince).toBeUndefined()
    expect(store.syncError).toBeUndefined()
    expect(store.lastSyncAttemptAt).not.toEqual(failed)
  })

  it('lets the views follow a little later after a lost connection', async () => {
    const store = await connectedStore()
    answer = 'failed'
    await advance(70_000)
    const failed = store.lastSyncAttemptAt
    answer = 'time'

    await store.checkConnection()
    expect(store.noConnectionSince).toBeUndefined()
    await advance(1_499)
    expect(store.lastSyncAttemptAt).toEqual(failed)
    await advance(1)
    expect(store.lastSyncAttemptAt).not.toEqual(failed)
  })

  it('asks at once when the browser says the network is gone or back', async () => {
    const store = await connectedStore()
    answer = 'failed'

    window.dispatchEvent(new Event('offline'))
    await advance(0)
    expect(asked).toHaveBeenCalledTimes(2)
    await advance(5_000)
    expect(store.noConnectionSince).toEqual(start)

    answer = 'time'
    window.dispatchEvent(new Event('online'))
    await advance(0)
    expect(store.noConnectionSince).toBeUndefined()
  })

  it('asks when the page is shown again', async () => {
    const store = await connectedStore()
    await advance(20_000)
    answer = 'failed'

    setVisibility('hidden')
    expect(asked).toHaveBeenCalledTimes(1)
    setVisibility('visible')
    await advance(0)
    expect(asked).toHaveBeenCalledTimes(2)
    expect(asked).toHaveBeenLastCalledWith({})

    // Not again for a short look elsewhere
    setVisibility('visible')
    expect(asked).toHaveBeenCalledTimes(2)
    await advance(5_000)
    expect(store.noConnectionSince).toBeDefined()
  })

  it('does not have the views ask again for each short look elsewhere', async () => {
    const store = await connectedStore()
    const first = store.lastSyncAttemptAt
    await advance(20_000)

    setVisibility('visible')
    await advance(0)

    expect(asked).toHaveBeenCalledTimes(2)
    expect(store.lastSyncedAt).toEqual(new Date())
    expect(store.lastSyncAttemptAt).toEqual(first)
  })

  it('can be asked to try again', async () => {
    const store = await connectedStore()
    answer = 'failed'
    await advance(65_000)

    answer = 'time'
    await store.checkConnection()

    expect(store.noConnectionSince).toBeUndefined()
  })
})
