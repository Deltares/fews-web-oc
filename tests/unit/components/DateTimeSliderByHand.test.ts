// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { type App, createApp, defineComponent, h, nextTick, ref } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import DateTimeSlider from '@/components/general/DateTimeSlider.vue'
import { i18n } from '@/plugins/i18n'
import { dateChangesByHand } from '@/services/useSelectedDate/dateChangesByHand'

// Moves the slider to the last date
vi.mock('@/components/ui/field/UiSlider.vue', () => ({
  default: defineComponent({
    emits: ['update:modelValue'],
    setup: (_, { emit }) => {
      return () =>
        h('button', {
          onClick: () => emit('update:modelValue', 4),
        })
    },
  }),
}))

const dates = [0, 1, 2, 3, 4].map(
  (hour) => new Date(Date.UTC(2026, 0, 1, hour)),
)

describe('changes of the date by hand', () => {
  let app: App
  let container: HTMLElement
  const selected = ref<Date>()
  let before: number

  function mount(doFollowNow = false) {
    selected.value = dates[2]
    app = createApp({
      setup: () => {
        const follow = ref(doFollowNow)
        return () =>
          h(DateTimeSlider, {
            dates,
            now: dates[3],
            selectedDate: selected.value,
            'onUpdate:selectedDate': (date: Date) => (selected.value = date),
            doFollowNow: follow.value,
            'onUpdate:doFollowNow': (value: boolean) => (follow.value = value),
          })
      },
    })
    app.use(i18n)
    // For the single key shortcuts setting
    app.use(createPinia())
    app.use(
      createRouter({
        history: createMemoryHistory(),
        routes: [{ path: '/', component: { render: () => null } }],
      }),
    )
    app.mount(container)
  }

  async function click(label: string) {
    const button = container.querySelector<HTMLElement>(
      `button[aria-label="${label}"]`,
    )
    expect(button, label).not.toBeNull()
    button!.click()
    await nextTick()
    await nextTick()
  }

  const count = () => dateChangesByHand.value - before
  const { t } = i18n.global

  beforeEach(() => {
    vi.useFakeTimers()
    container = document.createElement('div')
    document.body.appendChild(container)
    before = dateChangesByHand.value
  })

  afterEach(() => {
    app.unmount()
    container.remove()
    vi.useRealTimers()
  })

  it('counts the step buttons and the slider', async () => {
    mount()
    await nextTick()
    await click(t('timeControl.nextStep'))
    expect(selected.value).toEqual(dates[3])
    expect(count()).toBe(1)
    await click(t('timeControl.previousStep'))
    expect(selected.value).toEqual(dates[2])
    expect(count()).toBe(2)
    await click(t('timeControl.selectedTime'))
    expect(selected.value).toEqual(dates[4])
    expect(count()).toBe(3)
    // There is no next date
    await click(t('timeControl.nextStep'))
    expect(count()).toBe(3)
  })

  it('does not count the steps of an animation', async () => {
    mount()
    await nextTick()
    await click(t('timeControl.play'))
    await vi.advanceTimersByTimeAsync(1000)
    expect(selected.value).toEqual(dates[4])
    expect(count()).toBe(0)
  })

  it('does not count following the time', async () => {
    mount()
    await nextTick()
    await click(t('timeControl.followSpecifiedTime'))
    expect(selected.value).toEqual(dates[3])
    expect(count()).toBe(0)
  })
})
