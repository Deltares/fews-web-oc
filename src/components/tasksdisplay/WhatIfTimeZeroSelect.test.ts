// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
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

function mountComponent(
  options: {
    workflowId?: string
    hidden?: boolean
  } = {},
) {
  const workflowId = ref<string | undefined>(options.workflowId)
  const hidden = ref(options.hidden ?? false)
  const modelValue = ref<string | undefined>()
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
              modelValue.value = value
            },
          })
      },
    }),
  )
  app.mount(container)

  return {
    workflowId,
    hidden,
    modelValue,
    container,
    unmount() {
      app.unmount()
      container.remove()
    },
  }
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

    await vi.waitFor(() => {
      expect(getForecastTimes).toHaveBeenCalledTimes(2)
    })

    expect(getForecastTimes.mock.calls[0][0]).toMatchObject({
      workflowId: 'wf-1',
    })
    expect(getForecastTimes.mock.calls[1][0]).toMatchObject({
      workflowId: 'wf-1',
      timeZero: '2026-01-01T00:00:00Z',
    })
    expect(mounted.modelValue.value).toBe('2026-01-01T00:00:00Z')
  })

  test('navigates previous/next time zeros and clears model when workflowId becomes undefined', async () => {
    const getForecastTimes = vi
      .spyOn(PiWebserviceProvider.prototype, 'getForecastTimes')
      .mockImplementation(
        async (
          filter: ForecastTimesFilter,
        ): Promise<WorkflowForecastTimesResponse> => {
          if (filter.timeZero === '2025-12-31T18:00:00Z') {
            return {
              selectedTimeZero: '2025-12-31T18:00:00Z',
              previousTimeZeros: [],
              nextTimeZeros: ['2026-01-01T00:00:00Z'],
              valid: true,
            }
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
    expect(prevButton?.disabled).toBe(false)
    expect(nextButton?.disabled).toBe(true)

    prevButton?.click()

    await vi.waitFor(() => {
      expect(mounted.modelValue.value).toBe('2025-12-31T18:00:00Z')
    })

    expect(prevButton?.disabled).toBe(true)
    expect(nextButton?.disabled).toBe(false)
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
})
