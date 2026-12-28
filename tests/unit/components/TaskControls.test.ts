// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vite-plus/test'
import { createApp, h, ref, type App } from 'vue'
import { createI18n } from 'vue-i18n'
import { createAgent } from '@ui-sdk/vue/agent'
import WhatIfScenarioSelect from '@/components/tasksdisplay/WhatIfScenarioSelect.vue'
import type { RelativePeriod } from '@/lib/period'
import PeriodFilterControl from '@/components/tasks/PeriodFilterControl.vue'

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => '' },
}))
vi.mock('@/services/useWhatIfScenarios', () => ({
  useWhatIfScenarios: () => ({
    whatIfScenarios: ref([
      { id: 'one', name: 'Flood' },
      { id: 'two', name: 'Flood' },
      { id: 'three', name: 'Temporary' },
    ]),
    isLoading: ref(false),
  }),
}))

const agent = createAgent()
let app: App
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
})

test('selects a saved scenario by id and excludes the temporary scenario', async () => {
  const update = vi.fn()
  app = createApp({
    render: () =>
      h(WhatIfScenarioSelect, {
        whatIfTemplateId: 'template',
        temporaryWhatIfScenarioName: 'Temporary',
        'onUpdate:modelValue': update,
      }),
  })
  mount()
  const result = await agent.act({
    steps: [
      { ref: 'Select what-if scenario', action: 'setValue', args: ['two'] },
    ],
  })
  expect(result.ok, result.error?.message).toBe(true)
  expect(update).toHaveBeenCalledWith({ id: 'two', name: 'Flood' })
  expect(JSON.stringify(agent.snapshot())).not.toContain('Temporary')
})

test('changes the task period and restores all dates', async () => {
  const period = ref<RelativePeriod | null>(null)
  const update = vi.fn((value: RelativePeriod | null) => (period.value = value))
  app = createApp({
    render: () =>
      h(PeriodFilterControl, {
        modelValue: period.value,
        'onUpdate:modelValue': update,
      }),
  })
  mount()
  const result = await agent.act({
    steps: [
      { ref: 'Period', action: 'setValue', args: ['-2h'] },
      { ref: 'Period', action: 'setValue', args: ['all'] },
    ],
  })
  expect(result.ok, result.error?.message).toBe(true)
  expect(update).toHaveBeenCalledWith({
    startOffsetSeconds: -7200,
    endOffsetSeconds: 0,
  })
  expect(update).toHaveBeenLastCalledWith(null)
})

function mount() {
  app.use(
    createI18n({
      legacy: false,
      locale: 'en',
      messages: {
        en: { periodFilter: { all: 'All', last: 'Last {duration}' } },
      },
    }),
  )
  app.mount(document.body.appendChild(document.createElement('div')))
}
