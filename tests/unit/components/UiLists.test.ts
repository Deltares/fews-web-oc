import { describe, expect, it } from 'vite-plus/test'
import { rovingIndex } from '@/components/ui/list/roving'
import { listboxOptions, selectionValue } from '@/components/ui/list/listbox'
import {
  findTreeItem,
  treeAncestors,
  type UiTreeItem,
} from '@/components/ui/tree/tree'

describe('selectionValue', () => {
  it('makes an array of a multiple selection', () => {
    expect(selectionValue(null, true)).toEqual([])
    expect(selectionValue('a', true)).toEqual(['a'])
    expect(selectionValue(['a', 'b'], true)).toEqual(['a', 'b'])
  })

  it('makes one value of a single selection', () => {
    expect(selectionValue(['a', 'b'], false)).toBe('a')
    expect(selectionValue([], false)).toBeNull()
    expect(selectionValue('a', false)).toBe('a')
  })
})

describe('rovingIndex', () => {
  it('moves by one and stops at the ends', () => {
    expect(rovingIndex(0, 3, 'ArrowDown')).toBe(1)
    expect(rovingIndex(2, 3, 'ArrowDown')).toBe(2)
    expect(rovingIndex(0, 3, 'ArrowUp')).toBe(0)
    expect(rovingIndex(1, 3, 'Home')).toBe(0)
    expect(rovingIndex(1, 3, 'End')).toBe(2)
  })

  it('enters from outside and ignores other keys', () => {
    expect(rovingIndex(-1, 3, 'ArrowDown')).toBe(0)
    expect(rovingIndex(-1, 3, 'ArrowUp')).toBe(2)
    expect(rovingIndex(0, 3, 'Enter')).toBeNull()
    expect(rovingIndex(0, 0, 'ArrowDown')).toBeNull()
  })
})

describe('listboxOptions', () => {
  it('flattens groups and drops separators', () => {
    expect(
      listboxOptions([
        { value: 'a', label: 'A' },
        { type: 'separator' },
        { type: 'group', label: 'G', items: [{ value: 'b', label: 'B' }] },
      ]).map((option) => option.value),
    ).toEqual(['a', 'b'])
  })
})

describe('tree helpers', () => {
  const items: UiTreeItem[] = [
    {
      value: 'rhine',
      label: 'Rhine',
      children: [
        {
          value: 'ijssel',
          label: 'IJssel',
          children: [{ value: 'olst', label: 'Olst' }],
        },
      ],
    },
    { value: 'meuse', label: 'Meuse' },
  ]

  it('finds nested items and their ancestors', () => {
    expect(findTreeItem(items, 'olst')?.label).toBe('Olst')
    expect(treeAncestors(items, 'olst')).toEqual(['rhine', 'ijssel'])
    expect(treeAncestors(items, 'meuse')).toEqual([])
    expect(treeAncestors(items, 'nowhere')).toBeUndefined()
  })
})
