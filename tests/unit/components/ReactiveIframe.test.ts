// @vitest-environment jsdom
import {
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
  vi,
} from 'vite-plus/test'
import { createApp, h, nextTick, ref } from 'vue'
import ReactiveIframe from '@/components/products/ReactiveIframe.vue'
import { i18n, loadLocale } from '@/plugins/i18n'

beforeAll(() => loadLocale('en-GB'))

afterEach(() => {
  vi.restoreAllMocks()
})

/** A frame with its own window, and the resize messages of that window */
function mountFrame(src = ref('blob:report-1')) {
  const root = document.body.appendChild(document.createElement('div'))
  const app = createApp({
    render: () => h(ReactiveIframe, { src: src.value }),
  })
  app.use(i18n)
  app.mount(root)
  const iframe = root.querySelector('iframe')!
  const ownWindow = {} as Window
  Object.defineProperty(iframe, 'contentWindow', { value: ownWindow })

  return {
    root,
    iframe,
    resize(contentWidth: number, viewportWidth: number) {
      globalThis.dispatchEvent(
        new MessageEvent('message', {
          source: ownWindow,
          origin: globalThis.location.origin,
          data: {
            type: 'reactive-iframe-resize',
            height: 1400,
            contentWidth,
            viewportWidth,
          },
        }),
      )
    },
    unmount() {
      app.unmount()
      root.remove()
    },
  }
}

describe('ReactiveIframe', () => {
  test('uses a sensible default title and supports a custom title prop', async () => {
    const title = ref<string | undefined>(undefined)
    const root = document.body.appendChild(document.createElement('div'))
    const app = createApp({
      render: () =>
        h(ReactiveIframe, { src: 'blob:report-1', title: title.value }),
    })
    app.use(i18n)
    app.mount(root)

    const iframe = root.querySelector('iframe')!
    expect(iframe.title).toBe('Product Viewer')

    title.value = 'Basin overview — 24 Dec 2026, 01:00 CET'
    await nextTick()
    expect(iframe.title).toBe('Basin overview — 24 Dec 2026, 01:00 CET')

    app.unmount()
    root.remove()
  })

  test('accepts resize messages only from its own frame and only widens overflowing content', async () => {
    const src = ref('blob:report-1')
    const root = document.body.appendChild(document.createElement('div'))
    const app = createApp({
      render: () => h(ReactiveIframe, { src: src.value }),
    })
    app.use(i18n)
    app.mount(root)

    const iframe = root.querySelector('iframe')!
    const fakeOwnWindow = {} as Window
    const otherWindow = {} as Window
    Object.defineProperty(iframe, 'contentWindow', {
      value: fakeOwnWindow,
      configurable: true,
    })

    // Message from another window is ignored
    globalThis.dispatchEvent(
      new MessageEvent('message', {
        source: otherWindow,
        origin: globalThis.location.origin,
        data: {
          type: 'reactive-iframe-resize',
          height: 999,
          contentWidth: 2000,
          viewportWidth: 800,
        },
      }),
    )
    expect(iframe.style.height).toBe('')
    expect(iframe.style.minWidth).toBe('')

    // Message from own frame with wrong origin is ignored
    globalThis.dispatchEvent(
      new MessageEvent('message', {
        source: fakeOwnWindow,
        origin: 'https://untrusted.example',
        data: {
          type: 'reactive-iframe-resize',
          height: 999,
          contentWidth: 2000,
          viewportWidth: 800,
        },
      }),
    )
    expect(iframe.style.height).toBe('')

    // Normal report: sets height without pinning width or minWidth
    globalThis.dispatchEvent(
      new MessageEvent('message', {
        source: fakeOwnWindow,
        origin: globalThis.location.origin,
        data: {
          type: 'reactive-iframe-resize',
          height: 1200,
          contentWidth: 800,
          viewportWidth: 800,
        },
      }),
    )
    expect(iframe.style.height).toBe('1200px')
    expect(iframe.style.width).toBe('')
    expect(iframe.style.minWidth).toBe('')

    app.unmount()
    root.remove()
  })

  test('widens for overflowing content and undoes it for content sized to the frame', () => {
    const { iframe, resize, unmount } = mountFrame()

    resize(1620, 800)
    expect(iframe.style.minWidth).toBe('1620px')
    // Sent before the frame had its new width
    resize(1620, 800)
    expect(iframe.style.minWidth).toBe('1620px')
    // 100vw plus 10px: still 10px too wide after widening by the same amount
    resize(1640, 1620)
    expect(iframe.style.minWidth).toBe('1620px')
    unmount()

    const sized = mountFrame()
    sized.resize(820, 800)
    sized.resize(840, 820)
    expect(sized.iframe.style.minWidth).toBe('')
    sized.resize(820, 800)
    expect(sized.iframe.style.minWidth).toBe('')
    sized.unmount()
  })

  test('ignores the previous document after the source changed', async () => {
    const src = ref('blob:report-1')
    const { root, iframe, resize, unmount } = mountFrame(src)
    resize(1620, 800)

    src.value = 'blob:report-2'
    await nextTick()
    const next = root.querySelector('iframe')!
    expect(next).not.toBe(iframe)
    Object.defineProperty(next, 'contentWindow', { value: {} as Window })

    // The old document reports once more, from its own window
    resize(1620, 800)
    expect(next.style.minWidth).toBe('')
    unmount()
  })

  test('revokes the helper blob URL on unmount', () => {
    const created: string[] = []
    vi.spyOn(globalThis.URL, 'createObjectURL').mockImplementation(() => {
      const url = `blob:helper-${created.length + 1}`
      created.push(url)
      return url
    })
    const revokeSpy = vi
      .spyOn(globalThis.URL, 'revokeObjectURL')
      .mockImplementation(() => {})

    const root = document.body.appendChild(document.createElement('div'))
    const app = createApp({
      render: () => h(ReactiveIframe, { src: 'blob:report-1' }),
    })
    app.use(i18n)
    app.mount(root)

    const iframe = root.querySelector('iframe')!
    Object.defineProperty(iframe, 'contentDocument', {
      value: document.implementation.createHTMLDocument(),
      configurable: true,
    })
    iframe.dispatchEvent(new Event('load'))

    expect(created).toHaveLength(1)
    app.unmount()
    expect(revokeSpy).toHaveBeenCalledWith('blob:helper-1')
    root.remove()
  })
})
