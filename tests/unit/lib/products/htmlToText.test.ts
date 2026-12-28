// @vitest-environment jsdom
import { describe, expect, test } from 'vite-plus/test'
import { htmlToText } from '@/lib/products/htmlToText'
import cases from '../../../fixtures/htmlToTextCases.json'

const lines = (...text: string[]) => text.join('\n')

const row = (cells: string[], tag = 'td') =>
  `<tr>${cells.map((cell) => `<${tag}>${cell}</${tag}>`).join('')}</tr>`
const table = (...rows: string[]) => `<table>${rows.join('')}</table>`

describe('htmlToText', () => {
  // The expected texts are the output of html-to-text 10.0.1, which the
  // function replaces, with a word wrap of 130 and images and iframes skipped
  test.each(cases)('$name', ({ html, expected }) => {
    expect(htmlToText(html)).toBe(expected)
  })

  test('does not run scripts or load images', () => {
    const html = '<img src="x" onerror="globalThis.hasRun = true"><p>a</p>'
    expect(htmlToText(html)).toBe('a')
    expect(globalThis).not.toHaveProperty('hasRun')
  })
})

describe('htmlToText, where it differs from html-to-text', () => {
  test.each([
    {
      name: 'drops the line break that directly follows <pre>',
      html: '<p>a</p><pre>\nfirst</pre>',
      expected: 'a\n\nfirst',
    },
    {
      name: 'puts a space before the address of a link in <pre>',
      html: '<pre><a href="https://example.com">site</a></pre>',
      expected: 'site [https://example.com]',
    },
    {
      name: 'leaves out comments in lists',
      html: '<ul><!-- c --><li>a</li></ul>',
      expected: ' * a',
    },
    {
      name: 'counts from 1 when the start of a list is not a number',
      html: '<ol start="x"><li>a</li></ol>',
      expected: ' 1. a',
    },
    {
      name: 'uses a number where there is no letter',
      html: '<ol start="0" type="a"><li>none</li><li>first</li></ol>',
      expected: ' 0. none\n a. first',
    },
    {
      name: 'leaves out titles, also outside the head',
      html: '<p>a</p><svg><title>Tooltip</title></svg>',
      expected: 'a',
    },
  ])('$name', ({ html, expected }) => {
    expect(htmlToText(html)).toBe(expected)
  })
})

describe('htmlToText, tables of data', () => {
  test('puts the values in columns under their header', () => {
    const html = table(
      row(['Location', 'Level [m]', 'Flow [m3/s]'], 'th'),
      row(['Alpha', '1.25', '10']),
      row(['Beta bridge', '0.90', '']),
    )
    expect(htmlToText(html)).toBe(
      lines(
        'Location    | Level [m] | Flow [m3/s]',
        '------------+-----------+------------',
        'Alpha       | 1.25      | 10',
        'Beta bridge | 0.90      |',
      ),
    )
  })

  test('reads a table of the report editor', () => {
    const cell = (tag: string, text: string) =>
      `<${tag} colspan="1" rowspan="1"><p>${text}</p></${tag}>`
    const html = `<p>Levels:</p><table style="min-width: 50px">
      <colgroup><col style="min-width: 25px"><col style="min-width: 25px"></colgroup>
      <tbody><tr>${cell('th', 'Location')}${cell('th', 'Level')}</tr>
      <tr>${cell('td', 'Alpha')}${cell('td', '<strong>1.25</strong>')}</tr>
      </tbody></table><p>End.</p>`
    expect(htmlToText(html)).toBe(
      lines(
        'Levels:',
        '',
        'Location | Level',
        '---------+------',
        'Alpha    | 1.25',
        '',
        'End.',
      ),
    )
  })

  test('reads a table of Word, which has no header cells', () => {
    const cell = (text: string) =>
      `<td width=200 valign=top><p class=MsoNormal>${text}<o:p></o:p></p></td>`
    const html = `<table class=MsoTableGrid border=1 cellspacing=0>
      <tr>${cell('<b>Location</b>')}${cell('<b>Level</b>')}</tr>
      <tr>${cell('Alpha')}${cell('1.25')}</tr>
      <tr>${cell('Beta')}${cell('&nbsp;')}</tr></table>`
    expect(htmlToText(html)).toBe(
      lines('Location | Level', 'Alpha    | 1.25', 'Beta     |'),
    )
  })

  test('puts the caption above and underlines all rows of the head', () => {
    const html = `<table><caption>Forecast of Monday</caption><thead>
      <tr><th rowspan="2">Location</th><th colspan="2">Level</th><th colspan="2">Flow</th></tr>
      <tr><th>min</th><th>max</th><th>min</th><th>max</th></tr></thead>
      <tbody>${row(['Alpha', '1.00', '1.50', '10', '12'])}</tbody></table>`
    expect(htmlToText(html)).toBe(
      lines(
        'Forecast of Monday',
        'Location | Level |      | Flow',
        '         | min   | max  | min | max',
        '---------+-------+------+-----+----',
        'Alpha    | 1.00  | 1.50 | 10  | 12',
      ),
    )
  })

  test('keeps the values of rows that a rowspan covers in their column', () => {
    const html = table(
      row(['River', 'Station', 'Level'], 'th'),
      '<tr><td rowspan="2">Meuse</td><td>Alpha</td><td>1.25</td></tr>',
      row(['Beta', '0.90']),
    )
    expect(htmlToText(html)).toBe(
      lines(
        'River | Station | Level',
        '------+---------+------',
        'Meuse | Alpha   | 1.25',
        '      | Beta    | 0.90',
      ),
    )
  })

  test('does not widen a column for a cell that spans to the end', () => {
    const html = table(
      '<tr><th colspan="2">All stations of the Meuse catchment</th></tr>',
      row(['Alpha', '1.25']),
      '<tr><td colspan="2">No other stations report</td></tr>',
    )
    expect(htmlToText(html)).toBe(
      lines(
        'All stations of the Meuse catchment',
        '------+-----',
        'Alpha | 1.25',
        'No other stations report',
      ),
    )
  })

  test('gives a cell with several lines a row of several lines', () => {
    const html = table(
      row(['Location', 'Level', 'Remark'], 'th'),
      row(['Alpha', '1.25<br>1.30', '<p>Rising.</p><p>Check at six.</p>']),
    )
    expect(htmlToText(html)).toBe(
      lines(
        'Location | Level | Remark',
        '---------+-------+--------------',
        'Alpha    | 1.25  | Rising.',
        '         | 1.30  | Check at six.',
      ),
    )
  })

  test('does not wrap or cut a wide row', () => {
    const remark = 'rising '.repeat(30).trim()
    const html = table(
      row(['Location', 'Remark', 'Level'], 'th'),
      row(['Alpha', remark, '1.25']),
      row(['Beta', 'none', '0.90']),
    )
    const [, , alpha, beta] = htmlToText(html).split('\n')

    expect(alpha).toBe(`Alpha    | ${remark} | 1.25`)
    // The long text does not make the column wider than 60 characters
    expect(beta).toBe(`Beta     | ${'none'.padEnd(60)} | 0.90`)
  })

  test('leaves out columns and rows without text', () => {
    const html = table(
      row(['<img src="logo.png">', 'Location', '', 'Level']),
      row(['', '', '', '']),
      row(['<img src="icon.png">', 'Alpha', '', '1.25']),
    )
    expect(htmlToText(html)).toBe(lines('Location | Level', 'Alpha    | 1.25'))
  })

  test('keeps links and indents the table in a list', () => {
    const data = table(row(['Alpha', '<a href="https://example.com">map</a>']))
    expect(htmlToText(`<ul><li>${data}</li></ul>`)).toBe(
      ' * Alpha | map [https://example.com]',
    )
  })

  test('keeps a table with a list and header cells in columns', () => {
    const html = table(
      row(['Area', 'Actions'], 'th'),
      row(['North', '<ul><li>close</li><li>pump</li></ul>']),
    )
    expect(htmlToText(html)).toBe(
      lines(
        'Area  | Actions',
        '------+---------',
        'North |  * close',
        '      |  * pump',
      ),
    )
  })
})

describe('htmlToText, tables of a page layout', () => {
  const prose = 'The water level rises slowly during the night. '
    .repeat(4)
    .trim()

  test.each([
    {
      name: 'role presentation',
      html: '<table role="presentation"><tr><td>Left</td><td>Right</td></tr></table>',
      expected: lines('Left', 'Right'),
    },
    {
      name: 'role none',
      html: '<table role="none"><tr><td>Left</td><td>Right</td></tr></table>',
      expected: lines('Left', 'Right'),
    },
    {
      name: 'one column, with empty cells',
      html: table(row(['First']), row(['&nbsp;']), row(['Second'])),
      expected: lines('First', 'Second'),
    },
    {
      name: 'one column with text next to a logo',
      html: table(row(['<img src="logo.png">', 'Daily report'])),
      expected: 'Daily report',
    },
    {
      name: 'a nested table',
      html: table(
        row([
          'Menu',
          table(row(['Location', 'Level']), row(['Alpha', '1.25'])),
        ]),
      ),
      expected: lines('Menu', '', 'Location | Level', 'Alpha    | 1.25'),
    },
    {
      name: 'a heading in a cell',
      html: table(row(['<h2>News</h2><p>Text.</p>', 'Contact'])),
      expected: lines('NEWS', '', 'Text.', '', 'Contact'),
    },
    {
      name: 'a list in a cell, without header cells',
      html: table(row(['Actions', '<ul><li>close</li></ul>'])),
      expected: lines('Actions', ' * close'),
    },
    {
      name: 'prose in a cell, without header cells or numbers',
      html: table(row([prose, 'Contact the duty officer.'])),
      expected: lines(
        'The water level rises slowly during the night. The water level rises slowly during the night. The water level rises slowly during',
        'the night. The water level rises slowly during the night.',
        'Contact the duty officer.',
      ),
    },
  ])('puts the cells under each other: $name', ({ html, expected }) => {
    expect(htmlToText(html)).toBe(expected)
  })

  test('keeps a blank line before the table', () => {
    const html = `<div>Intro</div>${table(row(['Cell']))}<div>Outro</div>`
    expect(htmlToText(html)).toBe(lines('Intro', '', 'Cell', '', 'Outro'))
  })

  test('keeps long text in columns next to a number', () => {
    const html = table(row([prose, '1.25']))
    expect(htmlToText(html)).toBe(`${prose} | 1.25`)
  })
})

describe('htmlToText, large documents', () => {
  const nested = (count: number, open: string, close: string) =>
    `${open.repeat(count)}deepest${close.repeat(count)}`

  // The parser of jsdom takes minutes for 10 000 nested lists or tables. A
  // browser does not nest deeper than 512 elements.
  test.each([
    ['divs', nested(10_000, '<div>', '</div>')],
    ['spans', nested(10_000, '<span>', '</span>')],
    ['quotes', nested(10_000, '<blockquote>', '</blockquote>')],
    ['lists', nested(500, '<ul><li>', '</li></ul>')],
    ['tables', nested(500, '<table><tr><td>', '</td></tr></table>')],
  ])(
    'reads the text of deeply nested %s',
    (_, html) => {
      expect(htmlToText(html)).toContain('deepest')
    },
    30_000,
  )

  test('skips scripts and styles that are nested deep', () => {
    const html = `${'<div>'.repeat(200)}a<script>b</script><style>c</style>`
    expect(htmlToText(html)).toBe('a')
  })

  test('puts a table of 5000 rows in columns', () => {
    const rows = Array.from({ length: 5000 }, (_, i) =>
      row([`Station ${i}`, '1.25']),
    )
    const text = htmlToText(table(row(['Location', 'Level'], 'th'), ...rows))
    const output = text.split('\n')

    expect(output).toHaveLength(5002)
    expect(output.at(-1)).toBe('Station 4999 | 1.25')
  }, 30_000)

  test('reads 5000 paragraphs', () => {
    const text = htmlToText('<p>A sentence.</p>'.repeat(5000))
    expect(text.split('\n')).toHaveLength(9999)
  }, 30_000)
})
