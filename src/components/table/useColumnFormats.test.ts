import { describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'
import type { TableData } from '@/lib/table/tableData'
import { getColumnWidth, useColumnFormats } from './useColumnFormats'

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
  it('has room for the longest value and the marks next to it', () => {
    expect(
      getColumnWidth({
        decimals: 3,
        wholeLength: 4,
        rawLength: 0,
        valueLength: 8,
        markCount: 2,
      }),
    ).toBe('calc(8ch + 32px)')
  })

  it('is one character without a format', () => {
    expect(getColumnWidth(undefined)).toBe('1ch')
  })
})
