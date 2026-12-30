// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vite-plus/test'
import {
  PiWebserviceProvider,
  type ForecastTimesFilter,
  type WorkflowForecastTimesResponse,
} from '@deltares/fews-pi-requests'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import WhatIfTimeZeroSelect from './WhatIfTimeZeroSelect.vue'
import { i18n, loadLocale } from '@/plugins/i18n'

beforeAll(() => loadLocale('en-GB'))

function mountComponent(
  options: {
    workflowId?: string
    hidden?: boolean
  } = {},
) {
  const workflowId = ref<string | undefined>(options.workflowId)
  const hidden = ref(options.hidden ?? false)
  const modelValue = ref<string | undefined>()
  const emittedValues: Array<string | undefined> = []
  const container = document.createElement('div')
  document.body.appendChild(container)

  const app = createApp(
    defineComponent({
      setup() {
        return () =>
          h(WhatIfTimeZeroSelect, {
            workflowId: workflowId.value,
            hidden: hidden.value,
            modelValue: modelValue.value,
            'onUpdate:modelValue': (value: string | undefined) => {
              emittedValues.push(value)
              modelValue.value = value
            },
          })
      },
    }),
  )
  app.use(i18n)
  app.mount(container)

  return {
    workflowId,
    hidden,
    modelValue,
    emittedValues,
    container,
    unmount() {
      app.unmount()
      container.remove()
    },
  }
}

// The buttons stay focusable, so they only have aria-disabled.
function isDisabled(button: HTMLButtonElement | null) {
  return button?.getAttribute('aria-disabled') === 'true'
}

const cleanups: Array<() => void> = []

beforeEach(() => {
  provideHostWebserviceContext({
    getBaseUrl: () => 'https://example.test/FewsWebServices',
    getAuthorizationHeaders: async () => new Headers(),
  })
  provideHostRefreshContext({
    systemTick: ref<Date | undefined>(undefined),
  })
})

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup())
  provideHostWebserviceContext(undefined as never)
  provideHostRefreshContext(undefined as never)
  vi.restoreAllMocks()
})

describe('WhatIfTimeZeroSelect', () => {
  test('does not fetch when workflowId is undefined', async () => {
    const getForecastTimes = vi.spyOn(
      PiWebserviceProvider.prototype,
      'getForecastTimes',
    )

    const mounted = mountComponent({ workflowId: undefined })
    cleanups.push(mounted.unmount)

    await nextTick()
    expect(getForecastTimes).not.toHaveBeenCalled()
    expect(mounted.modelValue.value).toBeUndefined()
  })

  test('fetches forecast times via host context and snaps invalid time zero', async () => {
    const getForecastTimes = vi
      .spyOn(PiWebserviceProvider.prototype, 'getForecastTimes')
      .mockImplementation(
        async (
          filter: ForecastTimesFilter,
        ): Promise<WorkflowForecastTimesResponse> => {
          if (filter.timeZero === '2026-01-01T00:00:00Z') {
            return {
              selectedTimeZero: '2026-01-01T00:00:00Z',
              previousTimeZeros: ['2025-12-31T18:00:00Z'],
              nextTimeZeros: ['2026-01-01T06:00:00Z'],
              valid: true,
            }
          }
          return {
            selectedTimeZero: '2026-01-01T00:00:00Z',
            previousTimeZeros: ['2025-12-31T18:00:00Z'],
            nextTimeZeros: [],
            valid: false,
          }
        },
      )

    const mounted = mountComponent({ workflowId: 'wf-1' })
    cleanups.push(mounted.unmount)

    const nextButton = mounted.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Next time zero"]',
    )

    await vi.waitFor(() => {
      expect(getForecastTimes).toHaveBeenCalledTimes(2)
      expect(mounted.modelValue.value).toBe('2026-01-01T00:00:00Z')
      expect(isDisabled(nextButton)).toBe(false)
    })

    expect(getForecastTimes.mock.calls[0][0]).toMatchObject({
      workflowId: 'wf-1',
    })
    expect(getForecastTimes.mock.calls[1][0]).toMatchObject({
      workflowId: 'wf-1',
      timeZero: '2026-01-01T00:00:00Z',
    })
  })

  test('navigates previous/next time zeros without transient empty emission and clears model when workflowId becomes undefined', async () => {
    let resolveNavigation!: (response: WorkflowForecastTimesResponse) => void
    const getForecastTimes = vi
      .spyOn(PiWebserviceProvider.prototype, 'getForecastTimes')
      .mockImplementation(
        async (
          filter: ForecastTimesFilter,
        ): Promise<WorkflowForecastTimesResponse> => {
          if (filter.timeZero === '2025-12-31T18:00:00Z') {
            return new Promise((resolve) => {
              resolveNavigation = resolve
            })
          }
          return {
            selectedTimeZero: '2026-01-01T00:00:00Z',
            previousTimeZeros: ['2025-12-31T18:00:00Z'],
            nextTimeZeros: [],
            valid: true,
          }
        },
      )

    const mounted = mountComponent({ workflowId: 'wf-1' })
    cleanups.push(mounted.unmount)

    await vi.waitFor(() => {
      expect(mounted.modelValue.value).toBe('2026-01-01T00:00:00Z')
    })

    const prevButton = mounted.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Previous time zero"]',
    )
    const nextButton = mounted.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Next time zero"]',
    )
    expect(isDisabled(prevButton)).toBe(false)
    expect(isDisabled(nextButton)).toBe(true)

    prevButton?.click()
    await nextTick()

    expect(mounted.modelValue.value).toBe('2026-01-01T00:00:00Z')
    expect(mounted.emittedValues).toEqual(['2026-01-01T00:00:00Z'])

    resolveNavigation({
      selectedTimeZero: '2025-12-31T18:00:00Z',
      previousTimeZeros: [],
      nextTimeZeros: ['2026-01-01T00:00:00Z'],
      valid: true,
    })

    await vi.waitFor(() => {
      expect(mounted.modelValue.value).toBe('2025-12-31T18:00:00Z')
    })

    expect(mounted.emittedValues).toEqual([
      '2026-01-01T00:00:00Z',
      '2025-12-31T18:00:00Z',
    ])
    expect(isDisabled(prevButton)).toBe(true)
    expect(isDisabled(nextButton)).toBe(false)
    expect(getForecastTimes).toHaveBeenLastCalledWith(
      expect.objectContaining({
        workflowId: 'wf-1',
        timeZero: '2025-12-31T18:00:00Z',
      }),
    )

    mounted.workflowId.value = undefined
    await nextTick()
    expect(mounted.modelValue.value).toBe('')
  })

  test('does not fetch when date input becomes invalid', async () => {
    const getForecastTimes = vi
      .spyOn(PiWebserviceProvider.prototype, 'getForecastTimes')
      .mockResolvedValue({
        selectedTimeZero: '2026-01-01T00:00:00Z',
        previousTimeZeros: [],
        nextTimeZeros: [],
        valid: true,
      })

    const mounted = mountComponent({ workflowId: 'wf-1' })
    cleanups.push(mounted.unmount)

    await vi.waitFor(() => {
      expect(mounted.modelValue.value).toBe('2026-01-01T00:00:00Z')
    })
    expect(getForecastTimes).toHaveBeenCalledTimes(1)

    const input = mounted.container.querySelector<HTMLInputElement>('input')
    expect(input).not.toBeNull()
    input!.focus()
    input!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }),
    )
    await nextTick()
    // Not before the user leaves the field
    expect(mounted.modelValue.value).toBe('2026-01-01T00:00:00Z')
    input!.blur()
    await nextTick()

    expect(getForecastTimes).toHaveBeenCalledTimes(1)
    expect(mounted.modelValue.value).toBe('')
  })

  test('clears modelValue when a fetch fails after switching workflowId', async () => {
    const getForecastTimes = vi
      .spyOn(PiWebserviceProvider.prototype, 'getForecastTimes')
      .mockImplementation(
        async (
          filter: ForecastTimesFilter,
        ): Promise<WorkflowForecastTimesResponse> => {
          if (filter.workflowId === 'wf-2') {
            throw new Error('Network error')
          }
          return {
            selectedTimeZero: '2026-01-01T00:00:00Z',
            previousTimeZeros: [],
            nextTimeZeros: [],
            valid: true,
          }
        },
      )

    const mounted = mountComponent({ workflowId: 'wf-1' })
    cleanups.push(mounted.unmount)

    await vi.waitFor(() => {
      expect(mounted.modelValue.value).toBe('2026-01-01T00:00:00Z')
    })

    mounted.workflowId.value = 'wf-2'

    await vi.waitFor(() => {
      expect(getForecastTimes).toHaveBeenCalledTimes(2)
      expect(mounted.modelValue.value).toBe('')
    })
  })

  test('leaves modelValue unset when the first fetch fails', async () => {
    const getForecastTimes = vi
      .spyOn(PiWebserviceProvider.prototype, 'getForecastTimes')
      .mockRejectedValue(new Error('Network error'))

    const mounted = mountComponent({ workflowId: 'wf-1' })
    cleanups.push(mounted.unmount)

    await new Promise((resolve) => setTimeout(resolve))

    expect(getForecastTimes).toHaveBeenCalledTimes(1)
    expect(mounted.emittedValues).toEqual([])
  })

  test('does not refresh on a system tick or after an interval', async () => {
    vi.useFakeTimers()
    const systemTick = ref<Date | undefined>(undefined)
    provideHostRefreshContext({ systemTick })
    const getForecastTimes = vi
      .spyOn(PiWebserviceProvider.prototype, 'getForecastTimes')
      .mockResolvedValue({
        selectedTimeZero: '2026-01-01T00:00:00Z',
        previousTimeZeros: [],
        nextTimeZeros: [],
        valid: true,
      })

    const mounted = mountComponent({ workflowId: 'wf-1' })
    cleanups.push(mounted.unmount)

    await vi.advanceTimersByTimeAsync(0)
    systemTick.value = new Date()
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000)

    expect(getForecastTimes).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  test('snaps again when a newly entered date is invalid', async () => {
    const getForecastTimes = vi
      .spyOn(PiWebserviceProvider.prototype, 'getForecastTimes')
      .mockImplementation(
        async (
          filter: ForecastTimesFilter,
        ): Promise<WorkflowForecastTimesResponse> => ({
          selectedTimeZero: '2026-01-01T00:00:00Z',
          previousTimeZeros: [],
          nextTimeZeros: [],
          valid: filter.timeZero === '2026-01-01T00:00:00Z',
        }),
      )

    const mounted = mountComponent({ workflowId: 'wf-1' })
    cleanups.push(mounted.unmount)

    const input = mounted.container.querySelector<HTMLInputElement>('input')!
    await vi.waitFor(() => {
      expect(getForecastTimes).toHaveBeenCalledTimes(2)
    })
    await nextTick()
    const snappedValue = input.value

    input.value = '2025-06-01T12:00'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))

    await vi.waitFor(() => {
      expect(getForecastTimes).toHaveBeenCalledTimes(4)
      expect(input.value).toBe(snappedValue)
    })
    expect(mounted.modelValue.value).toBe('2026-01-01T00:00:00Z')
  })

  test('keeps the buttons focusable and inactive while a request is pending', async () => {
    let resolveNavigation!: (response: WorkflowForecastTimesResponse) => void
    const first = {
      selectedTimeZero: '2026-01-01T00:00:00Z',
      previousTimeZeros: ['2025-12-31T18:00:00Z'],
      nextTimeZeros: [],
      valid: true,
    }
    const getForecastTimes = vi
      .spyOn(PiWebserviceProvider.prototype, 'getForecastTimes')
      .mockResolvedValueOnce(first)
      .mockImplementation(
        () => new Promise((resolve) => (resolveNavigation = resolve)),
      )

    const mounted = mountComponent({ workflowId: 'wf-1' })
    cleanups.push(mounted.unmount)
    const button = mounted.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Previous time zero"]',
    )!
    await vi.waitFor(() => expect(isDisabled(button)).toBe(false))

    button.focus()
    button.click()
    await nextTick()

    expect(isDisabled(button)).toBe(true)
    expect(button.hasAttribute('disabled')).toBe(false)
    expect(button.hasAttribute('data-disabled')).toBe(true)
    expect(document.activeElement).toBe(button)
    button.click()
    await nextTick()
    expect(getForecastTimes).toHaveBeenCalledTimes(2)

    resolveNavigation(first)
  })

  test('ignores a late response for a superseded workflow', async () => {
    const resolvers: Record<
      string,
      (response: WorkflowForecastTimesResponse) => void
    > = {}
    vi.spyOn(
      PiWebserviceProvider.prototype,
      'getForecastTimes',
    ).mockImplementation(
      (filter: ForecastTimesFilter) =>
        new Promise((resolve) => (resolvers[filter.workflowId] = resolve)),
    )
    const response = (timeZero: string) => ({
      selectedTimeZero: timeZero,
      previousTimeZeros: [],
      nextTimeZeros: [],
      valid: true,
    })

    const mounted = mountComponent({ workflowId: 'wf-1' })
    cleanups.push(mounted.unmount)
    mounted.workflowId.value = 'wf-2'
    await nextTick()

    resolvers['wf-2'](response('2026-02-01T00:00:00Z'))
    await vi.waitFor(() => {
      expect(mounted.modelValue.value).toBe('2026-02-01T00:00:00Z')
    })
    resolvers['wf-1'](response('2026-01-01T00:00:00Z'))
    await new Promise((resolve) => setTimeout(resolve))

    expect(mounted.emittedValues).toEqual(['2026-02-01T00:00:00Z'])
  })

  test('recovers after a failed first fetch', async () => {
    vi.spyOn(PiWebserviceProvider.prototype, 'getForecastTimes')
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValue({
        selectedTimeZero: '2026-01-01T00:00:00Z',
        previousTimeZeros: [],
        nextTimeZeros: [],
        valid: true,
      })

    const mounted = mountComponent({ workflowId: 'wf-1' })
    cleanups.push(mounted.unmount)
    await new Promise((resolve) => setTimeout(resolve))
    mounted.workflowId.value = 'wf-2'

    await vi.waitFor(() => {
      expect(mounted.modelValue.value).toBe('2026-01-01T00:00:00Z')
    })
  })
})
