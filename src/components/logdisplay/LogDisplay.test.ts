// @vitest-environment jsdom
import {
  createApp,
  defineComponent,
  effectScope,
  h,
  nextTick,
  ref,
  shallowRef,
  type App,
  type EffectScope,
  type PropType,
  type Ref,
} from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  ForecasterNoteGroup,
  LogsDisplay,
} from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
  usePiForecasterNotes,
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
    manualLog: noteGroupId
      ? {
          noteGroupId,
        }
      : undefined,
  } as unknown as LogsDisplay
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
  const scopes: EffectScope[] = []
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
    scopes.splice(0).forEach((scope) => scope.stop())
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

  it('reports request errors and leaves noteGroups empty on failed fetch', async () => {
    fetchMock.mockResolvedValue(
      new Response('Internal Server Error', {
        status: 500,
        statusText: 'Internal Server Error',
      }),
    )

    const scope = effectScope()
    scopes.push(scope)
    const state = scope.run(() =>
      usePiForecasterNotes({
        filter: () => ({ noteGroupId: 'group-err' }),
        refresh: { policies: [], immediate: false },
      }),
    )!

    await expect(state.fetch()).rejects.toThrow('Fetch Error')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(state.noteGroups.value).toEqual([])
    expect(state.error.value).toBeInstanceOf(Error)
    expect(state.hasAttempted.value).toBe(true)
    expect(state.loading.value).toBe(false)
  })
})
