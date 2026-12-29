// @vitest-environment jsdom
import type { SsdGetCapabilitiesResponse } from '@deltares/fews-ssd-requests'
import { createPinia, setActivePinia } from 'pinia'
import { expect, it, vi } from 'vite-plus/test'
import { createApp, nextTick, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useSsdPanelTitlesStore } from '@/stores/ssdPanelTitles'
import SchematicStatusDisplayView from '@/views/SchematicStatusDisplayView.vue'

const capabilities = ref<SsdGetCapabilitiesResponse>()
vi.mock('@/services/useSsd/index.ts', () => ({
  useSsdCapabilities: () => ({ capabilities }),
}))
vi.mock('@/components/ssd/SchematicStatusDisplay.vue', () => ({
  default: { render: () => null },
}))

it('gives the titles of its panels to the title of the page', async () => {
  const pinia = createPinia()
  setActivePinia(pinia)
  const app = createApp(SchematicStatusDisplayView, {
    groupId: 'group',
    panelId: 'inland',
  })
  app.use(pinia)
  app.use(createRouter({ history: createMemoryHistory(), routes: [] }))
  app.mount(document.createElement('div'))
  const { byId } = useSsdPanelTitlesStore()
  expect(byId('inland')).toBeUndefined()

  capabilities.value = {
    displayGroups: [
      {
        name: 'group',
        title: 'Group',
        displayPanels: [
          { name: 'inland', title: 'Inland levels' },
          { name: 'coast' },
        ],
      },
    ],
  } as SsdGetCapabilitiesResponse
  await nextTick()
  expect(byId('inland')).toBe('Inland levels')
  expect(byId('coast')).toBe('')
  app.unmount()
})
