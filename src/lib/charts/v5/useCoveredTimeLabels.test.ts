// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import { useCoveredTimeLabels } from './useCoveredTimeLabels'

let resize: Map<Element, () => void>
let scope: EffectScope

class FakeResizeObserver {
  private readonly targets: Element[] = []
  constructor(private readonly callback: () => void) {}
  observe(element: Element) {
    this.targets.push(element)
    resize.set(element, this.callback)
  }
  unobserve() {}
  disconnect() {
    for (const target of this.targets) resize.delete(target)
  }
}

function elementAt(top: number, height: number) {
  const element = document.createElement('div')
  const setHeight = (value: number) => {
    element.getBoundingClientRect = () => new DOMRect(0, top, 50, value)
  }
  setHeight(height)
  return { element, setHeight }
}

function createPlot() {
  const plot = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  plot.innerHTML =
    '<g data-current-time-label=""></g><g data-time-marker-label="run"></g>'
  const [now, t0] = plot.children
  for (const label of [now, t0]) {
    label.getBoundingClientRect = () => new DOMRect(0, 40, 20, 14)
  }
  return { plot, now, t0 }
}

beforeEach(() => {
  resize = new Map()
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  scope = effectScope()
})
afterEach(() => {
  scope.stop()
  vi.unstubAllGlobals()
})

describe('useCoveredTimeLabels', () => {
  it('follows the size of a legend that comes later', async () => {
    const { plot, now, t0 } = createPlot()
    // As in the chart: the element is not reactive, only its place is
    let cover: Element | undefined
    const place = ref(0)
    scope.run(() =>
      useCoveredTimeLabels(
        () => plot,
        () => cover,
        () => place.value,
      ),
    )
    await nextTick()

    const legend = elementAt(18, 20)
    cover = legend.element
    place.value++
    await nextTick()
    expect(t0.getAttribute('visibility')).toBe('visible')

    legend.setHeight(60)
    resize.get(legend.element)?.()
    expect(t0.getAttribute('visibility')).toBe('hidden')
    // Now is always named
    expect(now.getAttribute('visibility')).not.toBe('hidden')

    legend.setHeight(20)
    resize.get(legend.element)?.()
    expect(t0.getAttribute('visibility')).toBe('visible')
  })
})
