import { describe, expect, it } from 'vite-plus/test'
import { placeRunMarkLabels, type RunMarkOptions } from './runMarkLabels'

const options: RunMarkOptions = {
  measure: (text) => text.length * 7,
  width: 400,
  plot: { from: 40, to: 380 },
}
/** Marks of run 1, 2, … at these places */
const place = (...xs: number[]) =>
  xs.map((x, index) => ({
    id: `run-${index + 1}`,
    index: index + 1,
    time: new Date(x),
    label: `T0 [${index + 1}]`,
    x,
  }))
const getTexts = ({ marks }: ReturnType<typeof placeRunMarkLabels>) =>
  marks.map(({ label }) => label)

describe('placeRunMarkLabels', () => {
  it('keeps the label of each mark that has room', () => {
    const labels = placeRunMarkLabels(place(300, 200, 100), options)
    expect(getTexts(labels)).toEqual(['T0 [1]', 'T0 [2]', 'T0 [3]'])
    expect(labels.upright).toEqual([])
    expect(labels.marks[0]).not.toHaveProperty('x')
  })

  it('gives marks that are close one label, in the order of the lines', () => {
    expect(getTexts(placeRunMarkLabels(place(205, 200), options))).toEqual([
      'T0 [1]',
      'T0 [2]',
    ])
    expect(getTexts(placeRunMarkLabels(place(210, 205, 200), options))).toEqual(
      ['T0 [1]', '', 'T0 [3] [2]'],
    )
    const many = place(215, 210, 205, 200)
    expect(getTexts(placeRunMarkLabels(many, options))).toEqual([
      'T0 [1]',
      '',
      '',
      'T0 [4]–[2]',
    ])
    const others = many.filter(({ index }) => index !== 2)
    expect(getTexts(placeRunMarkLabels(others, options))).toEqual([
      'T0 [1]',
      '',
      'T0 [4] [3]',
    ])
  })

  it('turns the labels when lines have no room for them beside each other', () => {
    const marks = place(280, 250, 220, 190)
    const { marks: shown, upright } = placeRunMarkLabels(marks, {
      ...options,
      now: 300,
    })
    expect(shown.map(({ label }) => label)).toEqual(['', '', '', ''])
    expect(upright.map(({ text, side }) => [text, side])).toEqual([
      ['T0 [4]', 'right'],
      ['T0 [3]', 'right'],
      ['T0 [2]', 'right'],
      ['T0 [1]', 'right'],
    ])
  })

  it('has the turned label left of a line at the edge or before Now', () => {
    const { upright } = placeRunMarkLabels(place(376, 340, 310), {
      ...options,
      width: 380,
      taken: [{ from: 0, to: 400 }],
      plot: { from: 300, to: 380 },
      now: 345,
    })
    expect(upright.map(({ text, side }) => [text, side])).toEqual([
      ['T0 [3]', 'right'],
      ['T0 [2]', 'left'],
      ['T0 [1]', 'left'],
    ])
  })

  it('never leaves out a run, however little room there is', () => {
    const { upright, marks } = placeRunMarkLabels(place(52, 48, 44), {
      ...options,
      width: 56,
      plot: { from: 40, to: 56 },
    })
    expect(marks).toHaveLength(3)
    expect(upright.map(({ text }) => text)).toEqual(['T0 [3]–[1]'])
  })

  it('has no list of numbers when the runs have none', () => {
    const marks = place(206, 203, 200).map((mark) => ({
      ...mark,
      index: undefined,
      label: 'T0',
    }))
    const texts = getTexts(placeRunMarkLabels(marks, options))
    expect(texts.filter(Boolean)).toEqual(['T0', 'T0'])
  })
})
