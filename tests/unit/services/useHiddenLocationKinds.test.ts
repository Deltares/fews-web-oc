// @vitest-environment jsdom
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'
import type { LocationKind } from '@/lib/map'
import { useHiddenLocationKinds } from '@/services/useHiddenLocationKinds'

const HIDDEN = 'weboc-hidden-location-kinds-v1.0.0'
const KNOWN = 'weboc-known-location-categories-v1.0.0'
const SELECTED = 'weboc-selected-location-categories-v1.0.0'

const kind = (name: string): LocationKind => ({
  id: `kind-${name}`,
  groupName: name,
  geometry: 'points',
})

let scope: EffectScope

const setup = (kinds = ref<LocationKind[]>([kind('gauge'), kind('weir')])) => ({
  kinds,
  hidden: scope.run(() => useHiddenLocationKinds(kinds))!,
})

const store = (key: string, value: unknown) =>
  sessionStorage.setItem(key, JSON.stringify(value))

beforeEach(() => {
  sessionStorage.clear()
  scope = effectScope()
})
afterEach(() => scope.stop())

describe('useHiddenLocationKinds', () => {
  it('starts with all kinds on, and stores nothing until one is off', async () => {
    const { hidden } = setup()
    expect(hidden.value).toEqual([])
    expect(sessionStorage.length).toBe(0)

    hidden.value = ['kind-gauge']
    await nextTick()
    expect(JSON.parse(sessionStorage.getItem(HIDDEN)!)).toEqual(['kind-gauge'])
  })

  it('keeps what is off for a node with other kinds', () => {
    store(HIDDEN, ['kind-gauge'])
    const { hidden, kinds } = setup()
    kinds.value = [kind('pump')]
    expect(hidden.value).toEqual(['kind-gauge'])
  })

  it.each(['not json', '{"a":1}', 'null', '12', '[1,null]'])(
    'shows all kinds when the stored value is %s',
    (value) => {
      for (const key of [HIDDEN, KNOWN, SELECTED]) {
        sessionStorage.setItem(key, value)
      }
      expect(setup().hidden.value).toEqual([])
    },
  )

  it('takes over the former choice once, for the kinds on the map', async () => {
    store(KNOWN, ['gauge-low.svg', 'gauge-undefined', 'pump-undefined'])
    store(SELECTED, [])
    const { hidden, kinds } = setup()
    expect(hidden.value).toEqual(['kind-gauge'])

    kinds.value = [kind('pump')]
    await nextTick()
    expect(hidden.value).toEqual(['kind-gauge', 'kind-pump'])
    expect(sessionStorage.getItem(KNOWN)).toBeNull()
    expect(sessionStorage.getItem(SELECTED)).toBeNull()
  })

  it('has a kind on of which a part was on', () => {
    store(KNOWN, ['gauge-low.svg', 'gauge-undefined'])
    store(SELECTED, ['gauge-low.svg'])
    expect(setup().hidden.value).toEqual([])
  })
})
