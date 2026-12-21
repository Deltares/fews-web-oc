// @vitest-environment jsdom
import { createApp, defineComponent, type App } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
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

HTMLElement.prototype.scrollIntoView ??= vi.fn()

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
      settings: defaultChartSettings,
    })

    expect(() => app?.mount(container)).not.toThrow()
    container.querySelector('button')!.click()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(
      document.querySelector('[role="menuitem"][aria-disabled="true"]'),
    ).not.toBeNull()
  })
})
