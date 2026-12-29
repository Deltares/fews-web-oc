// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'
import { createApp, h, type App } from 'vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { setupUi } from '@/plugins/ui'
import { configManager } from '@/services/application-config'

const webservices = 'https://example.com/FewsWebServices'

describe('UiIcon', () => {
  let app: App | undefined
  let container: HTMLDivElement

  beforeEach(() => {
    setupUi()
    configManager.update({ VITE_FEWS_WEBSERVICES_URL: webservices })
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    app?.unmount()
    app = undefined
    container.remove()
  })

  function mountIcon(props: Record<string, unknown>) {
    app = createApp({ render: () => h(UiIcon, props) })
    app.mount(container)
    const icon = container.querySelector('i')
    if (!icon) throw new Error('No icon rendered')
    return icon
  }

  it('renders an MDI glyph', () => {
    const icon = mountIcon({ name: 'mdi-map-marker' })
    expect(icon.classList).toContain('mdi')
    expect(icon.classList).toContain('mdi-map-marker')
    expect(icon.dataset.icon).toBe('mdi')
    expect(icon.querySelector('img')).toBeNull()
  })

  it.each([
    'mdi-spin',
    'mdi-rotate-90',
    'mdi-flip-h',
    'mdi-dark',
    'mdi-inactive',
    'mdi-36px',
  ])('keeps the MDI modifier %s on the glyph', (modifier) => {
    const icon = mountIcon({ name: `mdi-loading  ${modifier}` })
    expect(icon.classList).toContain('mdi')
    expect(icon.classList).toContain('mdi-loading')
    expect(icon.classList).toContain(modifier)
    expect(icon.dataset.icon).toBe('mdi')
  })

  it('keeps an MDI modifier passed as class', () => {
    const icon = mountIcon({ name: 'mdi-cog', class: 'mdi-spin' })
    expect(icon.classList).toContain('mdi-cog')
    expect(icon.classList).toContain('mdi-spin')
  })

  it('renders a resource icon from the FEWS PI webservice', () => {
    const icon = mountIcon({ name: 'fews:spatial.png' })
    const img = icon.querySelector('img')
    expect(img?.getAttribute('src')).toBe(
      `${webservices}/rest/fewspiservice/v1/resources/icons/spatial.png`,
    )
    expect(img?.getAttribute('alt')).toBe('')
    expect(icon.classList).not.toContain('mdi')
    expect(icon.dataset.icon).toBe('resource')
  })

  it('renders an empty box for unknown names', () => {
    const icon = mountIcon({ name: 'unknown-icon' })
    expect(icon.className).not.toMatch(/\bmdi\b/)
    expect(icon.querySelector('img')).toBeNull()
    expect(icon.dataset.icon).toBe('none')
  })

  it('is decorative by default', () => {
    const icon = mountIcon({ name: 'mdi-information' })
    expect(icon.getAttribute('aria-hidden')).toBe('true')
    expect(icon.hasAttribute('role')).toBe(false)
    expect(icon.hasAttribute('aria-label')).toBe(false)
  })

  it('is an image with a label', () => {
    const icon = mountIcon({ name: 'mdi-information', label: 'Information' })
    expect(icon.getAttribute('role')).toBe('img')
    expect(icon.getAttribute('aria-label')).toBe('Information')
    expect(icon.hasAttribute('aria-hidden')).toBe(false)
  })

  it('sets fixed sizes as the font size', () => {
    expect(mountIcon({ name: 'mdi-close', size: 18 }).style.fontSize).toBe(
      '18px',
    )
  })

  it('maps colours to token classes', () => {
    const icon = mountIcon({ name: 'mdi-alert', color: 'warning' })
    expect(icon.classList).toContain('tw:text-warning-text')
  })
})
