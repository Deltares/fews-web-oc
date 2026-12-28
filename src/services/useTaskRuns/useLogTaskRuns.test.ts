// @vitest-environment jsdom
import { effectScope, nextTick, ref, shallowRef, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  PiWebserviceProvider,
  type TaskRunsFilter,
  type TaskRunsResponse,
} from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  resetHostRefreshContext,
  resetHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { LogMessage } from '@/lib/log'
import { useLogTaskRuns } from './useLogTaskRuns'

let scope: EffectScope
let resolvers: (() => void)[]

const logs = (...taskRunIds: string[]) =>
  taskRunIds.map((taskRunId) => ({ taskRunId }) as LogMessage)

async function flushPromises(): Promise<void> {
  for (let i = 0; i < 5; i++) await nextTick()
}

beforeEach(() => {
  provideHostWebserviceContext({
    getBaseUrl: () => 'https://example.test/fewswebservices',
    getAuthorizationHeaders: async () => new Headers(),
  })
  provideHostRefreshContext({ systemTick: ref(undefined) })
  scope = effectScope()
  resolvers = []
})

afterEach(() => {
  scope.stop()
  resetHostWebserviceContext()
  resetHostRefreshContext()
  vi.restoreAllMocks()
})

// Each request stays pending until its resolver is called.
function spyOnTaskRuns() {
  return vi
    .spyOn(PiWebserviceProvider.prototype, 'getTaskRuns')
    .mockImplementation((filter: TaskRunsFilter) => {
      const taskRuns = (filter.taskRunIds as string[]).map((id) => ({
        id,
        status: 'running',
        time0: '2026-01-02T03:00:00Z',
      }))
      return new Promise((resolve) =>
        resolvers.push(() => resolve({ taskRuns } as TaskRunsResponse)),
      )
    })
}

async function setup(...taskRunIds: string[]) {
  const logMessages = shallowRef(logs(...taskRunIds))
  const isLoading = ref(false)
  const { taskRuns } = scope.run(() => useLogTaskRuns(logMessages, isLoading))!
  await flushPromises()
  resolvers.at(-1)?.()
  await flushPromises()

  async function reload(...newTaskRunIds: string[]) {
    isLoading.value = true
    await flushPromises()
    logMessages.value = logs(...newTaskRunIds)
    isLoading.value = false
    await flushPromises()
  }

  const ids = () => taskRuns.value.map((taskRun) => taskRun.taskRunId)

  return { logMessages, isLoading, reload, ids }
}

describe('useLogTaskRuns', () => {
  it('refreshes the task runs when reloaded logs have the same IDs', async () => {
    const spy = spyOnTaskRuns()
    const { reload } = await setup('a', 'b')

    await reload('b', 'a')

    expect(spy).toHaveBeenCalledTimes(2)
  })

  it('sends one request when the IDs changed, keeping runs until it returns', async () => {
    const spy = spyOnTaskRuns()
    const { reload, ids } = await setup('a')

    await reload('a', 'b')

    expect(spy).toHaveBeenCalledTimes(2)
    expect(ids()).toEqual(['a'])

    resolvers[1]()
    await flushPromises()
    expect(ids()).toEqual(['a', 'b'])
  })

  it('refreshes again when the changed IDs were fetched before the logs finished', async () => {
    const spy = spyOnTaskRuns()
    const { logMessages, isLoading } = await setup('a')

    isLoading.value = true
    await flushPromises()
    logMessages.value = logs('a', 'b')
    await flushPromises()
    resolvers[1]()
    await flushPromises()
    isLoading.value = false
    await flushPromises()

    expect(spy).toHaveBeenCalledTimes(3)
  })

  it('sends no request and drops the runs when there are no logs', async () => {
    const spy = spyOnTaskRuns()
    const { reload, ids } = await setup('a')

    await reload()
    await reload()

    expect(spy).toHaveBeenCalledTimes(1)
    expect(ids()).toEqual([])
  })
})
