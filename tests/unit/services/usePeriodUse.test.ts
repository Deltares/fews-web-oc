// @vitest-environment jsdom
import { describe, expect, it } from 'vite-plus/test'
import {
  createApp,
  defineComponent,
  h,
  KeepAlive,
  nextTick,
  ref,
  type Component,
} from 'vue'
import {
  useHeaderPeriod,
  usePeriodUse,
  type Period,
} from '@/services/usePeriodUse'

const week: Period = [
  new Date('2026-12-22T00:00:00Z'),
  new Date('2026-12-30T00:00:00Z'),
]
const day: Period = [week[0], new Date('2026-12-23T00:00:00Z')]

function mount(component: Component) {
  const app = createApp(component)
  app.mount(document.createElement('div'))
  return app
}

const Display = defineComponent({
  props: { period: Array, isUsed: { type: Boolean, default: true } },
  setup(props) {
    useHeaderPeriod(
      () => props.isUsed,
      () => props.period as Period | undefined,
    )
    return () => null
  },
})

describe('usePeriodUse', () => {
  it('knows the period when all displays have the same', async () => {
    const { isPeriodUsed, displayPeriod } = usePeriodUse()
    const periods = ref<(Period | undefined)[]>([])
    const wrapper = mount(() =>
      periods.value.map((period, key) => h(Display, { key, period })),
    )
    expect(isPeriodUsed.value).toBe(false)
    expect(displayPeriod.value).toBeUndefined()

    // A few seconds is no other period
    periods.value = [week, [week[0], new Date(week[1].getTime() + 5000)]]
    await nextTick()
    expect(isPeriodUsed.value).toBe(true)
    expect(displayPeriod.value).toEqual(week)

    periods.value = [week, day]
    await nextTick()
    expect(displayPeriod.value).toBeUndefined()

    periods.value = [week, undefined]
    await nextTick()
    expect(isPeriodUsed.value).toBe(true)
    expect(displayPeriod.value).toBeUndefined()

    wrapper.unmount()
    expect(isPeriodUsed.value).toBe(false)
  })

  it('counts only a display that is shown and uses it', async () => {
    const { isPeriodUsed } = usePeriodUse()
    const isShown = ref(true)
    const isUsed = ref(false)
    const wrapper = mount(() =>
      h(KeepAlive, () =>
        isShown.value ? h(Display, { isUsed: isUsed.value }) : null,
      ),
    )
    expect(isPeriodUsed.value).toBe(false)
    isUsed.value = true
    await nextTick()
    expect(isPeriodUsed.value).toBe(true)
    isShown.value = false
    await nextTick()
    await nextTick()
    expect(isPeriodUsed.value).toBe(false)
    wrapper.unmount()
  })
})
