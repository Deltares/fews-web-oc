// @vitest-environment jsdom
import { createApp, defineComponent, type App } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import TimeSeriesDisplayActions from '@/components/timeseries/TimeSeriesDisplayActions.vue'
import { defaultChartSettings } from '@/lib/topology/componentSettings'
import type { DynamicReportPanelConfig } from '@/services/useDynamicReport'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/components/download/TimeSeriesFileDownloadComponent.vue', () => ({
  default: defineComponent({ template: '<div />' }),
}))
vi.mock('@/stores/userSettings', () => ({
  useUserSettingsStore: () => ({
    useDisplayUnits: true,
    convertDatum: true,
  }),
}))

describe('TimeSeriesDisplayActions', () => {
  let app: App | undefined

  afterEach(() => {
    app?.unmount()
    app = undefined
    document.body.replaceChildren()
  })

  it('does not serialize an invalid current time for a dynamic report', async () => {
    const dynamicReport = {
      displayId: 'report',
      capabilities: { dimension: { name: 'time' } },
    } as DynamicReportPanelConfig
    const container = document.body.appendChild(document.createElement('div'))

    app = createApp(TimeSeriesDisplayActions, {
      currentTime: new Date(Number.NaN),
      dynamicReport,
      settings: {
        ...defaultChartSettings,
        dynamicReportDisplay: { enabled: true },
      },
    })

    expect(() => app?.mount(container)).not.toThrow()
    // Without a menu for one or two actions
    expect(container.querySelector('[role="menu"]')).toBeNull()
    const button = container.querySelector<HTMLButtonElement>(
      'button[aria-label="dynamicReport.exportReport..."]',
    )!
    expect(
      button.disabled || button.getAttribute('aria-disabled') === 'true',
    ).toBe(true)
  })
})
