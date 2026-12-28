// @vitest-environment jsdom
import { afterEach, expect, test } from 'vite-plus/test'
import { createApp, h, nextTick, ref, type App } from 'vue'
import { createAgent } from '@ui-sdk/vue/agent'
import { UiSegmentedControl } from '@/components/ui/segmented'

const agent = createAgent()
let app: App
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
})

const items = [
  { value: 'all', label: 'All', count: 3 },
  { value: 'ok', label: 'Successful', count: 2 },
  { value: 'failed', label: 'Unsuccessful', count: 1, disabled: true },
]

function mount(initial: string | null = 'all') {
  const value = ref<string | null>(initial)
  app = createApp({
    render: () =>
      h(UiSegmentedControl, {
        label: 'Status',
        items,
        modelValue: value.value,
        'onUpdate:modelValue': (next: string | null) => (value.value = next),
      }),
  })
  app.mount(document.body.appendChild(document.createElement('div')))
  return value
}

function radios() {
  return [...document.querySelectorAll<HTMLElement>('[role="radio"]')]
}

test('is a named radio group with the count in each name', () => {
  mount()
  const group = document.querySelector('[role="radiogroup"]')!
  expect(group.getAttribute('aria-label')).toBe('Status')
  expect(
    radios().map((el) => el.textContent?.replace(/\s+/g, ' ').trim()),
  ).toEqual(['All 3', 'Successful 2', 'Unsuccessful 1'])
  expect(radios()[0].getAttribute('aria-checked')).toBe('true')
})

test('a press checks one item and updates the model', async () => {
  const value = mount()
  radios()[1].click()
  await nextTick()
  expect(value.value).toBe('ok')
  expect(radios()[1].getAttribute('aria-checked')).toBe('true')
  expect(radios()[0].getAttribute('aria-checked')).toBe('false')
})

test('a disabled item cannot be checked', async () => {
  const value = mount()
  radios()[2].click()
  await nextTick()
  expect(value.value).toBe('all')
})

test('an agent sets the value by name', async () => {
  const value = mount()
  const result = await agent.act({
    steps: [{ ref: 'Status', action: 'setValue', args: ['ok'] }],
  })
  expect(result.ok, result.error?.message).toBe(true)
  expect(value.value).toBe('ok')
})
