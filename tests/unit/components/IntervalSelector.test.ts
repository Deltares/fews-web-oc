// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'
import { type App, createApp, h, nextTick, reactive } from 'vue'
import { createI18n } from 'vue-i18n'
import IntervalSelector from '@/components/time-control/IntervalSelector.vue'
import type { Interval } from '@/lib/TimeControl/interval'
import en from '@/locales/en.json'

const preset = {
  label: 'Last day',
  start: { days: -1 },
  end: { hours: 6 },
} as unknown as Interval

describe('IntervalSelector', () => {
  let app: App | undefined
  let container: HTMLDivElement

  function mountSelector(modelValue: Interval) {
    const state = reactive({
      modelValue,
      selected: [] as Interval[],
    })
    app = createApp({
      render: () =>
        h(IntervalSelector, {
          items: [preset],
          modelValue: state.modelValue,
          'onUpdate:modelValue': (value: Interval) =>
            (state.modelValue = value),
          onSelect: (value: Interval) => state.selected.push(value),
        }),
    })
    app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
    app.mount(container)
    return state
  }

  function click(title: string) {
    const item = Array.from(container.querySelectorAll('button')).find(
      (element) => element.textContent?.trim() === title,
    )
    if (!item) throw new Error(`No item ${title}`)
    item.click()
  }

  beforeEach(() => {
    container = document.createElement('div')
  })

  afterEach(() => {
    app?.unmount()
    app = undefined
  })

  it('emits select for another interval', () => {
    const state = mountSelector('default')
    click('Last day')
    expect(state.modelValue).toEqual(preset)
    expect(state.selected).toEqual([preset])
  })

  it('emits select when the selected interval is selected again', () => {
    const state = mountSelector(preset)
    click('Last day')
    click(en.common.default)
    click(en.common.default)
    expect(state.selected).toEqual([preset, 'default', 'default'])
  })

  it('marks the selected interval as current', async () => {
    mountSelector(preset)
    await nextTick()
    const current = container.querySelector('[aria-current="true"]')
    expect(current?.textContent?.trim()).toBe('Last day')
  })
})
