// @vitest-environment jsdom
import { computed, effectScope, nextTick, ref } from 'vue'
import { afterEach, expect, it, vi } from 'vite-plus/test'
import { usePageAnnouncement } from './index'

const announce = vi.hoisted(() => vi.fn())
vi.mock('@ui-sdk/core', () => ({ announce, prepareAnnouncements: vi.fn() }))

const name = ref<string>()
const key = ref<string>()
let scope = effectScope()

afterEach(() => {
  scope.stop()
  announce.mockReset()
})

function start(isEmbedded = false) {
  name.value = undefined
  key.value = undefined
  scope = effectScope()
  scope.run(() =>
    usePageAnnouncement(
      { name: computed(() => name.value), key: computed(() => key.value) },
      isEmbedded,
    ),
  )
}

async function show(newName?: string, newKey = newName) {
  name.value = newName
  key.value = newKey
  await nextTick()
}

it('says each next page once, and not the first', async () => {
  start()
  await show('Inland – Map')
  await show('Weir, Inland – Map', 'Inland – Map')
  expect(announce).not.toHaveBeenCalled()

  // Between the two the names are not known
  await show(undefined)
  await show('Inland – Charts')
  await show(undefined)
  await show('Inland – Charts')
  expect(announce.mock.calls.map(([text]) => text)).toEqual(['Inland – Charts'])
})

it('says nothing in an embedded page', async () => {
  start(true)
  await show('Inland – Map')
  await show('Inland – Charts')
  expect(announce).not.toHaveBeenCalled()
})
