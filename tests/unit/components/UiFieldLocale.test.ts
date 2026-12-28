// @vitest-environment jsdom
import { afterEach, expect, test } from 'vite-plus/test'
import { createApp, h, nextTick, type App } from 'vue'
import { configureUi } from '@/components/ui/config'
import UiDateInput from '@/components/ui/date-time/UiDateInput.vue'
import UiNumberField from '@/components/ui/field/UiNumberField.vue'
import UiTextField from '@/components/ui/field/UiTextField.vue'

let app: App | undefined

afterEach(() => {
  app?.unmount()
  app = undefined
  configureUi({ locale: undefined })
  document.body.innerHTML = ''
})

test('fields format in the app locale and translate their default labels', async () => {
  const container = document.createElement('div')
  document.body.append(container)
  app = createApp({
    render: () => [
      h(UiNumberField, { label: 'Threshold', modelValue: 1234.5 }),
      h(UiTextField, { label: 'Name', modelValue: 'x', clearable: true }),
      h(UiDateInput, {
        label: 'Date',
        modelValue: '2024-03-15',
        nativeOnTouch: false,
      }),
    ],
  })
  configureUi({ locale: 'de' })
  app.mount(container)
  await nextTick()
  await nextTick()

  const number = container.querySelector<HTMLInputElement>(
    '[data-name="ui-number-field"] input',
  )
  expect(number?.value).toBe('1.234,5')
  const labels = [...container.querySelectorAll('button')].map((button) =>
    button.getAttribute('aria-label'),
  )
  expect(labels).toEqual(['Verringern', 'Erhöhen', 'Leeren'])
  const segments = container.querySelectorAll<HTMLElement>(
    '[data-name="ui-date-input"] [data-type]:not([data-type="literal"])',
  )
  expect([...segments].map((segment) => segment.dataset.type)).toEqual([
    'day',
    'month',
    'year',
  ])
})
