// @vitest-environment jsdom
import { effectScope, nextTick } from 'vue'
import { beforeEach, describe, expect, it } from 'vite-plus/test'
import { chosenTime, useDisplayTime } from '.'

const hour = (hour: number) => new Date(Date.UTC(2026, 11, 28, hour))

describe('releaseTime', () => {
  beforeEach(() => (chosenTime.value = undefined))
  const open = () => effectScope().run(() => useDisplayTime(true))!

  it('follows again when a run had stopped that', () => {
    const time = open()
    time.holdTime()
    expect(time.doFollowNow.value).toBe(false)
    time.releaseTime()
    expect(time.doFollowNow.value).toBe(true)
  })

  it('leaves the following off that the user had switched off', () => {
    const time = open()
    time.doFollowNow.value = false
    time.holdTime()
    time.releaseTime()
    expect(time.doFollowNow.value).toBe(false)
  })

  it('keeps a time that the user chose since', () => {
    const time = open()
    time.holdTime()
    time.selectedDate.value = hour(5)
    time.chooseTime()
    time.releaseTime()
    expect(time.doFollowNow.value).toBe(false)
    expect(time.selectedDate.value).toEqual(hour(5))
  })

  it('does not undo a later stop of the user', async () => {
    const time = open()
    time.holdTime()
    await nextTick()
    time.doFollowNow.value = true
    await nextTick()
    time.doFollowNow.value = false
    time.releaseTime()
    expect(time.doFollowNow.value).toBe(false)
  })
})
