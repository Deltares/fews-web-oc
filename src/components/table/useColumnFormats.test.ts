import { describe, expect, it } from 'vite-plus/test'
import { nextTick, ref } from 'vue'
import type { TableData } from '@/lib/table/tableData'
import {
  getColumnWidth,
  getEditorColumns,
  getValuesWidth,
  useColumnFormats,
} from './useColumnFormats'

function rows(id: string, values: number[]): TableData[] {
  return values.map((y, index) => ({
    date: new Date(index * 60_000),
    [id]: { y },
  })) as unknown as TableData[]
}

describe('useColumnFormats', () => {
  it('gives the decimals of each series from the rows', () => {
    const formats = useColumnFormats(ref(rows('a', [1, 2.5, 3.25])), ref(['a']))

    expect(formats.value.get('a')?.decimals).toBe(2)
  })

  it('keeps the decimals when other rows of the same series have fewer', async () => {
    const data = ref(rows('a', [1.125]))
    const formats = useColumnFormats(data, ref(['a']))

    data.value = rows('a', [2])
    await nextTick()

    expect(formats.value.get('a')?.decimals).toBe(3)
  })

  it('keeps the decimals of a series when more series arrive', async () => {
    const data = ref(rows('a', [1.125]))
    const ids = ref(['a'])
    const formats = useColumnFormats(data, ids)

    ids.value = ['a', 'b']
    data.value = rows('a', [2])
    await nextTick()

    expect(formats.value.get('a')?.decimals).toBe(3)
  })

  it('starts again for other series', async () => {
    const data = ref(rows('a', [1.125]))
    const ids = ref(['a'])
    const formats = useColumnFormats(data, ids)

    ids.value = ['b']
    data.value = rows('b', [2])
    await nextTick()

    expect(formats.value.has('a')).toBe(false)
    expect(formats.value.get('b')?.decimals).toBe(0)
  })
})

describe('getColumnWidth', () => {
  const format = {
    decimals: 3,
    wholeLength: 4,
    rawLength: 0,
    valueLength: 8,
    hasFlagMark: false,
    hasEditMark: false,
  }

  it('is the room of the longest value in a column without marks', () => {
    expect(getColumnWidth(format)).toBe('calc(8ch + 0px)')
    expect(getValuesWidth(format)).toBe('calc(8ch + 0px)')
  })

  it('has room for the line and shape of a flag, and some before the line', () => {
    const flagged = { ...format, hasFlagMark: true }
    // The marks stand directly before the numbers
    expect(getValuesWidth(flagged)).toBe('calc(8ch + 17px)')
    // The room before them keeps the line apart from the column on its left
    expect(getColumnWidth(flagged)).toBe('calc(8ch + 29px)')
  })

  it('has room for the pencil of a saved change', () => {
    const edited = { ...format, hasEditMark: true }
    expect(getValuesWidth(edited)).toBe('calc(8ch + 16px)')
    expect(getColumnWidth(edited)).toBe('calc(8ch + 16px)')
    // With a flag too the pencil is between the line and the number: the
    // line gets as much more room before it
    const both = { ...edited, hasFlagMark: true }
    expect(getValuesWidth(both)).toBe('calc(8ch + 33px)')
    expect(getColumnWidth(both)).toBe('calc(8ch + 61px)')
  })

  it('has more room before the line for a flagged value that is shorter', () => {
    const flagged = { ...format, hasFlagMark: true }
    // The longest value has 4 characters before the point
    expect(getColumnWidth({ ...flagged, shortestFlaggedLength: 4 })).toBe(
      'calc(8ch + 29px)',
    )
    expect(getColumnWidth({ ...flagged, shortestFlaggedLength: 1 })).toBe(
      'calc(8ch + 29px + min(3ch, 24px))',
    )
    // The marks stay directly before the room of the longest value
    expect(getValuesWidth({ ...flagged, shortestFlaggedLength: 1 })).toBe(
      'calc(8ch + 17px)',
    )
  })

  it('gives the fields of an edited cell the room they need', () => {
    expect(getEditorColumns(10)).toBe(
      'calc(11ch + 16px) calc(16.8ch + 40px) minmax(20ch, 1fr)',
    )
    // A value field is never narrower than a short number needs
    expect(getEditorColumns(1)).toMatch(/^calc\(6ch \+ 16px\) /)
  })

  it('is one character without a format', () => {
    expect(getColumnWidth(undefined)).toBe('1ch')
    expect(getValuesWidth(undefined)).toBe('1ch')
  })
})
