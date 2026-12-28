// @vitest-environment jsdom
import {
  createApp,
  defineComponent,
  h,
  nextTick,
  onMounted,
  ref,
  watch,
} from 'vue'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import NodeScreenshotDialog from '@/components/reports/dynamic/NodeScreenshotDialog.vue'
import { captureNodeScreenshot } from '@/lib/dynamic-report/screenshot'
import { getLayerNameForNode } from '@/lib/topology/displayTabs'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import {
  provideDashboardMap,
  useRegisterDashboardMap,
} from '@/services/useDashboardMap'
import {
  provideSelectedElevation,
  useSelectedElevation,
} from '@/services/useSelectedElevation'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'
import type {
  ScreenshotBlocker,
  ScreenshotContext,
} from '@/lib/dynamic-report/screenshotDialog'
import en from '@/locales/en.json'

const fakeMap = { name: 'map', resize: vi.fn() }
const mobile = ref(false)
vi.mock('@/services/useBreakpoints', () => ({
  useBreakpoints: () => ({ mobile }),
}))

const defaultTopology = (): TopologyNode[] => [
  { id: 'one', name: 'First', gridDisplaySelection: { plotId: 'layer' } },
  {
    id: 'north',
    name: 'North Basin',
    topologyNodes: [
      {
        id: 'two',
        name: 'Water level',
        filterIds: ['filter'],
      },
      {
        id: 'north-report',
        name: 'Basin report',
        dynamicReportDisplay: { id: 'report' },
      },
    ],
  },
  {
    id: 'south',
    name: 'South Basin',
    topologyNodes: [
      {
        id: 'three',
        name: 'Water level',
        filterIds: ['filter-south'],
      },
    ],
  },
  {
    id: 'isolated',
    name: 'Summary',
    topologyNodes: [
      {
        id: 'summary-report',
        name: 'Daily summary',
        dynamicReportDisplay: { id: 'summary' },
      },
    ],
  },
]

const topologyState = vi.hoisted(() => ({
  nodes: [] as TopologyNode[],
}))

const screenshotContext = vi.hoisted(() => ({
  blocker: undefined as ScreenshotBlocker | undefined,
  get: vi.fn<() => ScreenshotContext | undefined>(() => ({
    source: 'rainfall',
    validTime: '2026-11-13T06:00:00.000Z',
  })),
}))

vi.mock('@/lib/dynamic-report/screenshot', () => ({
  captureNodeScreenshot: vi.fn(),
}))
vi.mock('@/lib/topology/displayTabs', () => ({
  getLayerNameForNode: vi.fn(async () => 'layer'),
}))
vi.mock('@/stores/topologyNodes', () => ({
  useTopologyNodesStore: () => ({
    get nodes() {
      return topologyState.nodes
    },
  }),
}))
vi.mock('@/components/spatialdisplay/SpatialDisplay.vue', () => ({
  default: defineComponent({
    props: {
      independentContext: Boolean,
      locationIds: String,
      latitude: String,
      longitude: String,
      reportTime: Date,
    },
    emits: ['navigate'],
    setup(_props, { slots, emit, expose }) {
      expose({
        getScreenshotState: () => ({
          context: screenshotContext.get(),
          blocker: screenshotContext.blocker,
        }),
      })
      const elevation = useSelectedElevation()
      return () =>
        h(
          'div',
          {
            'data-independent-context': String(_props.independentContext),
            'data-report-time': _props.reportTime?.toISOString(),
            'data-location': _props.locationIds,
            'data-elevation': elevation.value,
            onClick: () => (elevation.value = 0),
            'data-latitude': _props.latitude,
            'data-longitude': _props.longitude,
          },
          [
            slots.map?.(),
            h(
              'button',
              {
                onClick: () =>
                  emit('navigate', { params: { locationIds: 'x' } }),
              },
              'Select location',
            ),
            h('div', { class: 'chart-container' }, [h('svg')]),
            h('div', { class: 'colourbar-container' }, 'Colour legend'),
          ],
        )
    },
  }),
}))
vi.mock('@/components/map/MapCaptureTarget.vue', () => ({
  default: defineComponent({
    emits: ['change'],
    setup(_props, { emit }) {
      onMounted(() => emit('change', fakeMap))
      return () => h('div')
    },
  }),
}))

const lastInitialFocus = vi.hoisted(() => ({
  fn: undefined as (() => HTMLElement | null) | undefined,
}))
vi.mock('@/components/ui/dialog/UiDialog.vue', () => ({
  default: defineComponent({
    props: ['initialFocus'],
    setup(props, { slots, attrs }) {
      return () => {
        lastInitialFocus.fn = props.initialFocus
        return h('div', { ...attrs, class: 'capture-dialog' }, [
          h('button', { type: 'button', 'aria-label': 'Close' }, 'Close'),
          slots.default?.(),
          slots.actions?.(),
        ])
      }
    },
  }),
}))
vi.mock('@/components/ui/button/UiButton.vue', () => ({
  default: defineComponent({
    setup:
      (_props, { slots, attrs }) =>
      () =>
        h('button', attrs, slots.default?.()),
  }),
}))
vi.mock('@/components/ui/select/UiAutocomplete.vue', () => ({
  default: defineComponent({
    props: ['items', 'modelValue', 'label'],
    emits: ['update:modelValue'],
    setup(props, { emit, attrs }) {
      return () =>
        h('div', { 'data-name': 'ui-autocomplete' }, [
          h('input', {
            'aria-label': props.label,
            value:
              props.items.find(
                (item: { value: string }) => item.value === props.modelValue,
              )?.label ?? '',
            readOnly: true,
          }),
          h(
            'select',
            {
              ...attrs,
              'data-testid': 'node-select',
              value: props.modelValue,
              onChange: (event: Event) =>
                emit(
                  'update:modelValue',
                  (event.target as HTMLSelectElement).value,
                ),
            },
            props.items.map((item: { value: string; label: string }) =>
              h('option', { value: item.value }, item.label),
            ),
          ),
        ])
    },
  }),
}))
vi.mock('@/components/ui/select/UiSelect.vue', () => ({
  default: defineComponent({
    props: ['items', 'modelValue', 'disabled', 'label'],
    emits: ['update:modelValue'],
    setup(props, { emit, attrs }) {
      return () =>
        h(
          'select',
          {
            ...attrs,
            'aria-label': props.label,
            value: props.modelValue,
            disabled: props.disabled,
            onChange: (event: Event) =>
              emit(
                'update:modelValue',
                (event.target as HTMLSelectElement).value,
              ),
          },
          props.items.map((item: { label: string; value: string }) =>
            h('option', { value: item.value }, item.label),
          ),
        )
    },
  }),
}))
vi.mock('@/components/ui/alert/UiAlert.vue', () => ({
  default: defineComponent({
    setup:
      (_props, { slots }) =>
      () =>
        h('div', slots.default?.()),
  }),
}))

beforeEach(() => {
  vi.stubEnv('TZ', 'UTC')
  setDisplayTimeZone('UTC')
  sessionStorage.clear()
  topologyState.nodes = defaultTopology()
})

afterEach(() => {
  mobile.value = false
  lastInitialFocus.fn = undefined
  screenshotContext.blocker = undefined
  setDisplayTimeZone(SYSTEM_TIME_ZONE)
  sessionStorage.clear()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
  screenshotContext.get.mockReturnValue({
    source: 'rainfall',
    validTime: '2026-11-13T06:00:00.000Z',
  })
})

function mountDialog(options?: {
  initialNodeId?: string
  reportTime?: string
  dashboardMapNodeId?: string
}) {
  const open = ref(false)
  const captured = vi.fn()
  const host = document.createElement('div')
  const dashboardElevation = ref(0)
  const MapPanel = defineComponent({
    setup() {
      useRegisterDashboardMap(options?.dashboardMapNodeId)
      return () => null
    },
  })
  const Root = defineComponent({
    setup() {
      if (options?.dashboardMapNodeId) {
        provideDashboardMap({ id: 'dash', cssTemplate: 'grid.css', groups: [] })
        const elevation = provideSelectedElevation()
        watch(dashboardElevation, (value) => (elevation.value = value))
        watch(elevation, (value) => (dashboardElevation.value = value))
      }
      return () => [
        options?.dashboardMapNodeId ? h(MapPanel) : null,
        h(NodeScreenshotDialog, {
          modelValue: open.value,
          'onUpdate:modelValue': (value: boolean) => {
            open.value = value
          },
          settings: getDefaultSettings(),
          initialNodeId:
            options && 'initialNodeId' in options
              ? options.initialNodeId
              : 'two',
          reportTime: options?.reportTime,
          onCapture: captured,
        }),
      ]
    },
  })
  const app = createApp(Root)
  app.use(
    createI18n({
      legacy: false,
      locale: 'en-GB',
      messages: { 'en-GB': en },
    }),
  )
  app.mount(host)
  open.value = true
  const addButton = () =>
    Array.from(host.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Add screenshot'),
    )!
  const nodeSelect = () =>
    host.querySelector<HTMLSelectElement>('[data-testid="node-select"]')!
  return {
    app,
    open,
    captured,
    host,
    addButton,
    nodeSelect,
    dashboardElevation,
  }
}

describe('node screenshot dialog', () => {
  it('focuses the node field on opening rather than the Close button', async () => {
    const { app, host, addButton } = mountDialog()
    try {
      await vi.waitFor(() => expect(addButton().disabled).toBe(false))
      const target = lastInitialFocus.fn?.()
      const nodeInput = host.querySelector(
        '[data-name="ui-autocomplete"] input',
      )
      expect(target).toBe(nodeInput)
      expect(target?.getAttribute('aria-label')).toBe('Select node')
    } finally {
      app.unmount()
    }
  })

  it('starts at the depth of the dashboard and does not change it', async () => {
    const { app, host, addButton, dashboardElevation } = mountDialog({
      dashboardMapNodeId: 'three',
    })
    try {
      dashboardElevation.value = -10
      await vi.waitFor(() => expect(addButton().disabled).toBe(false))
      const display = host.querySelector<HTMLElement>('[data-elevation]')!
      expect(display.dataset.elevation).toBe('-10')
      display.click()
      await nextTick()
      expect(display.dataset.elevation).toBe('0')
      expect(dashboardElevation.value).toBe(-10)
    } finally {
      app.unmount()
    }
  })

  it('uses the full mobile viewport and limits desktop width', async () => {
    const { app, host, addButton } = mountDialog()
    try {
      await vi.waitFor(() => expect(addButton().disabled).toBe(false))
      const dialog = host.querySelector('.capture-dialog')!
      expect(dialog.getAttribute('max-width')).toBe('1200')
      mobile.value = true
      await nextTick()
      expect(dialog.getAttribute('fullscreen')).toBe('true')
    } finally {
      app.unmount()
    }
  })

  it('shows parent names in the node list and marks the map of the current dashboard', async () => {
    const { app, addButton, nodeSelect } = mountDialog({
      initialNodeId: 'north-report',
      dashboardMapNodeId: 'three',
    })
    try {
      await vi.waitFor(() => expect(addButton().disabled).toBe(false))
      expect(nodeSelect().value).toBe('three')
      expect(
        Array.from(nodeSelect().options, (option) => option.textContent),
      ).toEqual([
        'First',
        'Water level · North Basin',
        'Water level · South Basin · map of this dashboard',
      ])
    } finally {
      app.unmount()
    }
  })

  it('picks the nearest map in the same branch, else the session choice, and keeps the last choice after a screenshot', async () => {
    const blob = new Blob(['map'], { type: 'image/png' })
    vi.mocked(captureNodeScreenshot).mockResolvedValue(blob)

    // 1. Report node in North Basin picks its sibling map 'two'
    const first = mountDialog({ initialNodeId: 'north-report' })
    try {
      await vi.waitFor(() => expect(first.addButton().disabled).toBe(false))
      expect(first.nodeSelect().value).toBe('two')

      // Switch to 'three' and capture a screenshot
      first.nodeSelect().value = 'three'
      first.nodeSelect().dispatchEvent(new Event('change'))
      await new Promise((resolve) => setTimeout(resolve))
      await vi.waitFor(() => expect(first.addButton().disabled).toBe(false))
      first.addButton().click()
      await vi.waitFor(() => expect(first.open.value).toBe(false))

      // Reopening after a screenshot keeps 'three' instead of resetting to 'two'
      first.open.value = true
      await vi.waitFor(() => expect(first.addButton().disabled).toBe(false))
      expect(first.nodeSelect().value).toBe('three')
    } finally {
      first.app.unmount()
    }

    // 2. Later in the same session, a report in a branch with no map picks 'three'
    const second = mountDialog({ initialNodeId: 'summary-report' })
    try {
      await vi.waitFor(() => expect(second.addButton().disabled).toBe(false))
      expect(second.nodeSelect().value).toBe('three')
    } finally {
      second.app.unmount()
    }
  })

  it('forwards the report time to SpatialDisplay and previews the caption before adding', async () => {
    setDisplayTimeZone('Europe/Berlin')
    screenshotContext.get.mockReturnValue({
      source: 'currents_3d',
      layerTitle: 'Water level',
      moduleInstanceId: 'Estuary 3D',
      elevation: { value: 0, unit: 'm', isDepth: true },
      validTime: '2026-12-25T02:30:00.000Z',
    })
    const { app, host, addButton } = mountDialog({
      initialNodeId: 'two',
      reportTime: '2026-12-25T02:30:00.000Z',
    })
    try {
      await vi.waitFor(() => expect(addButton().disabled).toBe(false))
      expect(
        host
          .querySelector('[data-independent-context="true"]')
          ?.getAttribute('data-report-time'),
      ).toBe('2026-12-25T02:30:00.000Z')
      expect(
        host.querySelector('[data-testid="screenshot-caption"]')?.textContent,
      ).toBe(
        'Caption: Water level, Estuary 3D, depth 0 m, 25 Dec 2026, 03:30 CET',
      )
    } finally {
      app.unmount()
    }
  })

  it.each([16 / 9, 4 / 3, 1, 3 / 4])(
    'resizes the map preview for aspect ratio %s and updates screenshot dimensions',
    async (ratio) => {
      const { app, host, addButton } = mountDialog()
      try {
        await vi.waitFor(() => expect(addButton().disabled).toBe(false))
        const select = host.querySelector<HTMLSelectElement>(
          'select[aria-label="Map aspect ratio"]',
        )!
        expect(select.options).toHaveLength(4)
        select.value = String(ratio)
        select.dispatchEvent(new Event('change'))
        await nextTick()
        await nextTick()
        if (ratio !== 16 / 9) expect(fakeMap.resize).toHaveBeenCalledOnce()
        const preview = host.querySelector<HTMLElement>('.preview')!
        expect(preview.classList.contains('preview-fixed-ratio')).toBe(
          ratio > 0,
        )
        if (ratio) {
          expect(parseFloat(preview.style.aspectRatio)).toBe(ratio)
          expect(preview.style.getPropertyValue('--preview-aspect-ratio')).toBe(
            String(ratio),
          )
        } else {
          expect(preview.style.aspectRatio).toBe('')
        }
        const sizeSelect = host.querySelector<HTMLSelectElement>(
          'select[aria-label="Screenshot size (width × height)"]',
        )!
        expect(
          select.compareDocumentPosition(sizeSelect) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
        expect(select.parentElement).toBe(sizeSelect.parentElement)
        expect(sizeSelect.value).toBe('1920')
        if (ratio) {
          expect(
            Array.from(sizeSelect.options, (option) => option.textContent),
          ).toEqual([
            `Small (640 × ${Math.round(640 / ratio)} px)`,
            `Medium (1280 × ${Math.round(1280 / ratio)} px)`,
            `Large (1920 × ${Math.round(1920 / ratio)} px)`,
          ])
        }
        expect(addButton().getAttribute('variant')).toBe('filled')
      } finally {
        app.unmount()
      }
    },
  )

  it('captures the selected node map and closes after success', async () => {
    const blob = new Blob(['map'], { type: 'image/png' })
    vi.mocked(captureNodeScreenshot).mockResolvedValue(blob)
    const { app, open, captured, host, addButton, nodeSelect } = mountDialog()
    try {
      await vi.waitFor(() => expect(nodeSelect().value).toBe('two'))
      await vi.waitFor(() => expect(getLayerNameForNode).toHaveBeenCalled())
      await nextTick()
      expect(
        host.querySelector('[data-independent-context="true"]'),
      ).not.toBeNull()
      expect(host.textContent).toContain(
        en.dynamicReport.screenshotInstructions,
      )
      const add = addButton()
      await vi.waitFor(() => expect(add.disabled).toBe(false))
      expect(
        host.querySelector('[data-testid="screenshot-caption"]')?.textContent,
      ).toBe('Caption: Water level, rainfall, 13 Nov 2026, 06:00 UTC')
      add.click()
      await vi.waitFor(() =>
        expect(captured).toHaveBeenCalledWith(
          blob,
          'Water level',
          'Water level, rainfall, 13 Nov 2026, 06:00 UTC',
        ),
      )
      expect(captureNodeScreenshot).toHaveBeenCalledWith(fakeMap, {
        legend: expect.any(HTMLElement),
        isCurrent: expect.any(Function),
        width: 1920,
      })
      expect(open.value).toBe(false)
    } finally {
      app.unmount()
    }
  })

  it.each([640, 1280, 1920])(
    'captures with the selected %i pixel size limit',
    async (size) => {
      const blob = new Blob(['map'], { type: 'image/png' })
      vi.mocked(captureNodeScreenshot).mockResolvedValueOnce(blob)
      const { app, captured, host, addButton } = mountDialog()
      try {
        await vi.waitFor(() => expect(addButton().disabled).toBe(false))
        const select = host.querySelector<HTMLSelectElement>(
          'select[aria-label="Screenshot size (width × height)"]',
        )!
        expect(Array.from(select.options, (option) => option.value)).toEqual([
          '640',
          '1280',
          '1920',
        ])
        select.value = String(size)
        select.dispatchEvent(new Event('change'))
        await nextTick()
        addButton().click()
        await vi.waitFor(() => expect(captured).toHaveBeenCalled())
        expect(captureNodeScreenshot).toHaveBeenCalledWith(fakeMap, {
          legend: expect.any(HTMLElement),
          isCurrent: expect.any(Function),
          width: size,
        })
      } finally {
        app.unmount()
      }
    },
  )

  it('discards a capture if the selected node changes before it completes', async () => {
    let finish!: (image: Blob) => void
    vi.mocked(captureNodeScreenshot).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const { app, open, captured, addButton, nodeSelect } = mountDialog()
    try {
      await vi.waitFor(() => expect(addButton().disabled).toBe(false))
      addButton().click()
      await vi.waitFor(() => expect(captureNodeScreenshot).toHaveBeenCalled())
      nodeSelect().value = 'one'
      nodeSelect().dispatchEvent(new Event('change'))
      finish(new Blob(['map'], { type: 'image/png' }))
      await vi.waitFor(() => expect(addButton().disabled).toBe(false))
      expect(captured).not.toHaveBeenCalled()
      expect(open.value).toBe(true)
    } finally {
      app.unmount()
    }
  })

  it('shows capture failures without closing the dialog', async () => {
    vi.mocked(captureNodeScreenshot).mockRejectedValueOnce(
      new Error('Map not ready'),
    )
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { app, open, captured, host, addButton } = mountDialog()
    try {
      await vi.waitFor(() => expect(addButton().disabled).toBe(false))
      addButton().click()
      await vi.waitFor(() =>
        expect(host.textContent).toContain(
          en.dynamicReport.screenshotCaptureFailed,
        ),
      )
      expect(captured).not.toHaveBeenCalled()
      expect(open.value).toBe(true)
      expect(log).toHaveBeenCalled()
    } finally {
      app.unmount()
      log.mockRestore()
    }
  })

  it('tells the capture when the map no longer shows the caption', async () => {
    vi.mocked(captureNodeScreenshot).mockReturnValueOnce(new Promise(() => {}))
    const { app, addButton } = mountDialog()
    try {
      await vi.waitFor(() => expect(addButton().disabled).toBe(false))
      addButton().click()
      await vi.waitFor(() => expect(captureNodeScreenshot).toHaveBeenCalled())
      const { isCurrent } = vi.mocked(captureNodeScreenshot).mock.lastCall![1]!
      expect(isCurrent!()).toBe(true)
    } finally {
      app.unmount()
    }
  })

  it.each([
    ['loading', en.dynamicReport.screenshotBlockedLoading],
    ['noTimes', en.dynamicReport.screenshotBlockedNoTimes],
    ['hidden', en.dynamicReport.screenshotBlockedHidden],
  ] as const)('cannot add while %s and says why', async (blocker, text) => {
    screenshotContext.blocker = blocker
    const { app, host, addButton } = mountDialog()
    try {
      const reason = () =>
        host.querySelector('[data-testid="screenshot-blocker"] span')!
      await vi.waitFor(() => expect(reason().textContent).toBe(text))
      expect(addButton().disabled).toBe(true)
      expect(addButton().getAttribute('aria-describedby')).toBe(reason().id)
    } finally {
      app.unmount()
    }
  })

  it('captures only the map even after location navigation', async () => {
    const blob = new Blob(['map'], { type: 'image/png' })
    vi.mocked(captureNodeScreenshot).mockResolvedValueOnce(blob)
    const { app, captured, host, addButton } = mountDialog()
    try {
      await vi.waitFor(() => expect(addButton().disabled).toBe(false))
      const locationButton = Array.from(host.querySelectorAll('button')).find(
        (button) => button.textContent === 'Select location',
      )!
      locationButton.click()
      await nextTick()
      expect(
        host.querySelector(
          '[data-location], [data-latitude], [data-longitude]',
        ),
      ).toBeNull()
      addButton().click()
      await vi.waitFor(() =>
        expect(captured).toHaveBeenCalledWith(
          blob,
          'Water level',
          'Water level, rainfall, 13 Nov 2026, 06:00 UTC',
        ),
      )
      expect(captureNodeScreenshot).toHaveBeenCalledWith(fakeMap, {
        legend: expect.any(HTMLElement),
        isCurrent: expect.any(Function),
        width: 1920,
      })
    } finally {
      app.unmount()
    }
  })
})
