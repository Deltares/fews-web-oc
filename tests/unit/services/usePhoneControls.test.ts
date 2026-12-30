// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { ref } from 'vue'
import { isPhoneScreen, usePhoneControls } from '@/services/usePhoneControls'
import { useUserSettingsStore } from '@/stores/userSettings'

const screen = vi.hoisted(() => ({ width: 390 }))
vi.mock('vue-router', () => ({ useRoute: () => ({ query: {} }) }))
vi.mock('@/services/useBreakpoints', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useBreakpoints: () => ({
    width: ref(screen.width),
    isLow: ref(false),
    coarsePointer: ref(true),
  }),
}))

describe('isPhoneScreen', () => {
  it.each([
    ['a phone', 390, false, true, true],
    ['a phone on its side', 932, true, true, true],
    ['a narrow window on a desktop', 500, false, false, true],
    ['a low window on a desktop', 900, true, false, false],
    ['a tablet', 820, false, true, false],
    ['a tablet on its side with its keyboard', 1180, true, true, false],
  ])('%s: %d wide, low %s', (_, width, isLow, coarsePointer, expected) => {
    expect(isPhoneScreen({ width, isLow, coarsePointer })).toBe(expected)
  })
})

describe('usePhoneControls', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    screen.width = 390
  })

  it('is one button by default and follows the setting at once', () => {
    const controls = usePhoneControls()
    expect(controls.value).toBe('button')

    const store = useUserSettingsStore()
    const setting = store.get('ui.map.phoneControls')!
    store.add({ ...setting, value: 'row' } as typeof setting)
    expect(controls.value).toBe('row')
  })

  it('is nothing on a larger screen', () => {
    screen.width = 1280
    expect(usePhoneControls().value).toBeUndefined()
  })
})
