// @vitest-environment jsdom
import { createPinia } from 'pinia'
import { afterEach, beforeAll, expect, test, vi } from 'vite-plus/test'
import { createApp, h, ref } from 'vue'
import ProductViewer from '@/components/products/ProductViewer.vue'
import { i18n, loadLocale } from '@/plugins/i18n'

vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://fews.test/' },
}))
vi.mock('@/services/useLogDisplay', () => ({
  useLogDisplay: () => ({ logDisplay: ref() }),
}))
vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => async (request: Request) => request,
}))
// Shows what the editor gets, before the editor itself drops anything
vi.mock('@/components/reports/EditReport.vue', () => ({
  default: {
    props: ['modelValue'],
    render(this: { modelValue: string }) {
      return h('pre', this.modelValue)
    },
  },
}))

beforeAll(() => loadLocale('en-GB'))

let unmount = () => {}
afterEach(() => {
  unmount()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const unsafe =
  '<p onclick="run()">Level</p><script>run()</script><a href="javascript:run()">Map</a>'

test.each([
  ['the server', ['a.html'], {}],
  ['this browser', ['a.html', unsafe, ''], { 'fews:local': 'true' }],
])(
  'the editor gets no scripts of a report from %s',
  async (_, relativePathProducts, attributes) => {
    vi.stubGlobal('fetch', async () => new Response(unsafe))
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:product')
    const product = { key: 'a', relativePathProducts, attributes } as never
    const root = document.body.appendChild(document.createElement('div'))
    const app = createApp(() =>
      h(ProductViewer, {
        product,
        editPermissions: true,
        refresh: vi.fn(),
        addSaved: vi.fn(),
      }),
    )
    app.use(i18n)
    app.use(createPinia())
    app.mount(root)
    unmount = () => {
      app.unmount()
      root.remove()
    }
    const editButton = () =>
      [...root.querySelectorAll('button')].find(
        (button) => button.textContent?.trim() === 'edit',
      )
    await vi.waitFor(() => expect(editButton()).toBeDefined())
    editButton()!.click()
    await vi.waitFor(() => expect(root.querySelector('pre')).not.toBeNull())

    const html = root.querySelector('pre')!.textContent
    expect(html).toContain('Level')
    expect(html).not.toContain('run()')
  },
)
