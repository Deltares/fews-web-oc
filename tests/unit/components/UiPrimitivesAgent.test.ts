// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vite-plus/test'
import { createApp, h, ref, type App } from 'vue'
import { createI18n } from 'vue-i18n'
import { createAgent } from '@ui-sdk/vue/agent'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiToggleGroup from '@/components/ui/button/UiToggleGroup.vue'
import UiToggle from '@/components/ui/button/UiToggle.vue'
import UiChipGroup from '@/components/ui/chip/UiChipGroup.vue'
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import UiProgressLinear from '@/components/ui/progress/UiProgressLinear.vue'
import UiProgressCircular from '@/components/ui/progress/UiProgressCircular.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import type { ToggleValue } from '@/components/ui/button/toggle'

declare global {
  var __UI_SDK_STRICT__: boolean | undefined
}
globalThis.__UI_SDK_STRICT__ = true

const agent = createAgent()
let app: App | undefined

afterEach(() => {
  app?.unmount()
  app = undefined
  document.body.replaceChildren()
})

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

test('an agent can find and use every base primitive', async () => {
  const view = ref<ToggleValue>('map')
  const periods = ref<ToggleValue>([])
  const save = vi.fn()
  const refresh = vi.fn()

  const container = document.createElement('div')
  document.body.append(container)
  app = createApp({
    render: () => [
      h(UiButton, { variant: 'filled', onClick: save }, () => 'Save'),
      h(UiIconButton, {
        icon: 'mdi-refresh',
        label: 'Refresh',
        onClick: refresh,
      }),
      h(
        UiToggleGroup,
        {
          'aria-label': 'View',
          mandatory: true,
          modelValue: view.value,
          'onUpdate:modelValue': (value: ToggleValue) => (view.value = value),
        },
        () => [
          h(UiToggle, { value: 'map' }, () => 'Map'),
          h(UiToggle, {
            value: 'chart',
            icon: 'mdi-chart-line',
            label: 'Chart',
          }),
        ],
      ),
      h(
        UiChipGroup,
        {
          'aria-label': 'Period',
          multiple: true,
          modelValue: periods.value,
          'onUpdate:modelValue': (value: ToggleValue) =>
            (periods.value = value),
        },
        () => [
          h(UiChip, { value: 'day' }, () => 'Day'),
          h(UiChip, { value: 'week' }, () => 'Week'),
        ],
      ),
      h(UiAlert, { type: 'error', title: 'Import failed', closable: true }),
      h(UiProgressLinear, { label: 'Upload', value: 40 }),
      h(UiProgressCircular, { label: 'Loading data' }),
      h(UiProgressCircular),
      h(UiDivider),
    ],
  })
  app.use(
    createI18n({
      legacy: false,
      locale: 'en',
      messages: { en: { common: { close: 'Close', loading: 'Loading' } } },
    }),
  )
  app.mount(container)
  await tick()

  const components = agent.snapshot().filter((entry) => !entry.offPage)
  for (const entry of components) {
    expect(
      entry.label,
      `${entry.component} ${entry.ref} has no name`,
    ).toBeTruthy()
  }
  expect(components.map((entry) => entry.label)).toEqual([
    'Save',
    'Refresh',
    'View',
    'Map',
    'Chart',
    'Period',
    'Day',
    'Week',
    'Close',
    'Upload',
    'Loading data',
  ])

  const result = await agent.act({
    steps: [
      { ref: 'Save', action: 'press' },
      { ref: 'Refresh', action: 'press' },
      // By value: @ui-sdk/vue 0.1.0-beta.24 fails on the item label ('Chart'),
      // which its docs allow. Check later releases and switch to the label.
      { ref: 'View', action: 'setValue', args: ['chart'] },
      { ref: 'Week', action: 'setPressed', args: [true] },
      { ref: 'Close', action: 'press' },
    ],
  })
  expect(result.ok, result.error?.message).toBe(true)
  await tick()

  expect(save).toHaveBeenCalledOnce()
  expect(refresh).toHaveBeenCalledOnce()
  expect(view.value).toBe('chart')
  expect(periods.value).toEqual(['week'])
  expect(container.querySelector('[role="alert"]')).toBeNull()
})
