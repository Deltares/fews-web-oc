// @vitest-environment jsdom
import { createPinia } from 'pinia'
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { createApp, nextTick, ref, type App } from 'vue'
import { createI18n } from 'vue-i18n'

import Alerts from '@/components/general/Alerts.vue'
import type { TaskRun } from '@/lib/taskruns'
import en from '@/locales/en.json'
import { useAlertsStore } from '@/stores/alerts'

const showRun = vi.hoisted(() => vi.fn())
const canShowRuns = ref(true)
vi.mock('@/services/useShowRun', () => ({
  useShowRun: () => ({ canShowRuns, showRun }),
}))

const run = { taskRunId: 'run' } as TaskRun
let app: App
let container: HTMLElement
let store: ReturnType<typeof useAlertsStore>

beforeEach(async () => {
  canShowRuns.value = true
  container = document.createElement('div')
  document.body.innerHTML = '<main></main><input />'
  document.body.append(container)
  app = createApp(Alerts)
  const pinia = createPinia()
  app.use(pinia)
  app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
  app.mount(container)
  store = useAlertsStore(pinia)
  store.addAlert({
    type: 'success',
    message: 'Ready',
    result: { name: 'Spill', taskRun: run },
  })
  await nextTick()
})
afterEach(() => app.unmount())

const button = () =>
  [...container.querySelectorAll('button')].find((item) =>
    item.textContent?.includes('Show result'),
  )
async function press() {
  button()!.click()
  await new Promise((resolve) => setTimeout(resolve))
}

test('shows the result of a run and closes', async () => {
  showRun.mockResolvedValue('shown')
  await press()
  expect(showRun).toHaveBeenCalledWith(run)
  expect(store.alerts).toHaveLength(0)
})

test('says when the display has no data of it', async () => {
  showRun.mockResolvedValue('noData')
  await press()
  expect(store.alerts).toMatchObject([
    { type: 'info', message: 'Spill: This display has no data of this run.' },
  ])
})

test('can be tried again without an answer', async () => {
  showRun.mockResolvedValue('failed')
  await press()
  expect(store.alerts).toHaveLength(2)
  expect(button()).toBeDefined()
})

test('has no button on a display that shows no runs', async () => {
  canShowRuns.value = false
  await nextTick()
  expect(button()).toBeUndefined()
})

test('names the scenario, and gives the focus back', async () => {
  showRun.mockResolvedValue('shown')
  expect(button()!.getAttribute('aria-label')).toBe('Show result: Spill')
  const input = document.querySelector('input')!
  input.focus()
  button()!.focus()
  await press()
  expect(document.activeElement).toBe(input)
})

test('gives the focus to the page when it came from nowhere', async () => {
  showRun.mockResolvedValue('shown')
  button()!.focus()
  await press()
  expect(document.activeElement?.tagName).toBe('MAIN')
})

test('does nothing when another run was asked for meanwhile', async () => {
  showRun.mockResolvedValue('overtaken')
  await press()
  expect(store.alerts).toHaveLength(1)
})
