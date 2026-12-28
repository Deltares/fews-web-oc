import { describe, expect, it } from 'vite-plus/test'
import { displayTabsLayout } from '@/lib/topology/displayTabsLayout'

const three = ['Map', 'Charts', 'Reports']
const eight = Array.from({ length: 8 }, () => 'Data Analysis')
const desktop = { phone: false, desktop: true }

describe('displayTabsLayout', () => {
  it('is a menu on phones, also for a few views', () => {
    const options = { phone: true, desktop: false }
    expect(displayTabsLayout(['Map', 'Charts'], 600, options)).toBe('menu')
  })

  it('names the views on desktop when the names fit', () => {
    expect(displayTabsLayout(three, 1024, desktop)).toBe('labels')
    expect(displayTabsLayout(eight, 1280, desktop)).toBe('icons')
    expect(displayTabsLayout(eight, 2000, desktop)).toBe('labels')
  })

  it('shows icons on tablets, and a menu when those do not fit', () => {
    const options = { phone: false, desktop: false }
    expect(displayTabsLayout(three, 768, options)).toBe('icons')
    expect(displayTabsLayout(eight, 768, options)).toBe('menu')
  })

  it('gives the names of the views up after the search field', () => {
    const framed = { ...desktop, framed: true }
    const layout = (timeCharacters: number) =>
      displayTabsLayout(three, 1024, { ...framed, timeCharacters })
    expect(layout(18)).toBe('labels')
    expect(layout(45)).toBe('icons')
    // The classic layout has a short search button
    expect(
      displayTabsLayout(three, 1024, { ...desktop, timeCharacters: 30 }),
    ).toBe('icons')
  })
})
