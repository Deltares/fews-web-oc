// @vitest-environment jsdom
import {
  createApp,
  defineComponent,
  h,
  nextTick,
  ref,
  shallowRef,
  type App,
  type PropType,
  type Ref,
  watch,
} from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type {
  ForecasterNoteGroup,
  LogsDisplay,
} from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  type HostRefreshContext,
  type HostWebserviceContext,
} from '@deltares/fews-web-oc-composables'

const logDisplayRef = shallowRef<LogsDisplay | undefined>(undefined)

vi.mock('@/services/useLogDisplay', () => ({
  useLogDisplay: () => ({
    logDisplay: logDisplayRef,
    isReady: ref(true),
    isLoading: ref(false),
    error: shallowRef<string | undefined>(undefined),
  }),
}))

const logRequests: Array<{ logDisplayId: string; eventCodes: string }> = []

// The real filters that the log requests are made from
function recordLogRequests(props: {
  logDisplay: LogsDisplay
  noteGroup?: ForecasterNoteGroup
}) {
  const { manualFilters } = useLogFilters(
    () => ({ logDisplayId: props.logDisplay.id }),
    () => props.noteGroup,
    () => props.logDisplay,
  )
  watch(
    manualFilters,
    (filters) => {
      if (filters.length === 0) return
      logRequests.push({
        logDisplayId: props.logDisplay.id,
        eventCodes: JSON.stringify(filters),
      })
    },
    { immediate: true, flush: 'sync' },
  )
}

const receivedDisplayNoteGroups: Array<ForecasterNoteGroup | undefined> = []
const receivedSidePanelNoteGroups: Array<ForecasterNoteGroup | undefined> = []

vi.mock('./LogDisplayComponent.vue', () => ({
  default: defineComponent({
    name: 'LogDisplayComponentStub',
    props: {
      logDisplay: { type: Object as PropType<LogsDisplay>, required: true },
      noteGroup: {
        type: Object as PropType<ForecasterNoteGroup | undefined>,
        default: undefined,
      },
    },
    setup(props) {
      recordLogRequests(props)
      return () => {
        receivedDisplayNoteGroups.push(props.noteGroup)
        return h('div', {
          'data-testid': 'log-display-stub',
          'data-note-group-id': props.noteGroup?.id ?? '',
        })
      }
    },
  }),
}))

vi.mock('@/components/logdisplay/LogSidePanelComponent.vue', () => ({
  default: defineComponent({
    name: 'LogSidePanelComponentStub',
    props: {
      logDisplay: { type: Object as PropType<LogsDisplay>, required: true },
      taskRunId: { type: String, default: undefined },
      noteGroup: {
        type: Object as PropType<ForecasterNoteGroup | undefined>,
        default: undefined,
      },
    },
    setup(props) {
      recordLogRequests(props)
      return () => {
        receivedSidePanelNoteGroups.push(props.noteGroup)
        return h('div', {
          'data-testid': 'log-side-panel-stub',
          'data-note-group-id': props.noteGroup?.id ?? '',
        })
      }
    },
  }),
}))

import { useLogFilters } from '@/services/useLogFilters'
import LogDisplay from './LogDisplay.vue'
import LogSidePanel from '@/components/sidepanel/LogSidePanel.vue'

const baseUrl = 'https://example.localhost/fewswebservices'

function createNoteGroup(id: string, name: string): ForecasterNoteGroup {
  return {
    id,
    name,
    note: {
      eventCodeId: `event-${id}`,
      maxNumberOfLines: 10,
      maxNumberOfCharactersInLine: 80,
      messageTemplateId: `template-${id}`,
      messageTemplate: {
        message: `Template for ${name}`,
        messageHeight: 100,
        messageWidth: 300,
      },
    },
  }
}

function createLogDisplay(id: string, noteGroupId?: string): LogsDisplay {
  return {
    id,
    name: `Log Display ${id}`,
    title: `Log Display ${id}`,
    manualLog: noteGroupId === undefined ? undefined : { noteGroupId },
  } as unknown as LogsDisplay
}

function noteGroupsResponse(...noteGroups: ForecasterNoteGroup[]): Response {
  return Response.json({ noteGroups })
}

function errorResponse(): Response {
  return new Response('Internal Server Error', { status: 500 })
}

function deferredResponse() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>((r) => (resolve = r))
  return { promise, resolve }
}

function shownNoteGroupId(container: HTMLElement): string | null | undefined {
  return container
    .querySelector('[data-note-group-id]')
    ?.getAttribute('data-note-group-id')
}

async function flush(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  await nextTick()
}

describe('LogDisplay and LogSidePanel usePiForecasterNotes integration', () => {
  const apps: App[] = []
  const containers: HTMLDivElement[] = []
  let fetchMock: ReturnType<typeof vi.fn>
  let systemTick: Ref<Date | undefined>

  function mountComponent(
    component: typeof LogDisplay | typeof LogSidePanel,
    props: Record<string, unknown>,
  ): HTMLDivElement {
    const container = document.createElement('div')
    document.body.appendChild(container)
    containers.push(container)

    const app = createApp(component, props)
    app.mount(container)
    apps.push(app)
    return container
  }

  beforeEach(() => {
    logDisplayRef.value = undefined
    logRequests.length = 0
    receivedDisplayNoteGroups.length = 0
    receivedSidePanelNoteGroups.length = 0

    provideHostWebserviceContext({
      getBaseUrl: () => baseUrl,
      getAuthorizationHeaders: async () => new Headers(),
    })
    systemTick = ref<Date>()
    provideHostRefreshContext({ systemTick })

    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(async () => {
    vi.useRealTimers()
    apps.splice(0).forEach((app) => app.unmount())
    containers.splice(0).forEach((el) => el.remove())
    await flush()
    provideHostWebserviceContext(null as unknown as HostWebserviceContext)
    provideHostRefreshContext(null as unknown as HostRefreshContext)
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('skips fetching forecaster notes when noteGroupId is undefined', async () => {
    logDisplayRef.value = createLogDisplay('display-1', undefined)
    const container = mountComponent(LogDisplay, { logDisplayId: 'display-1' })

    await flush()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(
      container
        .querySelector('[data-testid="log-display-stub"]')
        ?.getAttribute('data-note-group-id'),
    ).toBe('')
    expect(receivedDisplayNoteGroups.at(-1)).toBeUndefined()
  })

  it('fetches forecaster notes for noteGroupId and passes noteGroups[0] in LogDisplay', async () => {
    const groupOne = createNoteGroup('group-1', 'General Notes')
    const groupTwo = createNoteGroup('group-2', 'Other Notes')
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ noteGroups: [groupOne, groupTwo] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    logDisplayRef.value = createLogDisplay('display-1', 'group-1')
    const container = mountComponent(LogDisplay, { logDisplayId: 'display-1' })

    await flush()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const request = fetchMock.mock.calls[0][0] as Request
    const url = new URL(request.url)
    expect(url.pathname).toBe(
      '/fewswebservices/rest/fewspiservice/v1/forecasternotes',
    )
    expect(url.searchParams.get('noteGroupId')).toBe('group-1')
    expect(url.searchParams.get('documentFormat')).toBe('PI_JSON')
    expect(
      container
        .querySelector('[data-testid="log-display-stub"]')
        ?.getAttribute('data-note-group-id'),
    ).toBe('group-1')
    expect(receivedDisplayNoteGroups.at(-1)).toEqual(groupOne)
  })

  it('reactively refetches when noteGroupId changes and clears when it becomes undefined in LogSidePanel', async () => {
    const groupOne = createNoteGroup('group-1', 'General Notes')
    const groupTwo = createNoteGroup('group-2', 'Shift Notes')

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ noteGroups: [groupOne] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ noteGroups: [groupTwo] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )

    logDisplayRef.value = createLogDisplay('display-1', 'group-1')
    const container = mountComponent(LogSidePanel, {
      logDisplayId: 'display-1',
    })

    await flush()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(receivedSidePanelNoteGroups.at(-1)).toEqual(groupOne)

    logDisplayRef.value = createLogDisplay('display-2', 'group-2')
    await flush()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const secondUrl = new URL((fetchMock.mock.calls[1][0] as Request).url)
    expect(secondUrl.searchParams.get('noteGroupId')).toBe('group-2')
    expect(
      container
        .querySelector('[data-testid="log-side-panel-stub"]')
        ?.getAttribute('data-note-group-id'),
    ).toBe('group-2')
    expect(receivedSidePanelNoteGroups.at(-1)).toEqual(groupTwo)

    logDisplayRef.value = createLogDisplay('display-3', undefined)
    await flush()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(receivedSidePanelNoteGroups.at(-1)).toBeUndefined()
  })

  it('does not refetch the note group periodically', async () => {
    vi.useFakeTimers()
    fetchMock.mockImplementation(async () =>
      Response.json({ noteGroups: [createNoteGroup('group-1', 'Notes')] }),
    )
    logDisplayRef.value = createLogDisplay('display-1', 'group-1')
    mountComponent(LogDisplay, { logDisplayId: 'display-1' })
    await vi.advanceTimersByTimeAsync(0)

    systemTick.value = new Date()
    await vi.advanceTimersByTimeAsync(3_600_000)
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(0)

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  describe.each([
    ['LogDisplay', LogDisplay],
    ['LogSidePanel', LogSidePanel],
  ])('%s', (_, component) => {
    const groupOne = createNoteGroup('group-1', 'General Notes')
    const groupTwo = createNoteGroup('group-2', 'Shift Notes')

    async function showDisplay(id: string, noteGroupId?: string) {
      logDisplayRef.value = createLogDisplay(id, noteGroupId)
      await flush()
    }

    async function mountDisplay(noteGroupId?: string) {
      logDisplayRef.value = createLogDisplay('display-1', noteGroupId)
      const container = mountComponent(component, {
        logDisplayId: 'display-1',
      })
      await flush()
      return container
    }

    it('sends no request for an empty noteGroupId', async () => {
      const container = await mountDisplay('')

      expect(fetchMock).not.toHaveBeenCalled()
      expect(shownNoteGroupId(container)).toBe('')
    })

    it('retries a failed request on a display with the same group', async () => {
      fetchMock
        .mockResolvedValueOnce(errorResponse())
        .mockResolvedValueOnce(noteGroupsResponse(groupOne))
      const container = await mountDisplay('group-1')
      expect(shownNoteGroupId(container)).toBe('')

      await showDisplay('display-2', 'group-1')

      expect(fetchMock).toHaveBeenCalledTimes(2)
      expect(shownNoteGroupId(container)).toBe('group-1')
    })

    it('retries when the pending request fails after a display change', async () => {
      const first = deferredResponse()
      fetchMock
        .mockReturnValueOnce(first.promise)
        .mockResolvedValueOnce(noteGroupsResponse(groupOne))
      const container = await mountDisplay('group-1')
      await showDisplay('display-2', 'group-1')
      await showDisplay('display-3', 'group-1')
      expect(fetchMock).toHaveBeenCalledTimes(1)

      first.resolve(errorResponse())
      await flush()

      expect(fetchMock).toHaveBeenCalledTimes(2)
      expect(shownNoteGroupId(container)).toBe('group-1')
    })

    it('does not refetch a loaded group on a display change', async () => {
      fetchMock.mockImplementation(async () => noteGroupsResponse(groupOne))
      await mountDisplay('group-1')

      await showDisplay('display-2', 'group-1')

      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('sends one request when the group changes after a failure', async () => {
      fetchMock.mockImplementation(async () => errorResponse())
      await mountDisplay('group-1')

      await showDisplay('display-2', 'group-2')

      expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('does not use the previous group while the new one loads', async () => {
      const second = deferredResponse()
      fetchMock
        .mockResolvedValueOnce(noteGroupsResponse(groupOne))
        .mockReturnValueOnce(second.promise)
      const container = await mountDisplay('group-1')

      await showDisplay('display-2', 'group-2')

      expect(shownNoteGroupId(container)).toBe('')
      second.resolve(noteGroupsResponse(groupTwo))
      await flush()
      const requests = logRequests.filter((r) => r.logDisplayId === 'display-2')
      expect(requests).not.toHaveLength(0)
      for (const request of requests) {
        expect(request.eventCodes).toContain('event-group-2')
        expect(request.eventCodes).not.toContain('event-group-1')
      }
    })

    it('ignores a late response for a previous group', async () => {
      const first = deferredResponse()
      fetchMock
        .mockReturnValueOnce(first.promise)
        .mockResolvedValueOnce(noteGroupsResponse(groupTwo))
      const container = await mountDisplay('group-1')
      await showDisplay('display-2', 'group-2')

      first.resolve(noteGroupsResponse(groupOne))
      await flush()

      expect(shownNoteGroupId(container)).toBe('group-2')
    })
  })
})
