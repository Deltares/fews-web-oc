import { describe, expect, test } from 'vite-plus/test'
import { effectScope, nextTick, ref } from 'vue'
import { useMainNavigation } from '@/layouts/useMainNavigation'
import type { NavigationMode } from '@/layouts/navigationMode'

function setup(
  initialWidth = 1366,
  initialMode: NavigationMode = 'full',
  canHover = true,
) {
  const mode = ref(initialMode)
  const width = ref(initialWidth)
  const panel = ref(false)
  const navigation = effectScope(true).run(() =>
    useMainNavigation({ mode, width, sidePanelOpen: panel, canHover }),
  )!
  const setPanel = async (open: boolean) => {
    panel.value = open
    await nextTick()
  }
  return { mode, width, setPanel, ...navigationState(navigation) }
}

function navigationState(navigation: ReturnType<typeof useMainNavigation>) {
  return {
    toggle: navigation.toggle,
    open: navigation.open,
    state: () => ({
      mode: navigation.mode.value,
      open: navigation.open.value,
      expanded: navigation.expanded.value,
    }),
  }
}

const full = { mode: 'full', open: true, expanded: true }
const rail = { mode: 'rail', open: true, expanded: false }
const closed = { mode: 'full', open: false, expanded: false }

describe('useMainNavigation', () => {
  test.each([1280, 1366, 1535])('collapses next to a panel, %i', async (px) => {
    const { state, setPanel } = setup(px)
    expect(state()).toEqual(full)
    await setPanel(true)
    expect(state()).toEqual(rail)
    await setPanel(false)
    expect(state()).toEqual(full)
  })

  test('nothing changes from 1536px', async () => {
    const { state, setPanel } = setup(1536)
    await setPanel(true)
    expect(state()).toEqual(full)
  })

  test('the user can open it until the panel closes', async () => {
    const { state, setPanel, toggle } = setup()
    await setPanel(true)
    toggle()
    expect(state()).toEqual(full)
    toggle()
    expect(state()).toEqual(rail)
    toggle()
    await setPanel(false)
    expect(state()).toEqual(full)
    await setPanel(true)
    expect(state()).toEqual(rail)
  })

  test('a navigation that the user closed stays closed', async () => {
    const { state, setPanel, toggle } = setup()
    toggle()
    expect(state()).toEqual(closed)
    await setPanel(true)
    expect(state().open).toBe(false)
    toggle()
    expect(state()).toEqual(full)
    await setPanel(false)
    expect(state()).toEqual(closed)
  })

  test.each(['rail', 'hidden'] as const)('leaves %s alone', async (mode) => {
    const { state, setPanel, toggle } = setup(1100, mode)
    const before = state()
    await setPanel(true)
    expect(state()).toEqual(before)
    toggle()
    expect(state().open).toBe(!before.open)
  })

  test.each([1280, 1366, 1535])('closes on touch, %i', async (px) => {
    const { state, setPanel, toggle } = setup(px, 'full', false)
    expect(state()).toEqual(full)
    await setPanel(true)
    expect(state()).toMatchObject({ open: false, expanded: false })
    toggle()
    expect(state()).toEqual(full)
    toggle()
    expect(state()).toMatchObject({ open: false, expanded: false })
    await setPanel(false)
    expect(state()).toEqual(full)
  })

  test('on touch a navigation that the user closed stays closed', async () => {
    const { state, setPanel, toggle } = setup(1366, 'full', false)
    toggle()
    await setPanel(true)
    toggle()
    expect(state()).toEqual(full)
    await setPanel(false)
    expect(state()).toEqual(closed)
  })

  test('on touch nothing changes from 1536px', async () => {
    const { state, setPanel } = setup(1536, 'full', false)
    await setPanel(true)
    expect(state()).toEqual(full)
  })

  test('collapses when the window becomes a laptop size', async () => {
    const { state, setPanel, width } = setup(1920)
    await setPanel(true)
    width.value = 1400
    expect(state()).toEqual(rail)
    width.value = 1920
    expect(state()).toEqual(full)
  })
})
