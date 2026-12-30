import { describe, expect, it } from 'vite-plus/test'
import { cssLength } from '@/components/ui/layout/length'
import { drawerWidths } from '@/components/ui/drawer/drawer'
import { openPanels } from '@/components/ui/expansion/expansion'

describe('cssLength', () => {
  it('makes pixels of a number and keeps a CSS length', () => {
    expect(cssLength(256)).toBe('256px')
    expect(cssLength(0)).toBe('0px')
    expect(cssLength('20rem')).toBe('20rem')
  })

  it('reads a string that is only a number as pixels', () => {
    expect(cssLength('350')).toBe('350px')
    expect(cssLength('1.5')).toBe('1.5px')
    for (const value of ['50%', '3em', 'calc(100% - 8px)', 'auto', '']) {
      expect(cssLength(value)).toBe(value)
    }
    expect(cssLength(undefined)).toBeUndefined()
  })
})

describe('drawerWidths', () => {
  const base = { width: 256, railWidth: 56, rail: false, expanded: false }

  it('takes its width while open', () => {
    expect(drawerWidths({ ...base, open: true })).toEqual({
      space: '256px',
      panel: '256px',
    })
  })

  it('takes no space while closed', () => {
    expect(drawerWidths({ ...base, open: false }).space).toBe('0px')
    expect(drawerWidths({ ...base, open: false, rail: true }).space).toBe('0px')
  })

  it('a rail takes its rail width and expands over the content', () => {
    expect(drawerWidths({ ...base, open: true, rail: true })).toEqual({
      space: '56px',
      panel: '56px',
    })
    expect(
      drawerWidths({ ...base, open: true, rail: true, expanded: true }),
    ).toEqual({ space: '56px', panel: '256px' })
  })
})

describe('openPanels', () => {
  it('makes an array of the open panels', () => {
    expect(openPanels(null)).toEqual([])
    expect(openPanels('a')).toEqual(['a'])
    expect(openPanels(['a', 'b'])).toEqual(['a', 'b'])
  })
})
