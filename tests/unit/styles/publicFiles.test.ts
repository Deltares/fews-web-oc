import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vite-plus/test'

const PUBLIC = resolve(__dirname, '../../../public')

const styleSheets = readdirSync(PUBLIC, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.css'))
  .map((file) => join(PUBLIC, file))

/** The files next to the style sheet, not those of another site or `data:` */
function getMissingFiles(styleSheet: string): string[] {
  const css = readFileSync(styleSheet, 'utf8')
  return [...css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)]
    .map(([, url]) => url.replace(/[?#].*$/, ''))
    .filter((url) => url && !/^([a-z]+:|\/)/i.test(url))
    .filter((url) => !existsSync(resolve(dirname(styleSheet), url)))
}

// These are served as they are: the build does not notice a wrong name, and
// the server answers with the page of the app
describe('style sheets in public', () => {
  it('has the login style sheet', () => {
    expect(styleSheets).toContain(join(PUBLIC, 'css/login.css'))
  })

  it.each(styleSheets)('%s only uses files that exist', (styleSheet) => {
    expect(getMissingFiles(styleSheet)).toEqual([])
  })
})
