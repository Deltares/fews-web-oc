// @vitest-environment jsdom
import {
  createApp,
  defineComponent,
  h,
  ref,
  type App,
  type PropType,
} from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TimeSeriesEvent } from '@deltares/fews-pi-requests'
import { DisplayType, type DisplayConfig } from '@/lib/display/DisplayConfig'
import type { Series } from '@/lib/timeseries/timeSeries'

const mocks = vi.hoisted(() => ({
  chartSeries: undefined as unknown as ReturnType<
    typeof ref<Record<string, Series>>
  >,
  tableSeries: undefined as unknown as ReturnType<
    typeof ref<Record<string, Series>>
  >,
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

vi.mock('vuetify', () => ({
  useDisplay: () => ({ xs: ref(false) }),
}))
vi.mock('vuetify/lib/components/VWindow/index.mjs', () => ({
  VWindow: defineComponent({ template: '<div><slot /></div>' }),
  VWindowItem: defineComponent({ template: '<div><slot /></div>' }),
}))
vi.mock('vuetify/lib/components/VDialog/index.mjs', () => ({
  VDialog: defineComponent({ template: '<div><slot /></div>' }),
}))
vi.mock('vuetify/lib/components/VCard/index.mjs', () => ({
  VCard: defineComponent({ template: '<div><slot /></div>' }),
  VCardText: defineComponent({ template: '<div><slot /></div>' }),
  VCardActions: defineComponent({ template: '<div><slot /></div>' }),
}))
vi.mock('vuetify/lib/components/VGrid/index.mjs', () => ({
  VSpacer: defineComponent({ template: '<div />' }),
}))
vi.mock('vuetify/lib/components/VBtn/index.mjs', () => ({
  VBtn: defineComponent({ template: '<button><slot /></button>' }),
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
    periodSelectionCount: 0,
  }),
}))
vi.mock('@/stores/userSettings', () => ({
  useUserSettingsStore: () => ({
    get: () => ({ value: false }),
  }),
}))
vi.mock('@/services/useChartHandlers', () => ({
  useChartHandlers: () => ({}),
}))
vi.mock('@/services/useSelectedDate', () => ({
  useSelectedDate: () => ({ selectedDate: ref(undefined) }),
}))
vi.mock('@/services/useEnsembleChartConfig', () => ({
  useEnsembleChartConfig: (config: unknown) => config,
}))
vi.mock('@/services/useTimeSeries/index.ts', () => ({
  postTimeSeriesEdit: mocks.postTimeSeriesEdit,
  useTimeSeries: () => ({
    series: mocks.chartSeries,
    loading: ref(false),
    refreshing: ref(false),
    loadingKeys: ref([]),
    requestRefresh: vi.fn(),
    pauseRefresh: vi.fn(),
    resumeRefresh: vi.fn(),
  }),
  usePaginatedTimeSeries: () => ({
    series: mocks.tableSeries,
    loading: ref(false),
    refreshing: ref(false),
    isLoadingMore: ref(false),
    pageUpdate: ref(undefined),
    loadMore: mocks.loadMoreTableSeries,
    requestRefresh: mocks.refreshTableTimeSeries,
    pauseRefresh: mocks.pauseTableRefresh,
    resumeRefresh: mocks.resumeTableRefresh,
  }),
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
    app.mount(container)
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
