// @vitest-environment jsdom
import { describe, expect, test } from 'vite-plus/test'
import { htmlToText } from '@/lib/products/htmlToText'

const lines = (...text: string[]) => text.join('\n')

const row = (cells: string[], tag = 'td') =>
  `<tr>${cells.map((cell) => `<${tag}>${cell}</${tag}>`).join('')}</tr>`
const table = (...rows: string[]) => `<table>${rows.join('')}</table>`

describe('htmlToText', () => {
  test.each([
    {
      name: 'headings in upper case, with a blank line around blocks',
      html: '<h1>Daily bulletin</h1><p>All <b>calm</b>.</p><div>North</div><div>South</div>',
      expected: lines('DAILY BULLETIN', '', 'All calm.', '', 'North', 'South'),
    },
    {
      name: 'line breaks',
      html: '<p>one<br>two<br><br>three</p>',
      expected: lines('one', 'two', '', 'three'),
    },
    {
      name: 'white space, entities and no-break spaces',
      html: '  <p>\n  Fish &amp;\t\tchips   &euro;5 at 12&nbsp;h </p>  ',
      expected: 'Fish & chips €5 at 12\u00a0h',
    },
    {
      name: 'a link with its address, which a heading keeps as it is',
      html: '<h2><a href="https://example.com/Map">The map</a></h2>',
      expected: 'THE MAP [https://example.com/Map]',
    },
    {
      name: 'mail addresses, anchors and links without text',
      html: '<p><a href="mailto:duty@example.com">Mail</a> <a href="#top">up</a> see<a href="https://example.com"><img src="a.png"></a></p>',
      expected: 'Mail [duty@example.com] up see https://example.com',
    },
    {
      name: 'nested lists, and numbers from the start of a list',
      html: '<ul><li>One<ol start="9"><li>nine</li><li>ten</li></ol></li><li>Two</li></ul>',
      expected: lines(' * One', '    9. nine', '    10. ten', ' * Two'),
    },
    {
      name: 'the lists of the report editor, with paragraphs in the items',
      html: '<p>Areas:</p><ul><li><p>North</p></li><li><p>South</p></li></ul>',
      expected: lines('Areas:', '', ' * North', ' * South'),
    },
    {
      name: 'the marker of an item that starts with a list or an empty block',
      html: '<ul><li><ul><li>deep</li></ul></li><li><blockquote></blockquote>x</li></ul>',
      expected: lines(' *  * deep', ' * x'),
    },
    {
      name: 'a quote',
      html: '<p>Said:</p><blockquote><p>Close</p><ul><li>now</li></ul></blockquote>',
      expected: lines('Said:', '', '> Close', '', '>  * now'),
    },
    {
      name: 'preformatted text',
      html: '<pre>12:00  level <b>1.25</b>\n    13:00\n\n<a href="https://example.com">log</a></pre>',
      expected: lines(
        '12:00  level 1.25',
        '    13:00',
        '',
        'log [https://example.com]',
      ),
    },
    {
      name: 'a rule',
      html: 'a<hr>b',
      expected: lines('a', '', '-'.repeat(40), '', 'b'),
    },
    {
      name: 'terms, figure captions and addresses on lines of their own',
      html: '<dl><dt>Level</dt><dd>1.25</dd></dl><figure><figcaption>Figure 1</figcaption></figure><address>Delft</address>end',
      expected: lines('Level', '1.25', 'Figure 1', 'Delft', 'end'),
    },
    {
      name: 'no images, frames, scripts, styles or titles',
      html: '<html><head><title>No</title></head><body><style>p{}</style>a<img src="x" alt="no"><iframe>no</iframe><script>no()</script><svg><title>no</title></svg> b</body></html>',
      expected: 'a b',
    },
    {
      name: 'nothing for a document without text',
      html: '<body><!-- empty --><p> </p></body>',
      expected: '',
    },
    {
      name: 'a link without an address as its text',
      html: '<p><a>Overview</a> and <a href="">map</a><!-- draft --></p>',
      expected: 'Overview and map',
    },
    {
      name: 'an item outside a list with a bullet',
      html: '<li>One</li>',
      expected: ' * One',
    },
  ])('gives $name', ({ html, expected }) => {
    expect(htmlToText(html)).toBe(expected)
  })

  test('wraps at 130 characters, also a word of several elements', () => {
    const start = 'word '.repeat(25)
    expect(htmlToText(`<p>${start}<b>for</b>matted end</p>`)).toBe(
      lines(start.trim(), 'formatted end'),
    )
  })

  test('indents the next lines of a list item', () => {
    const start = 'word '.repeat(25).trim()
    expect(htmlToText(`<ul><li>${start} overflowing</li></ul>`)).toBe(
      lines(` * ${start}`, '   overflowing'),
    )
  })

  test('does not split a long word', () => {
    const word = 'x'.repeat(150)
    expect(htmlToText(`a ${word} b`)).toBe(lines('a', word, 'b'))
  })

  test('does not run scripts', () => {
    const html = '<img src="x" onerror="globalThis.hasRun = true">a'
    expect(htmlToText(html)).toBe('a')
    expect(globalThis).not.toHaveProperty('hasRun')
  })

  test('loses no text', () => {
    const html = `w1<div>w2<span>w3</span></div><constructor>w4</constructor>
      <details><summary>w5</summary>w6</details><select><option>w7</option></select>
      <table>w8<caption>w9</caption><caption>w10</caption><thead><tr><th>w11</th>
      <th>w12</th></tr></thead><tbody><tr><td rowspan="0">w13</td><td colspan="9">
      w14<ul><li>w15</li></ul></td></tr></tbody><tfoot><tr><td>w16</td></tr></tfoot>
      </table><table><caption>w17</caption><tr><td>w18</td></tr></table>
      <ol><li>w19</li>w20</ol><li>w21</li><blockquote><pre>w22</pre></blockquote>`
    const words = htmlToText(html).match(/w\d+/g) ?? []

    expect(new Set(words)).toHaveProperty('size', 22)
  })
})

describe('htmlToText, tables of data', () => {
  test('separates the cells, with a line under the header', () => {
    const html = table(
      row(['Location', 'Level [m]', 'Flow'], 'th'),
      row(['<p>Alpha</p>', '1.25', '10']),
      row(['Beta', '0.90', '']),
    )
    expect(htmlToText(html)).toBe(
      lines(
        'Location | Level [m] | Flow',
        '---',
        'Alpha | 1.25 | 10',
        'Beta | 0.90 |',
      ),
    )
  })

  test('reads a table without header cells, as Word makes them', () => {
    const html = table(
      row(['<p class=MsoNormal>Location<o:p></o:p></p>', 'Level']),
      row(['Alpha', '<p>&nbsp;</p>']),
    )
    expect(htmlToText(html)).toBe(lines('Location | Level', 'Alpha |'))
  })

  test('gives a table with only header cells without a line', () => {
    const html = table(row(['Location', 'Level'], 'th'))
    expect(htmlToText(html)).toBe('Location | Level')
  })

  test('takes the rows of a <thead> as the head, also with <td> cells', () => {
    const html = `<table><thead>${row(['Location', 'Level'])}</thead>
      <tbody>${row(['Alpha', '1.25'])}</tbody></table>`
    expect(htmlToText(html)).toBe(
      lines('Location | Level', '---', 'Alpha | 1.25'),
    )
  })

  test('has no head when the first row has a header cell and a value', () => {
    const html = table(
      '<tr><th>Alpha</th><td>1.25</td></tr>',
      row(['All', 'calm'], 'th'),
    )
    expect(htmlToText(html)).toBe(lines('Alpha | 1.25', 'All | calm'))
  })

  test('skips a column that a rowspan covers between two cells', () => {
    const html = table(
      '<tr><td>Alpha</td><td rowspan="2">Meuse</td><td>1.25</td></tr>',
      row(['Beta', '0.90']),
    )
    expect(htmlToText(html)).toBe(
      lines('Alpha | Meuse | 1.25', 'Beta |  | 0.90'),
    )
  })

  const withHeadings = `<table><caption><h2>Levels</h2></caption>
    <tr><th><h3>Location</h3></th><th>Level</th></tr>
    ${row(['Alpha', '1.25'])}</table>`
  const headingsText = lines(
    'LEVELS',
    'LOCATION | Level',
    '---',
    'Alpha | 1.25',
  )

  test('allows headings in the caption and the header cells', () => {
    expect(htmlToText(withHeadings)).toBe(headingsText)
  })

  test('allows them too in a table within a page layout', () => {
    const html = table(row(['Menu', withHeadings]))
    expect(htmlToText(html)).toBe(lines('Menu', '', headingsText))
  })

  test('puts all captions above the table', () => {
    const html = `<table><caption>Levels</caption><caption>Monday</caption>
      ${row(['Alpha', '1.25'])}</table>`
    expect(htmlToText(html)).toBe(lines('Levels', 'Monday', 'Alpha | 1.25'))
  })

  test('keeps values under their header next to a colspan', () => {
    const html = table(
      '<tr><th colspan="3">All stations</th></tr>',
      '<tr><th>Location</th><th colspan="2">Level</th></tr>',
      row(['Alpha', '1.00', '1.50']),
      '<tr><td>Total</td><td colspan="2">2</td></tr>',
    )
    expect(htmlToText(html)).toBe(
      lines(
        'All stations',
        'Location | Level',
        '---',
        'Alpha | 1.00 | 1.50',
        'Total | 2',
      ),
    )
  })

  test('keeps the separator of a colspan before the last column', () => {
    const html = table(
      '<tr><td colspan="2">Meuse</td><td>10</td></tr>',
      row(['Alpha', '1.25', '12']),
    )
    expect(htmlToText(html)).toBe(lines('Meuse |  | 10', 'Alpha | 1.25 | 12'))
  })

  test.each(['2', '0'])('covers rows with rowspan="%s"', (rowspan) => {
    const html = table(
      `<tr><td rowspan="${rowspan}">Meuse</td><td>Alpha</td></tr>`,
      row(['Beta']),
    )
    expect(htmlToText(html)).toBe(lines('Meuse | Alpha', ' | Beta'))
  })

  test('ends a rowspan at the end of the head', () => {
    const html = `<table><thead><tr><th rowspan="5">Location</th><th>Level</th>
      </tr></thead><tbody>${row(['Alpha', '1.25'])}</tbody></table>`
    expect(htmlToText(html)).toBe(
      lines('Location | Level', '---', 'Alpha | 1.25'),
    )
  })

  test('gives a cell with several lines a row of several lines', () => {
    const html = table(row(['Alpha', '1.25<br>1.30', '<p>Up.</p><p>Why.</p>']))
    expect(htmlToText(html)).toBe(lines('Alpha | 1.25 | Up.', ' | 1.30 | Why.'))
  })

  test('does not wrap or cut a wide row', () => {
    const remark = 'rising '.repeat(30).trim()
    const html = table(row(['Alpha', remark, '1.25']))
    expect(htmlToText(html)).toBe(`Alpha | ${remark} | 1.25`)
  })

  test('leaves out columns and rows without text', () => {
    const html = table(
      row(['<img src="logo.png">', 'Location', '', 'Level']),
      row(['', '', '', '']),
      row(['', 'Alpha', '', '1.25']),
    )
    expect(htmlToText(html)).toBe(lines('Location | Level', 'Alpha | 1.25'))
  })

  test('starts every row of a table in a list or a quote alike', () => {
    const data = table(row(['a', '1']), row(['b', '2']))
    expect(htmlToText(`<ul><li>${data}</li></ul>`)).toBe(
      lines(' * a | 1', '   b | 2'),
    )
    expect(htmlToText(`<blockquote>${data}</blockquote>`)).toBe(
      lines('> a | 1', '> b | 2'),
    )
  })

  test('reads a table of 5000 rows', () => {
    const rows = Array.from({ length: 5000 }, (_, i) =>
      row([`Station ${i}`, '1.25']),
    )
    const text = htmlToText(table(row(['Location', 'Level'], 'th'), ...rows))
    const output = text.split('\n')

    expect(output).toHaveLength(5002)
    expect(output.at(-1)).toBe('Station 4999 | 1.25')
  }, 30_000)
})

describe('htmlToText, tables of a page layout', () => {
  const cells = row(['Left', 'Right'])

  test.each([
    {
      name: 'role presentation',
      html: `<table role="presentation">${cells}</table>`,
      expected: lines('Left', 'Right'),
    },
    {
      name: 'role none',
      html: `<table role="none">${cells}</table>`,
      expected: lines('Left', 'Right'),
    },
    {
      name: 'one column with text',
      html: table(row(['<img src="logo.png">', 'Report']), row(['', 'Today'])),
      expected: lines('Report', 'Today'),
    },
    {
      name: 'a nested table',
      html: table(row(['Menu', table(row(['Alpha', '1.25']))])),
      expected: lines('Menu', '', 'Alpha | 1.25'),
    },
    {
      name: 'a heading',
      html: table(row(['<h2>News</h2><p>Text.</p>', 'Contact'])),
      expected: lines('NEWS', '', 'Text.', '', 'Contact'),
    },
  ])('puts the cells under each other: $name', ({ html, expected }) => {
    expect(htmlToText(html)).toBe(expected)
  })

  test('reads a moderately nested document', () => {
    const open = '<div><ul><li><blockquote>'.repeat(50)
    expect(htmlToText(`${open}deepest`)).toContain('deepest')
  })
})
