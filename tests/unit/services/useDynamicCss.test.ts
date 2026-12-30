// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vite-plus/test'
import { createApp, nextTick, ref } from 'vue'
import { useDynamicCss } from '@/services/useDynamicCss'

let unmount = () => {}

function setUp(initialUrl: string) {
  const url = ref(initialUrl)
  let css!: ReturnType<typeof useDynamicCss>
  const app = createApp({
    setup() {
      css = useDynamicCss(url)
      return () => null
    },
  })
  app.mount(document.createElement('div'))
  unmount = () => app.unmount()
  return { url, css }
}

const links = () => [...document.head.querySelectorAll<HTMLLinkElement>('link')]
const answer = (type: 'load' | 'error', link = links()[0]) =>
  link.dispatchEvent(new Event(type))

/** Gives the link a sheet with these rules, or one that can't be read */
function setSheet(rules: unknown[] | 'unreadable') {
  Object.defineProperty(links()[0], 'sheet', {
    value: {
      get cssRules() {
        if (rules === 'unreadable') throw new Error('SecurityError')
        return rules
      },
    },
  })
}

afterEach(() => {
  unmount()
  unmount = () => {}
})

describe('useDynamicCss', () => {
  it('tells whether the style sheet is there', () => {
    const { css } = setUp('one.css')
    expect(css.hasLoadedCss.value).toBe(false)
    expect(css.hasFailedCss.value).toBe(false)
    answer('load')
    expect(css.hasLoadedCss.value).toBe(true)
    expect(css.hasFailedCss.value).toBe(false)
  })

  it('tells that it failed, until another try succeeds', () => {
    const { css } = setUp('one.css')
    answer('error')
    expect(css.hasFailedCss.value).toBe(true)

    const failed = links()[0]
    css.retry()
    // Asked again, with what is shown without it still there
    expect(links()).toHaveLength(1)
    expect(links()[0]).not.toBe(failed)
    expect(css.isRetrying.value).toBe(true)
    expect(css.hasFailedCss.value).toBe(true)

    answer('load')
    expect(css.isRetrying.value).toBe(false)
    expect(css.hasFailedCss.value).toBe(false)
    expect(css.hasLoadedCss.value).toBe(true)
  })

  it('has failed with a sheet without rules', () => {
    const { css } = setUp('one.css')
    setSheet([])
    answer('load')
    expect(css.hasFailedCss.value).toBe(true)
    expect(css.hasLoadedCss.value).toBe(false)
  })

  it('says that a sheet cannot be read, which may be rejected', () => {
    const { css } = setUp('one.css')
    setSheet('unreadable')
    answer('load')
    expect(css.hasLoadedCss.value).toBe(true)
    expect(css.isUnread.value).toBe(true)

    css.reject()
    expect(css.hasLoadedCss.value).toBe(false)
    expect(css.hasFailedCss.value).toBe(true)
    css.retry()
    expect(css.isUnread.value).toBe(false)
  })

  it('takes no answer of a style sheet that was removed', async () => {
    const { url, css } = setUp('one.css')
    const [first] = links()
    url.value = 'two.css'
    await nextTick()
    expect(links().map((link) => link.getAttribute('href'))).toEqual([
      'two.css',
    ])
    answer('load', first)
    expect(css.hasLoadedCss.value).toBe(false)
    answer('error', first)
    expect(css.hasFailedCss.value).toBe(false)
  })

  it('keeps the link when the same address is given another way', async () => {
    const { url, css } = setUp('one.css')
    const [first] = links()
    answer('load')
    url.value = new URL('one.css', document.baseURI).href
    await nextTick()
    expect(links()[0]).toBe(first)
    expect(css.hasLoadedCss.value).toBe(true)
  })

  it('removes the style sheet with the component', () => {
    setUp('one.css')
    unmount()
    unmount = () => {}
    expect(links()).toHaveLength(0)
  })
})
