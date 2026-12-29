import { PiWebserviceProvider } from '@deltares/fews-pi-requests'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://example.test/rest' },
}))

const getColors = vi.spyOn(PiWebserviceProvider.prototype, 'getColors')
let answer: () => void

beforeEach(() => {
  setActivePinia(createPinia())
  getColors.mockImplementation(
    () =>
      new Promise((resolve) => {
        answer = () =>
          resolve({
            colors: ['red', 'green', 'blue'].map((color) => ({ color })),
          } as never)
      }),
  )
})
afterEach(() => getColors.mockReset())

async function loadedStore() {
  const store = useTaskRunColorsStore()
  answer()
  await vi.waitFor(() => expect(store.colors).toHaveLength(3))
  return store
}

function assign(
  store: ReturnType<typeof useTaskRunColorsStore>,
  ...ids: string[]
) {
  ids.forEach((id) => store.assignColor(id))
  return ids.map((id) => store.getColor(id))
}

it('gives the colour of an unpicked run to the next one', async () => {
  const store = await loadedStore()
  expect(assign(store, 'a', 'b', 'c')).toEqual(['blue', 'green', 'red'])
  store.releaseColor('b')
  expect(store.getColor('b')).toBeUndefined()
  expect(assign(store, 'd')).toEqual(['green'])
  // Those that stay picked keep theirs, also when asked again
  expect(assign(store, 'a', 'c', 'd')).toEqual(['blue', 'red', 'green'])
})

it('uses the colours again in the same order when there are no more', async () => {
  const store = await loadedStore()
  expect(assign(store, 'a', 'b', 'c', 'd', 'e', 'f', 'g')).toEqual([
    'blue',
    'green',
    'red',
    'blue',
    'green',
    'red',
    'blue',
  ])
  // The colour that the fewest runs have goes first
  store.releaseColor('c')
  expect(assign(store, 'h')).toEqual(['red'])
})

it('gives colours to the runs picked before the colours came', async () => {
  const store = useTaskRunColorsStore()
  store.assignColor('a')
  store.assignColor('gone')
  store.assignColor('b')
  store.releaseColor('gone')
  expect(store.getColor('a')).toBeUndefined()

  answer()
  await vi.waitFor(() => expect(store.getColor('a')).toBe('blue'))
  expect(store.getColor('b')).toBe('green')
  expect(store.getColor('gone')).toBeUndefined()
})

it('starts again after all colours are cleared', async () => {
  const store = await loadedStore()
  assign(store, 'a', 'b')
  store.clearColors()
  expect(assign(store, 'c')).toEqual(['blue'])
})
