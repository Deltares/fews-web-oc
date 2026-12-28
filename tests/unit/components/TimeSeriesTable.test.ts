// @vitest-environment jsdom
import {
  createApp,
  defineComponent,
  h,
  nextTick,
  ref,
  type App,
  type PropType,
} from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { createI18n } from 'vue-i18n'
import en from '@/locales/en.json'
import type { TimeSeriesEvent } from '@deltares/fews-pi-requests'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { Series } from '@/lib/timeseries/timeSeries'
import type { TableData, TableSeriesData } from '@/lib/table/tableData'
import { defaultChartSettings } from '@/lib/topology/componentSettings/chartSettings'

const alertMocks = vi.hoisted(() => ({
  addAlert: vi.fn(),
}))

vi.mock('@/stores/alerts', () => ({
  useAlertsStore: () => ({
    addAlert: alertMocks.addAlert,
  }),
}))

const themeState = vi.hoisted(() => ({ name: 'light' as 'light' | 'dark' }))
const userSettingsState = vi.hoisted(() => ({
  chartColorContrast: 'auto' as 'auto' | 'none',
}))
const engineRef = ref<'v4' | 'v5'>('v5')
const serverTimeRef = ref(false)
const themeRef = ref<'light' | 'dark'>('light')
const contrastRef = ref<'auto' | 'none'>('auto')

vi.mock('@/services/useTheme', () => ({
  useTheme: () => ({ name: themeRef }),
}))
vi.mock('@/stores/userSettings', () => ({
  useUserSettingsStore: () => ({
    get chartColorContrast() {
      return contrastRef.value
    },
    get chartEngine() {
      return engineRef.value
    },
  }),
}))
vi.mock('@/stores/systemTime', () => ({
  useSystemTimeStore: () => ({
    get hasServerTime() {
      return serverTimeRef.value
    },
    systemTime: new Date('2026-01-01T00:00:00Z'),
  }),
}))
vi.mock('@/components/ui/table/UiTable.vue', () => ({
  default: defineComponent({
    props: { table: { type: Object, required: true } },
    setup(props, { slots, expose }) {
      expose({ scrollToIndex: vi.fn(), rowHeight: 32, scrollElement: null })
      const slotNames = (prefix: string) =>
        Object.keys(slots).filter(
          (name) => name.startsWith(prefix) && name !== `${prefix}date`,
        )
      return () =>
        h('div', [
          slots.toolbar?.(),
          props.table
            .getAllLeafColumns()
            .map(
              (column: {
                id: string
                columnDef: { meta?: { ui?: { accent?: string } } }
              }) =>
                h('span', {
                  'data-testid': `header-accent-${column.id}`,
                  'data-accent': column.columnDef.meta?.ui?.accent ?? '',
                }),
            ),
          slotNames('header-actions-').map((name) => slots[name]?.()),
          props.table
            .getRowModel()
            .rows.map((row: { original: TableData }) =>
              slotNames('cell-').map((name) =>
                slots[name]?.({ row: row.original }),
              ),
            ),
        ])
    },
  }),
}))
vi.mock('@/components/ui/button/UiButton.vue', () => ({
  default: defineComponent({
    props: { disabled: Boolean, loading: Boolean },
    setup(props, { slots }) {
      // onClick falls through as an attribute
      return () =>
        h(
          'button',
          { type: 'button', disabled: props.disabled || props.loading },
          slots.default?.(),
        )
    },
  }),
}))
vi.mock('@/components/ui/icon/UiIcon.vue', () => ({
  default: defineComponent({ render: () => h('i') }),
}))
vi.mock('@/components/table/TableTooltip.vue', () => ({
  default: defineComponent({ template: '<div />' }),
}))
vi.mock('@/components/table/TableCell.vue', () => ({
  default: defineComponent({
    props: ['id', 'item'],
    template: '<span data-testid="table-cell">{{ item[id]?.y }}</span>',
  }),
}))
vi.mock('@/components/table/TableCellEdit.vue', () => ({
  default: defineComponent({
    props: {
      id: { type: String, required: true },
      item: { type: Object as PropType<TableData>, required: true },
    },
    emits: ['update:item', 'focus-field'],
    setup(props, { emit }) {
      return () => {
        const cell = props.item[props.id] as
          | Partial<TableSeriesData>
          | undefined
        return h('input', {
          'data-testid': 'table-cell-edit',
          value: cell?.y ?? '',
          onInput: (event: Event) => {
            const value = Number((event.target as HTMLInputElement).value)
            emit(
              'update:item',
              {
                date: props.item.date,
                [props.id]: {
                  ...cell,
                  y: value,
                },
              },
              'y',
            )
          },
        })
      }
    },
  }),
}))
vi.mock('@/stores/fewsProperties', () => ({
  useFewsPropertiesStore: () => ({
    flags: [
      {
        flag: '9',
        source: 'CORRECTED',
        quality: 'RELIABLE',
        name: 'Reliable',
      },
    ],
    flagSources: [{ id: 'CORRECTED', name: 'Corrected' }],
    loadFlags: vi.fn().mockResolvedValue(undefined),
    setFlagQualities: vi.fn(),
    loadFlagSources: vi.fn(),
    getFlagName: vi.fn(() => 'Reliable'),
    getFlagSourceName: vi.fn(() => 'Corrected'),
  }),
}))
vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({
    general: { readonlyMode: false },
  }),
}))
vi.mock('@/services/useDisplayDateFormat', () => ({
  useDisplayDateFormat: () => ({
    d: (value: Date) => value.toISOString(),
  }),
}))

import TimeSeriesTable from '@/components/table/TimeSeriesTable.vue'

const date = new Date('2025-01-01T00:00:00.000Z')

const config = {
  id: 'table-test',
  title: 'Table test',
  series: [
    {
      id: 'editable-series',
      dataResources: ['editable-series'],
      name: 'Editable series',
      type: 'line',
      unit: '',
      options: {},
      style: {},
      visibleInTable: true,
      editable: true,
    },
  ],
} as unknown as ChartConfig

const series = {
  'editable-series': {
    data: [{ x: date, y: 12 }],
    lastUpdated: date,
    header: { version: '1.33', timeZone: '+01:00' },
  },
} as unknown as Record<string, Series>

async function flushPromises() {
  await Promise.resolve()
  await nextTick()
  await Promise.resolve()
  await nextTick()
}

describe('TimeSeriesTable save handling', () => {
  let app: App | undefined
  let container: HTMLDivElement

  beforeEach(() => {
    themeRef.value = themeState.name
    contrastRef.value = userSettingsState.chartColorContrast
    engineRef.value = 'v5'
    serverTimeRef.value = false
    container = document.createElement('div')
    document.body.appendChild(container)
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
  })

  afterEach(() => {
    app?.unmount()
    app = undefined
    container.remove()
    alertMocks.addAlert.mockClear()
    vi.restoreAllMocks()
  })

  function mountTable(
    saveChanges: (
      data: Record<string, TimeSeriesEvent[]>,
    ) => Promise<void> | void,
    tableConfig: ChartConfig = config,
    tableSeries: Record<string, Series> = series,
  ) {
    const editingStates: boolean[] = []
    const emittedChanges: Record<string, TimeSeriesEvent[]>[] = []
    const eventOrder: string[] = []

    app = createApp({
      render: () =>
        h(TimeSeriesTable, {
          config: tableConfig,
          series: tableSeries,
          settings: defaultChartSettings.timeSeriesTable,
          isLoading: false,
          saveChanges,
          onChange: (data: Record<string, TimeSeriesEvent[]>) => {
            emittedChanges.push(data)
            eventOrder.push('change')
          },
          'onUpdate:isEditing': (value: boolean) => {
            editingStates.push(value)
            eventOrder.push(`isEditing:${value}`)
          },
        }),
    })
    app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
    app.mount(container)

    return { editingStates, emittedChanges, eventOrder }
  }

  function findButton(label: string) {
    return Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === label,
    )
  }

  it('preserves edits and stays in edit mode when saveChanges fails, then clears edit state on retry success', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {})
    const saveChanges = vi
      .fn<(data: Record<string, TimeSeriesEvent[]>) => Promise<void>>()
      .mockRejectedValueOnce(new Error('Save failed'))
      .mockResolvedValueOnce(undefined)

    const { editingStates, emittedChanges, eventOrder } =
      mountTable(saveChanges)
    await flushPromises()

    const editButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label^="Edit "]',
    )
    expect(editButton).not.toBeNull()
    editButton!.click()
    await nextTick()

    const editInput = container.querySelector<HTMLInputElement>(
      'input[data-testid="table-cell-edit"]',
    )
    expect(editInput).not.toBeNull()
    editInput!.value = '42'
    editInput!.dispatchEvent(new Event('input'))
    await nextTick()

    const saveButton = findButton('Save')
    expect(saveButton).toBeDefined()
    expect(saveButton!.disabled).toBe(false)

    // First save fails: edits and edit mode must be preserved, and an error alert is shown.
    saveButton!.click()
    await flushPromises()

    expect(saveChanges).toHaveBeenCalledTimes(1)
    expect(emittedChanges).toHaveLength(0)
    expect(editingStates).toEqual([true])
    expect(consoleErrorSpy).toHaveBeenCalled()
    expect(alertMocks.addAlert).toHaveBeenCalledWith({
      type: 'error',
      message: 'Failed to save time series edits.',
    })

    const preservedInput = container.querySelector<HTMLInputElement>(
      'input[data-testid="table-cell-edit"]',
    )
    expect(preservedInput).not.toBeNull()
    expect(preservedInput!.value).toBe('42')

    const retrySaveButton = findButton('Save')
    expect(retrySaveButton).toBeDefined()
    expect(retrySaveButton!.disabled).toBe(false)

    // Second save succeeds: edit mode exits before change is emitted.
    retrySaveButton!.click()
    await flushPromises()

    expect(saveChanges).toHaveBeenCalledTimes(2)
    expect(saveChanges.mock.calls[1][0]['editable-series'][0].value).toBe('42')
    expect(emittedChanges).toHaveLength(1)
    expect(editingStates).toEqual([true, false])
    expect(eventOrder).toEqual(['isEditing:true', 'isEditing:false', 'change'])
    expect(
      container.querySelector('input[data-testid="table-cell-edit"]'),
    ).toBeNull()
  })

  it('ignores in-flight cell edits while saveChanges is pending', async () => {
    let rejectSave: ((error: Error) => void) | undefined
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {})
    const saveChanges = vi
      .fn<(data: Record<string, TimeSeriesEvent[]>) => Promise<void>>()
      .mockImplementationOnce(
        () =>
          new Promise<void>((_, reject) => {
            rejectSave = reject
          }),
      )

    mountTable(saveChanges)
    await flushPromises()

    const editButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label^="Edit "]',
    )
    editButton!.click()
    await nextTick()

    const editInput = container.querySelector<HTMLInputElement>(
      'input[data-testid="table-cell-edit"]',
    )
    editInput!.value = '42'
    editInput!.dispatchEvent(new Event('input'))
    await nextTick()

    findButton('Save')!.click()
    await nextTick()

    // Attempt an edit while saveChanges is still in flight.
    editInput!.value = '99'
    editInput!.dispatchEvent(new Event('input'))
    await nextTick()

    rejectSave!(new Error('Network error'))
    await flushPromises()

    expect(consoleErrorSpy).toHaveBeenCalled()
    const preservedInput = container.querySelector<HTMLInputElement>(
      'input[data-testid="table-cell-edit"]',
    )
    expect(preservedInput!.value).toBe('42')
  })

  it('saves all changes through saveChanges and keeps them when it fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const saveChanges = vi
      .fn<(data: Record<string, TimeSeriesEvent[]>) => Promise<void>>()
      .mockRejectedValueOnce(new Error('Save failed'))
      .mockResolvedValueOnce(undefined)
    const twoSeriesConfig = {
      ...config,
      series: [
        config.series[0],
        {
          ...config.series[0],
          id: 'other-series',
          dataResources: ['other-series'],
          name: 'Other series',
        },
      ],
    }

    const { editingStates, emittedChanges } = mountTable(
      saveChanges,
      twoSeriesConfig,
      { ...series, 'other-series': series['editable-series'] },
    )
    await flushPromises()

    findButton('Edit data')!.click()
    await nextTick()

    const editInput = container.querySelector<HTMLInputElement>(
      'input[data-testid="table-cell-edit"]',
    )
    editInput!.value = '42'
    editInput!.dispatchEvent(new Event('input'))
    await nextTick()

    findButton('Save all changes')!.click()
    await flushPromises()

    expect(emittedChanges).toHaveLength(0)
    expect(editingStates).toEqual([true])

    findButton('Save all changes')!.click()
    await flushPromises()

    expect(saveChanges).toHaveBeenCalledTimes(2)
    expect(saveChanges.mock.calls[1][0]['editable-series'][0].value).toBe('42')
    expect(emittedChanges).toHaveLength(1)
    expect(editingStates).toEqual([true, false])
  })

  it('adjusts series header accent colours in dark theme according to colorContrast', async () => {
    themeRef.value = 'dark'
    contrastRef.value = 'auto'
    const darkSeriesConfig = {
      ...config,
      series: [
        {
          ...config.series[0],
          style: { stroke: '#000080' },
        },
      ],
    } as unknown as ChartConfig

    mountTable(vi.fn(), darkSeriesConfig)
    await flushPromises()

    const accent = container.querySelector(
      '[data-testid="header-accent-editable-series"]',
    )
    const adjusted = accent?.getAttribute('data-accent')
    expect(adjusted).toBeTruthy()
    expect(adjusted).not.toBe('#000080')

    contrastRef.value = 'none'
    await flushPromises()
    expect(accent?.getAttribute('data-accent')).toBe('#000080')
  })

  async function headerAccent(stroke: string) {
    const strokeConfig = {
      ...config,
      series: [{ ...config.series[0], style: { stroke } }],
    } as unknown as ChartConfig
    mountTable(vi.fn(), strokeConfig)
    await flushPromises()
    const accent = container.querySelector(
      '[data-testid="header-accent-editable-series"]',
    )
    return () => accent?.getAttribute('data-accent')
  }

  it('keeps the series colour with the v4 chart engine, whose lines keep it', async () => {
    themeRef.value = 'dark'
    engineRef.value = 'v4'
    const accent = await headerAccent('#000080')
    expect(accent()).toBe('#000080')

    engineRef.value = 'v5'
    await flushPromises()
    expect(accent()).not.toBe('#000080')

    engineRef.value = 'v4'
    await flushPromises()
    expect(accent()).toBe('#000080')
  })

  it('takes the tint of the Now line into account once FEWS has given the time', async () => {
    document.documentElement.style.setProperty('--ui-primary', '#66c2ff')
    try {
      // Just 3:1 on the dark background, so not on the tint of the future
      themeRef.value = 'dark'
      const accent = await headerAccent('#5e5e5e')
      expect(accent()).toBe('#5e5e5e')

      serverTimeRef.value = true
      await flushPromises()
      expect(accent()).not.toBe('#5e5e5e')

      engineRef.value = 'v4'
      await flushPromises()
      expect(accent()).toBe('#5e5e5e')
    } finally {
      document.documentElement.style.removeProperty('--ui-primary')
    }
  })
})
