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
} from 'vue'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { i18n } from '@/plugins/i18n'
import type { ActionRequest, TimeSeriesEvent } from '@deltares/fews-pi-requests'
import { DisplayType, type DisplayConfig } from '@/lib/display/DisplayConfig'
import type { Series } from '@/lib/timeseries/timeSeries'

const mocks = vi.hoisted(() => ({
  chartSeries: undefined as unknown as ReturnType<
    typeof ref<Record<string, Series>>
  >,
  tableSeries: undefined as unknown as ReturnType<
    typeof ref<Record<string, Series>>
  >,
  chartEngine: 'v4',
  viewKey: undefined as Ref<string> | undefined,
  /** What each use of the time series asks */
  requests: [] as (() => ActionRequest[])[],
  paginatedRequests: [] as (() => ActionRequest[])[],
  postTimeSeriesEdit: vi.fn(),
  refreshTableTimeSeries: vi.fn(),
  pauseTableRefresh: vi.fn(),
  resumeTableRefresh: vi.fn(),
  loadMoreTableSeries: vi.fn(),
  capturedSaveChanges: undefined as
    | ((data: Record<string, TimeSeriesEvent[]>) => Promise<void> | void)
    | undefined,
  capturedEmit: undefined as
    | ((event: 'change' | 'update:isEditing', ...args: unknown[]) => void)
    | undefined,
}))

vi.mock('@/services/useBreakpoints', () => ({
  useBreakpoints: () => ({ xs: ref(false), isLow: ref(false) }),
}))
vi.mock('@/components/ui/tabs', () => {
  const Passthrough = defineComponent({
    setup(_, { slots }) {
      return () => h('div', slots.default?.())
    },
  })
  return { UiWindow: Passthrough, UiWindowItem: Passthrough }
})
vi.mock('@/components/ui/dialog/UiDialog.vue', () => ({
  default: defineComponent({ render: () => null }),
}))
vi.mock('@/components/ui/button/UiButton.vue', () => ({
  default: defineComponent({ render: () => null }),
}))
vi.mock('vue-router', () => ({
  onBeforeRouteLeave: vi.fn(),
  onBeforeRouteUpdate: vi.fn(),
}))
vi.mock('@/components/charts/TimeSeriesChartSwitch.vue', () => ({
  default: defineComponent({ template: '<div />' }),
}))
vi.mock('@/components/charts/TimeSeriesChartBrushSwitch.vue', () => ({
  default: defineComponent({ template: '<div />' }),
}))
vi.mock('@/components/timeseries/DynamicReportPanel.vue', () => ({
  default: defineComponent({ template: '<div />' }),
}))
vi.mock('@/components/table/TimeSeriesTable.vue', () => ({
  default: defineComponent({
    props: {
      saveChanges: {
        type: Function as PropType<
          (data: Record<string, TimeSeriesEvent[]>) => Promise<void> | void
        >,
        default: undefined,
      },
    },
    emits: ['change', 'update:isEditing', 'load-more-data'],
    setup(props, { emit }) {
      mocks.capturedSaveChanges = props.saveChanges
      mocks.capturedEmit = emit as (
        event: 'change' | 'update:isEditing',
        ...args: unknown[]
      ) => void
      return () => h('div', { 'data-testid': 'table-stub' })
    },
  }),
}))
vi.mock('@/services/application-config', () => ({
  configManager: {
    get: vi.fn(() => 'https://example.test/FewsWebServices'),
  },
}))
vi.mock('@/stores/systemTime', () => ({
  useSystemTimeStore: () => ({
    startTime: new Date('2025-01-01T00:00:00.000Z'),
    endTime: new Date('2025-01-02T00:00:00.000Z'),
    requestWindow: {
      startTime: new Date('2025-01-01T00:00:00.000Z'),
      endTime: new Date('2025-01-02T00:00:00.000Z'),
    },
    periodSelectionCount: 0,
    isExtended: false,
    leaveExtension: vi.fn(),
  }),
}))
vi.mock('@/stores/warningLevels', () => ({
  useWarningLevelsStore: () => ({ crossings: [], levelOrder: [], request: {} }),
}))
vi.mock('@/stores/userSettings', () => ({
  useUserSettingsStore: () => ({
    get: () => ({ value: false }),
    chartEngine: mocks.chartEngine,
  }),
}))
vi.mock('@/services/useChartHandlers', () => ({
  useChartHandlers: () => ({}),
}))
vi.mock('@/services/useSelectedDate', () => ({
  useSelectedDate: () => ({ selectedDate: ref(undefined) }),
}))
vi.mock('@/services/useDisplayRuns', () => ({
  useDisplayRuns: () => ({
    runs: ref([]),
    replacedRunIds: ref([]),
    severalRuns: ref(false),
    runMarks: ref([]),
    showRunLine: ref(false),
    now: ref(new Date()),
    newerRun: ref(null),
    openTaskOverview: vi.fn(),
    forecastLegend: ref(undefined),
  }),
}))
vi.mock('@/services/useRunStyles', () => ({
  useRunStyles: ({ charts }: { charts: unknown }) => ({ charts }),
}))
vi.mock('@/services/usePreviousRun', () => ({
  usePreviousRun: () => ({
    isAvailable: ref(false),
    isOn: ref(false),
    isBusy: ref(false),
    toggle: vi.fn(),
    retry: vi.fn(),
    choices: ref([]),
    choice: ref(undefined),
    state: ref(undefined),
    chooseSeries: vi.fn(),
  }),
}))
vi.mock('@/stores/taskRuns', () => ({
  useTaskRunsStore: () => ({ selectedTaskRunIds: [] }),
}))
vi.mock('@/services/useRunComparison', () => ({
  useRunComparison: ({ viewKey }: { viewKey: Ref<string> }) => {
    mocks.viewKey = viewKey
    return {
      isAvailable: ref(false),
      isOn: ref(false),
      toggle: vi.fn(),
      show: vi.fn(),
      choices: ref([]),
      choice: ref(undefined),
      hasEnsembles: ref(false),
      state: ref(undefined),
    }
  },
}))
vi.mock('@/services/useEnsembleChartConfig', () => ({
  useEnsembleChartConfig: (config: unknown) => config,
}))
vi.mock('@/services/useTimeSeries/index.ts', () => ({
  postTimeSeriesEdit: mocks.postTimeSeriesEdit,
  useTimeSeries: (requests: () => ActionRequest[]) => {
    mocks.requests.push(requests)
    return {
      series: mocks.chartSeries,
      loading: ref(false),
      refreshing: ref(false),
      loadingKeys: ref([]),
      requestRefresh: vi.fn(),
      pauseRefresh: vi.fn(),
      resumeRefresh: vi.fn(),
    }
  },
  usePaginatedTimeSeries: (requests: () => ActionRequest[]) => {
    mocks.paginatedRequests.push(requests)
    return {
      series: mocks.tableSeries,
      loading: ref(false),
      refreshing: ref(false),
      isLoadingMore: ref(false),
      pageUpdate: ref(undefined),
      loadMore: mocks.loadMoreTableSeries,
      requestRefresh: mocks.refreshTableTimeSeries,
      pauseRefresh: mocks.pauseTableRefresh,
      resumeRefresh: mocks.resumeTableRefresh,
    }
  },
}))

import TimeSeriesComponent from '@/components/timeseries/TimeSeriesComponent.vue'

function createSeries(version: string, timeZone: string): Series {
  return {
    header: { version, timeZone },
    data: [],
  } as unknown as Series
}

describe('TimeSeriesComponent table save', () => {
  let app: App | undefined

  afterEach(() => {
    app?.unmount()
    app = undefined
    mocks.capturedSaveChanges = undefined
    mocks.capturedEmit = undefined
    vi.clearAllMocks()
  })

  function mountComponent(config: DisplayConfig) {
    const container = document.createElement('div')
    app = createApp(TimeSeriesComponent, {
      config,
      displayType: DisplayType.TimeSeriesTable,
    })
    app.use(i18n).mount(container)
  }

  it('saves from the table tab when chartSeries is empty using tableSeries header metadata', async () => {
    mocks.chartSeries = ref({})
    mocks.tableSeries = ref({
      'series-1': createSeries('1.32', 'Z'),
      'series-2': createSeries('1.33', '+01:00'),
    })
    mocks.postTimeSeriesEdit.mockResolvedValueOnce(undefined)

    const requests = [
      {
        key: 'series-1',
        request: '/timeseries?series=1',
        editRequest: '/timeseries/edit?series=1',
      },
      {
        key: 'series-2',
        request: '/timeseries?series=2',
        editRequest: '/timeseries/edit?series=2',
      },
    ]
    mountComponent({
      title: 'Test',
      id: 'display-1',
      nodeId: 'node-1',
      plotId: 'plot-1',
      index: 0,
      displayType: DisplayType.TimeSeriesTable,
      class: '',
      requests,
      subplots: [],
    })

    const newData: Record<string, TimeSeriesEvent[]> = {
      'series-2': [
        { date: '2025-01-01', time: '00:00:00', value: '18.5', flag: '9' },
      ],
    }

    await expect(mocks.capturedSaveChanges?.(newData)).resolves.toBeUndefined()

    expect(mocks.postTimeSeriesEdit).toHaveBeenCalledWith(
      'https://example.test/FewsWebServices',
      requests,
      newData,
      '1.33',
      '+01:00',
      {
        'series-2': { version: '1.33', timeZone: '+01:00' },
      },
    )
    expect(mocks.refreshTableTimeSeries).not.toHaveBeenCalled()
  })

  it('resumes table refresh before refreshing when table finishes saving', async () => {
    const callOrder: string[] = []
    mocks.chartSeries = ref({})
    mocks.tableSeries = ref({
      'series-1': createSeries('1.33', '+01:00'),
    })
    mocks.pauseTableRefresh.mockImplementation(() => callOrder.push('pause'))
    mocks.postTimeSeriesEdit.mockImplementation(async () => {
      callOrder.push('post')
    })
    mocks.resumeTableRefresh.mockImplementation(() => callOrder.push('resume'))
    mocks.refreshTableTimeSeries.mockImplementation(() =>
      callOrder.push('refresh'),
    )

    mountComponent({
      title: 'Test',
      id: 'display-1',
      nodeId: 'node-1',
      plotId: 'plot-1',
      index: 0,
      displayType: DisplayType.TimeSeriesTable,
      class: '',
      requests: [
        {
          key: 'series-1',
          request: '/timeseries?series=1',
          editRequest: '/timeseries/edit?series=1',
        },
      ],
      subplots: [],
    })

    const newData: Record<string, TimeSeriesEvent[]> = {
      'series-1': [{ date: '2025-01-01', time: '00:00:00', value: '18.5' }],
    }

    mocks.capturedEmit?.('update:isEditing', true)
    await mocks.capturedSaveChanges?.(newData)
    expect(mocks.refreshTableTimeSeries).not.toHaveBeenCalled()

    // Mirror TimeSeriesTable.save(): stop editing before emitting change
    mocks.capturedEmit?.('update:isEditing', false)
    mocks.capturedEmit?.('change', newData)

    expect(callOrder).toEqual(['pause', 'post', 'resume', 'refresh'])
  })

  it('does not crash when both chartSeries and tableSeries are empty', async () => {
    mocks.chartSeries = ref({})
    mocks.tableSeries = ref({})
    mocks.postTimeSeriesEdit.mockResolvedValueOnce(undefined)

    const requests = [
      {
        key: 'series-1',
        request: '/timeseries?series=1',
        editRequest: '/timeseries/edit?series=1',
      },
    ]
    mountComponent({
      title: 'Test',
      id: 'display-1',
      nodeId: 'node-1',
      plotId: 'plot-1',
      index: 0,
      displayType: DisplayType.TimeSeriesTable,
      class: '',
      requests,
      subplots: [],
    })

    const newData: Record<string, TimeSeriesEvent[]> = {
      'series-1': [{ date: '2025-01-01', time: '00:00:00', value: '10' }],
    }

    await expect(mocks.capturedSaveChanges?.(newData)).resolves.toBeUndefined()

    expect(mocks.postTimeSeriesEdit).toHaveBeenCalledWith(
      'https://example.test/FewsWebServices',
      requests,
      newData,
      '',
      '',
      {
        'series-1': { version: '', timeZone: '' },
      },
    )
    expect(mocks.refreshTableTimeSeries).not.toHaveBeenCalled()
  })

  it('propagates postTimeSeriesEdit errors without refreshing the table', async () => {
    mocks.chartSeries = ref({})
    mocks.tableSeries = ref({
      'series-1': createSeries('1.33', '+02:00'),
    })
    mocks.postTimeSeriesEdit.mockRejectedValueOnce(new Error('Network error'))

    mountComponent({
      title: 'Test',
      id: 'display-1',
      nodeId: 'node-1',
      plotId: 'plot-1',
      index: 0,
      displayType: DisplayType.TimeSeriesTable,
      class: '',
      requests: [
        {
          key: 'series-1',
          request: '/timeseries?series=1',
          editRequest: '/timeseries/edit?series=1',
        },
      ],
      subplots: [],
    })

    await expect(
      mocks.capturedSaveChanges?.({
        'series-1': [{ date: '2025-01-01', time: '00:00:00', value: '10' }],
      }),
    ).rejects.toThrow('Network error')

    expect(mocks.refreshTableTimeSeries).not.toHaveBeenCalled()
  })
})

describe('TimeSeriesComponent requests', () => {
  function getRequests(chartEngine: string) {
    mocks.chartEngine = chartEngine
    mocks.requests = []
    mocks.paginatedRequests = []
    mocks.chartSeries = ref({})
    mocks.tableSeries = ref({})
    const request = 'timeseries?locationIds=a'
    const requests = [{ key: 'series-1', request }]
    const app = createApp(TimeSeriesComponent, {
      config: {
        requests,
        subplots: [
          {
            id: 'chart',
            title: '',
            series: [
              {
                id: 'series-1',
                dataResources: ['series-1'],
                thresholds: [{ value: 1, description: 'High' }],
              },
            ],
          },
        ],
      } as unknown as DisplayConfig,
      displayType: DisplayType.TimeSeriesTable,
    })
    app.use(i18n).mount(document.createElement('div'))
    const toUrls = (list: (() => ActionRequest[])[]) =>
      list.flatMap((get) => get().map((item) => item.request))
    const result = {
      charts: toUrls(mocks.requests),
      table: toUrls(mocks.paginatedRequests),
    }
    app.unmount()
    return { request, ...result }
  }

  it('asks the thresholds for the chart only, not for the brush or the table', () => {
    const { request, charts, table } = getRequests('v5')
    // The vertical profiles have no requests here
    expect(charts).toEqual([`${request}&showThresholds=true`, request])
    expect(table).toEqual([request])
  })

  it('does not ask them for the v4 charts', () => {
    const { request, charts } = getRequests('v4')
    expect(charts).toEqual([request, request])
  })
})

describe('TimeSeriesComponent choices for a display', () => {
  it('keeps them after another answer, and not for another location', async () => {
    mocks.chartSeries = ref({})
    mocks.tableSeries = ref({})
    // Without an id from FEWS each answer has a new one
    const toConfig = (plotId: string, locationId: string) =>
      ({
        nodeId: 'node',
        title: 'Flow',
        plotId,
        requests: [],
        subplots: [
          { id: 'chart', title: '', series: [{ id: 'series-1', locationId }] },
        ],
      }) as unknown as DisplayConfig
    const config = shallowRef(toConfig('id-1', 'north'))
    const app = createApp({
      render: () =>
        h(TimeSeriesComponent, {
          config: config.value,
          displayType: DisplayType.TimeSeriesTable,
        }),
    })
    app.use(i18n).mount(document.createElement('div'))
    const key = mocks.viewKey!.value
    config.value = toConfig('id-2', 'north')
    await nextTick()
    expect(mocks.viewKey!.value).toBe(key)
    config.value = toConfig('id-3', 'south')
    await nextTick()
    expect(mocks.viewKey!.value).not.toBe(key)
    app.unmount()
  })
})
