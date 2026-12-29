// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vite-plus/test'
import { chooseTimeSlider } from '@/lib/shortcuts/timeSlider'

/** The page from HTML; an element with `data-slider` is a time slider */
function page(html: string) {
  document.body.innerHTML = html
  const sliders = [
    ...document.querySelectorAll<HTMLElement>('[data-slider]'),
  ].map((element) => ({ element }))
  return (focused?: string) => {
    const target = focused ? document.querySelector(`#${focused}`) : null
    return chooseTimeSlider(sliders, target ?? document.body)?.element.id
  }
}

const panel = (content: string) =>
  `<section data-testid="dashboard-panel">${content}</section>`
const slider = (id: string) => `<div id="${id}" data-slider></div>`
const display = (id: string) =>
  `<div><button id="in-${id}"></button>${slider(id)}</div>`

afterEach(() => {
  document.body.innerHTML = ''
})

describe('chooseTimeSlider', () => {
  it('takes the only slider, wherever the focus is', () => {
    const choose = page(
      `<nav><button id="nav"></button></nav>${display('map')}`,
    )
    expect(choose()).toBe('map')
    expect(choose('nav')).toBe('map')
    expect(choose('in-map')).toBe('map')
  })

  it('takes none without a slider', () => {
    expect(page('<button id="nav"></button>')('nav')).toBeUndefined()
  })

  it('takes the slider of the display that has the focus', () => {
    const choose = page(
      `<button id="nav"></button>${display('first')}${display('second')}`,
    )
    expect(choose('in-first')).toBe('first')
    expect(choose('in-second')).toBe('second')
    // Not clear which one
    expect(choose()).toBeUndefined()
    expect(choose('nav')).toBeUndefined()
  })

  it('takes the shared slider of a dashboard for its panels', () => {
    const choose = page(
      `<div>
        ${panel('<button id="in-chart"></button>')}
        ${panel(display('remote'))}
        <div>${slider('shared')}</div>
      </div>`,
    )
    expect(choose()).toBe('shared')
    expect(choose('in-chart')).toBe('shared')
    // A panel with a slider of its own
    expect(choose('in-remote')).toBe('remote')
  })

  it('never takes the slider of another panel', () => {
    const choose = page(
      `${panel('<button id="in-report"></button>')}${panel(display('remote'))}`,
    )
    expect(choose('in-report')).toBeUndefined()
    expect(choose('in-remote')).toBe('remote')
    // The only one of the page, with the focus in no panel
    expect(choose()).toBe('remote')
  })

  it('takes neither of two panels without the focus in one', () => {
    const choose = page(`${panel(display('first'))}${panel(display('second'))}`)
    expect(choose()).toBeUndefined()
    expect(choose('in-second')).toBe('second')
  })

  it('gives a panel no other slider while its own is hidden', () => {
    const choose = page(
      `${panel(display('remote'))}<div>${slider('shared')}</div>`,
    )
    document.querySelector<HTMLElement>('#remote')!.checkVisibility = () =>
      false
    expect(choose('in-remote')).toBeUndefined()
    expect(choose()).toBe('shared')
  })

  it('leaves out a slider that is not shown', () => {
    const choose = page(`${display('first')}${display('second')}`)
    document.querySelector<HTMLElement>('#second')!.checkVisibility = () =>
      false
    expect(choose()).toBe('first')
    expect(choose('in-second')).toBe('first')
  })
})
