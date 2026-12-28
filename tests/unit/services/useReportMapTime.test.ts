// @vitest-environment jsdom
import { createApp, nextTick, ref, shallowRef } from 'vue'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import { systemTimeAuthority } from '@/services/system-time'
import { useReportMapTime } from '@/services/useReportMapTime'

const at = (time: string) => new Date(`2026-12-25T${time}:00.000Z`)
const hourly = () => ['02:00', '03:00', '04:00'].map(at)

describe('useReportMapTime', () => {
  let unmount = () => {}

  afterEach(() => unmount())

  function setup(options: { times?: Date[]; reportTime?: Date }) {
    const times = shallowRef(options.times)
    const reportTime = shallowRef(options.reportTime)
    const selectedDate = ref<Date>()
    const doFollowNow = ref(true)
    const app = createApp({
      setup() {
        useReportMapTime({
          times,
          reportTime,
          selectedDate,
          doFollowNow,
        })
        return () => null
      },
    })
    app.mount(document.createElement('div'))
    unmount = () => app.unmount()
    return { times, reportTime, selectedDate, doFollowNow }
  }

  it('starts at the time of the report and does not follow the current time', () => {
    const { selectedDate, doFollowNow } = setup({
      times: hourly(),
      reportTime: at('03:00'),
    })
    expect(selectedDate.value).toEqual(at('03:00'))
    expect(doFollowNow.value).toBe(false)
  })

  it('takes the nearest time of a layer that loads later', async () => {
    const { times, selectedDate } = setup({ reportTime: at('03:20') })
    expect(selectedDate.value).toBeUndefined()
    times.value = hourly()
    await nextTick()
    expect(selectedDate.value).toEqual(at('03:00'))
  })

  it('goes to a nearer time when the layer gets one', async () => {
    const { times, selectedDate } = setup({
      times: hourly(),
      reportTime: at('03:20'),
    })
    times.value = [...hourly(), at('03:20')].sort((a, b) => +a - +b)
    await nextTick()
    expect(selectedDate.value).toEqual(at('03:20'))
  })

  it('keeps the time that the user chooses when the times change', async () => {
    const { times, selectedDate } = setup({
      times: hourly(),
      reportTime: at('03:00'),
    })
    selectedDate.value = at('04:00')
    times.value = hourly()
    await nextTick()
    expect(selectedDate.value).toEqual(at('04:00'))

    // Also when that is the first time again
    selectedDate.value = at('03:00')
    times.value = hourly()
    await nextTick()
    expect(selectedDate.value).toEqual(at('03:00'))
  })

  it('leaves the time alone while the user follows the current time', async () => {
    const { times, selectedDate, doFollowNow } = setup({
      times: hourly(),
      reportTime: at('02:00'),
    })
    doFollowNow.value = true
    selectedDate.value = at('04:00')
    times.value = [at('02:00'), at('03:00')]
    await nextTick()
    expect(selectedDate.value).toEqual(at('04:00'))
  })

  it('starts near the current time for a report without a time', () => {
    const now = systemTimeAuthority.now().getTime()
    const times = [now - 7_200_000, now - 60_000, now + 7_200_000].map(
      (time) => new Date(time),
    )
    expect(setup({ times }).selectedDate.value).toEqual(times[1])
  })
})
