import { describe, expect, it } from 'vite-plus/test'
import {
  getFilterBarLayout,
  type FilterBarWidths,
} from '@/lib/map/filterBarLayout'

const widths: FilterBarWidths = {
  available: 800,
  control: 80,
  menuIcon: 26,
  kinds: 140,
  namedKinds: 400,
  labels: [250, 130, 100, 60],
  selection: 90,
}
const getLayout = (overrides: Partial<FilterBarWidths>) =>
  getFilterBarLayout({ ...widths, ...overrides })

describe('the layout of the map bar', () => {
  it('has the names of the kinds only with room to spare', () => {
    expect(getLayout({}).kinds).toBe('named')
    expect(getLayout({ available: 700 }).kinds).toBe('icons')
    expect(getLayout({ available: 280 }).kinds).toBe('menu')
  })

  it.each([200, 280, 300, 500, 740, 900])(
    'keeps the kinds in place when a filter starts: %i px',
    (available) => {
      const { kinds } = getLayout({ available })
      expect(getLayout({ available, labels: [] }).kinds).toBe(kinds)
      expect(getLayout({ available, labels: [600, 60] }).kinds).toBe(kinds)
    },
  )

  it('takes the longest label that fits, before the name of the location', () => {
    expect(getLayout({ available: 480 })).toEqual({
      kinds: 'icons',
      label: 0,
      selection: 0,
    })
    expect(getLayout({ available: 350 }).label).toBe(1)
    expect(getLayout({ available: 285 }).label).toBe(3)
  })

  it('never takes more than there is', () => {
    for (let available = 170; available < 1000; available += 7) {
      const layout = getLayout({ available })
      const kinds = {
        named: widths.namedKinds,
        icons: widths.kinds,
        menu: widths.menuIcon,
      }[layout.kinds]
      expect(
        widths.control + kinds + widths.labels[layout.label] + layout.selection,
      ).toBeLessThanOrEqual(available)
    }
  })

  it('leaves out a name of which too little can be read', () => {
    const labels: number[] = []
    expect(getLayout({ available: 310, labels }).selection).toBe(90)
    expect(getLayout({ available: 290, labels }).selection).toBe(70)
    expect(getLayout({ available: 285, labels, selection: 200 })).toMatchObject(
      { selection: 65 },
    )
    expect(getLayout({ available: 150, labels }).selection).toBe(0)
  })
})
