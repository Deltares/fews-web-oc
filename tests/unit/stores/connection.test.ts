// @vitest-environment jsdom
import { createPinia, disposePinia, setActivePinia, type Pinia } from 'pinia'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { SystemTimeError } from '@/services/system-time/fetch'
import { useSystemTimeStore } from '@/stores/systemTime'

type Answer = 'time' | SystemTimeError['failure'] | 'hangs'

let answer: Answer = 'time'
/** What is asked and has no answer yet */
let pending: ((error: Error) => void)[] = []
const asked = vi.fn()

vi.mock('@/services/system-time', () => ({
  systemTimeAuthority: {
    syncFromBackend: async (options?: { keepRedirect: boolean }) => {
      asked(options)
      if (answer === 'hangs') {
        await new Promise((_, reject) => pending.push(reject))
      }
      if (answer !== 'time') {
        throw new SystemTimeError('failed', answer as 'unanswered')
      }
      return { systemTime: new Date(), fetchedAtClientMs: Date.now() }
    },
    now: () => new Date(),
    hasAnchor: () => true,
  },
}))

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

describe('no connection with FEWS', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: start })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    answer = 'time'
    pending = []
    asked.mockClear()
    pinia = createPinia()
    setActivePinia(pinia)
  })

  afterEach(() => {
    useSystemTimeStore().$dispose()
    disposePinia(pinia)
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('follows one request without an answer with another one', async () => {
    const store = await connectedStore()
    answer = 'unanswered'

    await advance(60_000)
    expect(store.noConnectionSince).toBeUndefined()
    expect(asked).toHaveBeenCalledTimes(2)

    await advance(4_999)
    expect(asked).toHaveBeenCalledTimes(2)
    await advance(1)
    expect(asked).toHaveBeenLastCalledWith({ keepRedirect: true })
    // The time of the last answer, not of the failure
    expect(store.noConnectionSince).toEqual(start)
  })

  it('says nothing about one request without an answer', async () => {
    const store = await connectedStore()
    answer = 'unanswered'
    await advance(60_000)
    answer = 'time'

    await advance(5_000)

    expect(store.noConnectionSince).toBeUndefined()
    await advance(20_000)
    expect(asked).toHaveBeenCalledTimes(3)
  })

  it('counts requests that were on their way together as one', async () => {
    const store = await connectedStore()
    answer = 'hangs'
    await advance(59_000)
    window.dispatchEvent(new Event('offline'))
    await advance(1_000)
    expect(pending).toHaveLength(2)

    answer = 'unanswered'
    pending.forEach((reject) => reject(new SystemTimeError('', 'unanswered')))
    await advance(0)

    expect(store.noConnectionSince).toBeUndefined()
  })

  it('takes an answer with an error as a connection', async () => {
    const store = await connectedStore()
    answer = 'answered'
    await advance(180_000)

    expect(store.noConnectionSince).toBeUndefined()
    expect(asked).toHaveBeenCalledTimes(4)

    answer = 'unanswered'
    await advance(65_000)
    expect(store.noConnectionSince).toBeDefined()
    answer = 'answered'
    await advance(5_000)
    expect(store.noConnectionSince).toBeUndefined()
  })

  it('takes nothing from a request that was never sent', async () => {
    const store = await connectedStore()
    answer = 'unsent'
    await advance(180_000)
    expect(store.noConnectionSince).toBeUndefined()

    answer = 'unanswered'
    await advance(65_000)
    answer = 'unsent'
    await advance(5_000)
    expect(store.noConnectionSince).toBeDefined()
  })

  it('leaves it to the start when FEWS never answered', async () => {
    answer = 'unanswered'
    const store = await connectedStore()

    await advance(300_000)
    window.dispatchEvent(new Event('offline'))
    await advance(10_000)

    expect(store.noConnectionSince).toBeUndefined()
    expect(store.syncError).toBeDefined()
  })

  it('leaves the views as they are until FEWS answers', async () => {
    const store = await connectedStore()
    answer = 'unanswered'
    await advance(60_000)
    const failed = store.lastSyncAttemptAt

    await advance(20_000)
    expect(store.noConnectionSince).toBeDefined()
    expect(store.lastSyncAttemptAt).toEqual(failed)

    answer = 'time'
    await advance(5_000)
    expect(store.noConnectionSince).toBeUndefined()
    expect(store.syncError).toBeUndefined()
    expect(store.lastSyncAttemptAt).not.toEqual(failed)
  })

  it('asks at once when the browser says the network is gone or back', async () => {
    const store = await connectedStore()
    answer = 'unanswered'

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
    answer = 'unanswered'

    setVisibility('hidden')
    expect(asked).toHaveBeenCalledTimes(1)
    setVisibility('visible')
    await advance(0)
    expect(asked).toHaveBeenCalledTimes(2)
    expect(asked).toHaveBeenLastCalledWith({ keepRedirect: false })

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
    answer = 'unanswered'
    await advance(65_000)

    answer = 'time'
    await store.checkConnection()

    expect(store.noConnectionSince).toBeUndefined()
  })
})
