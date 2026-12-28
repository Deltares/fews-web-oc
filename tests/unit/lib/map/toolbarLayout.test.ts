import { describe, expect, test } from 'vite-plus/test'
import { getMapToolbarLayout } from '@/lib/map/toolbarLayout'

const widths = {
  layerControls: 500,
  tools: 300,
  label: 60,
  creditsText: 200,
  creditsButton: 40,
}

describe('getMapToolbarLayout', () => {
  test.each([
    [1060, { tools: true, label: true, credits: 'text' }],
    [1059, { tools: true, label: true, credits: 'button' }],
    [899, { tools: true, label: false, credits: 'button' }],
    [839, { tools: false, label: false, credits: 'text' }],
    [699, { tools: false, label: false, credits: 'button' }],
  ])('at %i px', (available, layout) => {
    expect(getMapToolbarLayout({ ...widths, available })).toEqual(layout)
  })

  test('shows the credits as text when there are no tools', () => {
    const layout = getMapToolbarLayout({
      ...widths,
      tools: 0,
      available: 800,
    })
    expect(layout).toEqual({ tools: false, label: false, credits: 'text' })
  })
})
