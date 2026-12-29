// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { usePlaceOfPart } from '@/components/general/windowBar'

const toolbar = document.createElement('div')
const target = ref<HTMLElement | null>(null)
const isShown = ref(true)
let app: ReturnType<typeof createApp> | undefined

const Content = defineComponent({
  setup() {
    const home = ref<HTMLElement | null>(null)
    const part = ref<HTMLElement | null>(null)
    usePlaceOfPart(part, home, target)
    return () =>
      h('div', { ref: home, id: 'home' }, [
        h('div', { ref: part, id: 'part' }, [
          h('input'),
          isShown.value ? h('span') : undefined,
        ]),
      ])
  },
})

function mount() {
  const root = document.createElement('div')
  document.body.append(toolbar, root)
  app = createApp(Content)
  app.mount(root)
}

afterEach(() => {
  app?.unmount()
  document.body.innerHTML = ''
  toolbar.innerHTML = ''
  target.value = null
  isShown.value = true
  delete (Element.prototype as { moveBefore?: unknown }).moveBefore
})

describe('usePlaceOfPart', () => {
  it('moves the same element and keeps the focus in it', async () => {
    mount()
    const input = document.querySelector('input')!
    input.focus()

    target.value = toolbar
    await nextTick()
    expect(toolbar.querySelector('input')).toBe(input)
    expect(document.activeElement).toBe(input)

    target.value = null
    await nextTick()
    expect(document.querySelector('#home > #part > input')).toBe(input)
    expect(document.activeElement).toBe(input)
  })

  it('leaves the focus where it is when that is elsewhere', async () => {
    mount()
    const button = document.body.appendChild(document.createElement('button'))
    button.focus()
    target.value = toolbar
    await nextTick()
    expect(document.activeElement).toBe(button)
  })

  it('moves without taking the element away where the browser can', async () => {
    const moveBefore = vi.fn(function (this: Element, node: Node) {
      this.append(node)
    })
    Object.assign(Element.prototype, { moveBefore })
    mount()
    target.value = toolbar
    await nextTick()
    expect(moveBefore).toHaveBeenCalledOnce()
    expect(toolbar.querySelector('#part')).not.toBeNull()
  })

  it('can change and go while it is in the other place', async () => {
    mount()
    target.value = toolbar
    await nextTick()
    isShown.value = false
    await nextTick()
    expect(toolbar.querySelector('span')).toBeNull()

    app!.unmount()
    app = undefined
    expect(toolbar.children).toHaveLength(0)
  })
})
