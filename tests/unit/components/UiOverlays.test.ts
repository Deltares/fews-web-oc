import { describe, expect, it } from 'vite-plus/test'
import { isFullscreen } from '@/components/ui/dialog/fullscreen'
import { findMenuNode, type UiMenuNode } from '@/components/ui/menu/nested'

describe('isFullscreen', () => {
  const desktop = { width: 1280, height: 800, coarsePointer: false }

  it('follows an explicit choice', () => {
    expect(isFullscreen(true, desktop)).toBe(true)
    expect(isFullscreen(false, { ...desktop, width: 320 })).toBe(false)
  })

  it('fills phone sized and short touch windows with auto', () => {
    expect(isFullscreen('auto', desktop)).toBe(false)
    expect(isFullscreen('auto', { ...desktop, width: 767 })).toBe(true)
    expect(isFullscreen('auto', { ...desktop, width: 768 })).toBe(false)
    // A phone in landscape, but not a short desktop window
    const landscape = { width: 844, height: 390, coarsePointer: true }
    expect(isFullscreen('auto', landscape)).toBe(true)
    expect(isFullscreen('auto', { ...landscape, coarsePointer: false })).toBe(
      false,
    )
  })
})

describe('findMenuNode', () => {
  const tree: UiMenuNode[] = [
    {
      id: 'rivers',
      name: 'Rivers',
      children: [{ id: 'rhine', name: 'Rhine', children: [] }],
    },
    { id: 'reports', name: 'Reports' },
  ]

  it('finds nodes at any depth', () => {
    expect(findMenuNode(tree, 'reports')?.name).toBe('Reports')
    expect(findMenuNode(tree, 'rhine')?.name).toBe('Rhine')
    expect(findMenuNode(tree, 'missing')).toBeUndefined()
  })
})
