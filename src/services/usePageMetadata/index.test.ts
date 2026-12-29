// @vitest-environment jsdom
import type { WebOcGeneralConfig } from '@deltares/fews-pi-requests'
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { usePageMetadata } from './index'
import { setBranding } from '@/services/useBranding'

vi.mock('@/lib/fews-config', () => ({
  getResourcesStaticUrl: (resource: string) =>
    `https://example.test/resources/static/${resource}`,
}))

describe('usePageMetadata', () => {
  let scope: EffectScope

  beforeEach(() => {
    scope = effectScope()
    document.title = 'Delft-FEWS WebOC'
    document.head.insertAdjacentHTML(
      'beforeend',
      '<link rel="icon" href="/images/favicon.ico">',
    )
  })

  afterEach(() => {
    scope.stop()
    setBranding(undefined)
    document.querySelector("link[rel='icon']")?.remove()
  })

  it('uses the branding title and favicon over the FEWS config', async () => {
    setBranding({ appName: 'Acme', favicon: 'branding/favicon.svg' })
    const general = ref<WebOcGeneralConfig>({
      title: 'Configured title',
      icons: { favicon: 'configured.svg' },
    })
    scope.run(() => usePageMetadata(general))

    expect(document.title).toBe('Acme')
    expect(
      document.querySelector("link[rel='icon']")?.getAttribute('href'),
    ).toBe('https://example.test/resources/static/branding/favicon.svg')

    general.value = { title: 'Other' }
    await nextTick()
    expect(document.title).toBe('Acme')
  })

  it('applies metadata that was loaded before the watchers start', () => {
    scope.run(() =>
      usePageMetadata({
        title: 'Configured title',
        icons: { favicon: 'configured.svg' },
      }),
    )

    expect(document.title).toBe('Configured title')
    expect(
      document.querySelector("link[rel='icon']")?.getAttribute('href'),
    ).toBe('https://example.test/resources/static/configured.svg')
  })

  it('has the default name and favicon when metadata is not configured', () => {
    scope.run(() => usePageMetadata({}))

    expect(document.title).toBe('Delft-FEWS Web OC')
    expect(
      document.querySelector("link[rel='icon']")?.getAttribute('href'),
    ).toBe('/images/favicon.ico')
  })

  it('updates metadata when configuration arrives or changes', async () => {
    const general = ref<WebOcGeneralConfig>({})
    scope.run(() => usePageMetadata(general))

    general.value = { title: 'First', icons: { favicon: 'first.svg' } }
    await nextTick()
    expect(document.title).toBe('First')
    expect(
      document.querySelector("link[rel='icon']")?.getAttribute('href'),
    ).toBe('https://example.test/resources/static/first.svg')

    general.value = { title: 'Second', icons: { favicon: 'second.svg' } }
    await nextTick()
    expect(document.title).toBe('Second')
    expect(
      document.querySelector("link[rel='icon']")?.getAttribute('href'),
    ).toBe('https://example.test/resources/static/second.svg')

    general.value = {}
    await nextTick()
    expect(document.title).toBe('Delft-FEWS Web OC')
    expect(
      document.querySelector("link[rel='icon']")?.getAttribute('href'),
    ).toBe('https://example.test/resources/static/second.svg')
  })

  it('starts the title with the name of the page once it is known', async () => {
    const pageName = ref<string>()
    scope.run(() => usePageMetadata({ title: 'App' }, { pageName }))
    expect(document.title).toBe('App')

    pageName.value = 'Inland – Charts'
    await nextTick()
    expect(document.title).toBe('Inland – Charts – App')

    pageName.value = undefined
    await nextTick()
    expect(document.title).toBe('App')
  })

  it('leaves the title of an embedded page alone', async () => {
    document.title = 'Host page'
    const pageName = ref('Inland – Charts')
    scope.run(() =>
      usePageMetadata({ title: 'App' }, { pageName, isEmbedded: true }),
    )
    pageName.value = 'Coastal – Map'
    await nextTick()

    expect(document.title).toBe('Host page')
  })
})
