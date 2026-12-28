// @vitest-environment jsdom
import { afterEach, expect, test } from 'vite-plus/test'
import { createApp, h, nextTick, ref, type App } from 'vue'
import { createI18n } from 'vue-i18n'
import { createAgent } from '@ui-sdk/vue/agent'
import en from '@/locales/en.json'
import TaskStatusFilterControl from '@/components/tasks/TaskStatusFilterControl.vue'
import { TaskStatus } from '@/lib/taskruns'

const agent = createAgent()
let app: App
afterEach(() => {
  app.unmount()
  document.body.replaceChildren()
})

function mountStatusFilter() {
  const selected = ref<TaskStatus[]>(Object.values(TaskStatus))
  app = createApp({
    render: () =>
      h(TaskStatusFilterControl, {
        modelValue: selected.value,
        'onUpdate:modelValue': (value: TaskStatus[]) =>
          (selected.value = value),
      }),
  })
  app.use(
    createI18n({
      legacy: false,
      locale: 'en',
      messages: { en },
    }),
  )
  app.mount(document.body.appendChild(document.createElement('div')))
  return selected
}

test('sets the selected task statuses by value', async () => {
  const selected = mountStatusFilter()
  const result = await agent.act({
    steps: [
      {
        ref: 'Status',
        action: 'setValue',
        args: [[TaskStatus.Failed, TaskStatus.Running]],
      },
    ],
  })
  expect(result.ok, result.error?.message).toBe(true)
  expect(selected.value.toSorted()).toEqual(
    [TaskStatus.Failed, TaskStatus.Running].toSorted(),
  )
})

test('a category toggles all its statuses and shows a mixed state', async () => {
  const selected = mountStatusFilter()
  document.querySelector<HTMLElement>('[data-slot="select-trigger"]')!.click()
  await nextTick()

  const failed = [...document.querySelectorAll('[role="group"]')]
    .find((group) => group.textContent?.includes('Failed'))!
    .querySelector<HTMLElement>('[data-slot="select-select-all"]')!
  failed.click()
  await nextTick()
  expect(selected.value).not.toContain(TaskStatus.Failed)
  expect(selected.value).not.toContain(TaskStatus.Terminated)
  expect(selected.value).not.toContain(TaskStatus.Invalid)
  expect(selected.value).toContain(TaskStatus.Pending)

  const selectAll = document.querySelector('[data-slot="select-select-all"]')!
  expect(selectAll.getAttribute('aria-checked')).toBe('mixed')

  document
    .getElementById(
      document.querySelector('[role="option"][id$="option-pending"]')!.id,
    )!
    .click()
  await nextTick()
  expect(selected.value).not.toContain(TaskStatus.Pending)
})

test('pending and running have no group of their own', () => {
  mountStatusFilter()
  document.querySelector<HTMLElement>('[data-slot="select-trigger"]')!.click()
  return nextTick().then(() => {
    const groups = [...document.querySelectorAll('[role="group"]')].map(
      (group) =>
        group
          .querySelector('[data-slot="select-group-label"]')!
          .textContent!.trim(),
    )
    expect(groups).toEqual(['Completed', 'Partly completed', 'Failed'])
  })
})
