// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import ReactiveIframe from '@/components/products/ReactiveIframe.vue'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ReactiveIframe', () => {
  test('uses a sensible default title and supports a custom title prop', async () => {
    const title = ref<string | undefined>(undefined)
    const root = document.body.appendChild(document.createElement('div'))
    const app = createApp({
      render: () =>
        h(ReactiveIframe, { src: 'blob:report-1', title: title.value }),
    })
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

    // Wide report: sets minWidth so parent container can scroll horizontally
    globalThis.dispatchEvent(
      new MessageEvent('message', {
        source: fakeOwnWindow,
        origin: globalThis.location.origin,
        data: {
          type: 'reactive-iframe-resize',
          height: 1400,
          contentWidth: 1620,
          viewportWidth: 800,
        },
      }),
    )
    expect(iframe.style.height).toBe('1400px')
    expect(iframe.style.minWidth).toBe('1620px')

    // Content that follows the width of the frame does not widen it for ever
    for (let width = 1630; width < 1730; width += 10) {
      globalThis.dispatchEvent(
        new MessageEvent('message', {
          source: fakeOwnWindow,
          origin: globalThis.location.origin,
          data: {
            type: 'reactive-iframe-resize',
            height: 1400,
            contentWidth: width,
            viewportWidth: width - 10,
          },
        }),
      )
    }
    expect(iframe.style.minWidth).toBe('1660px')

    // Changing src clears inline sizing for the next report
    src.value = 'blob:report-2'
    await nextTick()
    expect(iframe.style.height).toBe('')
    expect(iframe.style.minWidth).toBe('')

    app.unmount()
    root.remove()
  })

  test('revokes helper blob URLs on unmount', () => {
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
    app.mount(root)

    const iframe = root.querySelector('iframe')!
    const fakeHead = document.createElement('head')
    Object.defineProperty(iframe, 'contentDocument', {
      value: { head: fakeHead },
      configurable: true,
    })
    iframe.dispatchEvent(new Event('load'))

    expect(created).toHaveLength(2)
    app.unmount()
    expect(revokeSpy).toHaveBeenCalledWith('blob:helper-1')
    expect(revokeSpy).toHaveBeenCalledWith('blob:helper-2')
    root.remove()
  })
})
