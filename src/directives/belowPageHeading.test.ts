// @vitest-environment jsdom
import { createApp, h, nextTick, ref, withDirectives } from 'vue'
import { expect, it } from 'vite-plus/test'
import { vBelowPageHeading } from './belowPageHeading'

it('makes the first heading of HTML one below that of the page', async () => {
  const html = ref('<h1>Manual</h1><h2>Maps</h2>')
  const root = document.createElement('div')
  const app = createApp({
    render: () =>
      withDirectives(h('div', { innerHTML: html.value }), [
        [vBelowPageHeading],
      ]),
  })
  app.mount(root)
  const levels = () =>
    [...root.querySelectorAll('h1, h2')].map((heading) => [
      heading.tagName,
      heading.getAttribute('aria-level'),
    ])
  expect(levels()).toEqual([
    ['H1', '2'],
    ['H2', null],
  ])

  html.value = '<h1 aria-level="3">Other</h1><h1>Next</h1>'
  await nextTick()
  expect(levels()).toEqual([
    ['H1', '3'],
    ['H1', '2'],
  ])
  app.unmount()
})
