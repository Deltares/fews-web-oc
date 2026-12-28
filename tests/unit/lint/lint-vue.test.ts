import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { findVueFiles, lintVueSources, main } from '../../../scripts/lint-vue'

vi.mock('node:child_process', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:child_process')>()
  return { ...original, spawnSync: vi.fn(original.spawnSync) }
})

const clock = 'weboc/no-computer-clock'
const rawColors = 'shadcn/no-raw-colors'
const arbitraryValues = 'shadcn/no-arbitrary-values'

const template = (content: string, script = '') =>
  `<template>\n${content}\n</template>\n\n<script setup lang="ts">\n${script}\n</script>\n`

/** A name, the file, and what must be found: line:column severity rule */
const cases: [string, string, string[]][] = [
  // no-computer-clock
  ['interpolation', template('  {{ Date.now() }}'), [`2:6 error ${clock}`]],
  ['v-if', template('<p v-if="new Date() > a" />'), [`2:10 error ${clock}`]],
  [
    'handler',
    template('<p @x="a = 1; b(Date.now())" />'),
    [`2:17 error ${clock}`],
  ],
  [
    'v-for',
    template('<p v-for="a in b(Date.now())" />'),
    [`2:18 error ${clock}`],
  ],
  ['slot', template('<A #x="{ b = Date.now() }" />'), [`2:14 error ${clock}`]],
  [
    'v-bind',
    template('<A v-bind="{ b: Date.now() }" />'),
    [`2:17 error ${clock}`],
  ],
  ['script', template('', 'Date.now()'), [`6:1 error ${clock}`]],
  ['given date', template('{{ new Date(a) }}'), []],
  // no-raw-colors
  [
    'class',
    template('<p class="tw:bg-pink-500" />'),
    [`2:10 error ${rawColors}`],
  ],
  [
    'string',
    template(`<p :class="'tw:bg-pink-500'" />`),
    [`2:12 error ${rawColors}`],
  ],
  [
    'array',
    template(`<p :class="[a, 'tw:bg-pink-500']" />`),
    [`2:16 error ${rawColors}`],
  ],
  [
    'object',
    template(`<p :class="{ 'tw:bg-pink-500': a }" />`),
    [`2:14 error ${rawColors}`],
  ],
  [
    'ternary',
    template(`<p :class="a ? '' : 'tw:bg-pink-500'" />`),
    [`2:21 error ${rawColors}`],
  ],
  [
    'template literal',
    template('<p :class="`${a} tw:bg-pink-500`" />'),
    [`2:16 error ${rawColors}`],
  ],
  [
    'class prop',
    template(`<A :icon-class="{ a: 'tw:bg-pink-500' }" />`),
    [`2:22 error ${rawColors}`],
  ],
  [
    'class in v-bind',
    template(`<p v-bind="{ class: 'tw:bg-pink-500' }" />`),
    [`2:21 error ${rawColors}`],
  ],
  [
    'constant',
    template('<p :class="a" :b="a" />', "const a = { 'tw:bg-pink-500': true }"),
    [`6:13 error ${rawColors}`],
  ],
  [
    'constant with the name of an item',
    template('<p :class="a" v-for="a in b" />', "const a = 'tw:bg-pink-500'"),
    [],
  ],
  [
    'color attribute',
    template('<path fill="#ff0000" />'),
    [`2:7 error ${rawColors}`],
  ],
  // no-arbitrary-values
  [
    'arbitrary value',
    template('<p\n  class="tw:flex\n    tw:h-[3px]"\n/>'),
    [`3:9 warning ${arbitraryValues}`],
  ],
  // Comments
  [
    'comment',
    template(
      `<!-- oxlint-disable-next-line ${clock} -- why -->\n{{ Date.now() }}`,
    ),
    [],
  ],
  [
    'comment with the name of ESLint',
    template(`<!-- eslint-disable-next-line ${clock} -->\n{{ Date.now() }}`),
    [],
  ],
  [
    'comment for a tag',
    template(
      `<!-- oxlint-disable-next-line ${rawColors} -- why -->\n<p\n  id="a"\n  class="tw:bg-pink-500"\n>\n  <b class="tw:bg-pink-500" />\n</p>`,
    ),
    [`7:12 error ${rawColors}`],
  ],
  [
    'comment in an expression',
    template(
      `<p\n  :class="[\n    // oxlint-disable-next-line ${rawColors}\n    'tw:bg-pink-500',\n    'tw:bg-pink-600',\n  ]"\n/>`,
    ),
    [`6:5 error ${rawColors}`],
  ],
  [
    'comment without use',
    template(
      `  <!-- oxlint-disable-next-line ${clock} -->\n  <p\n    id="a"\n    title="b"\n  />`,
    ),
    ['2:3 warning undefined'],
  ],
  [
    'comment for all that follows',
    template(
      `<!-- oxlint-disable ${clock} -- why -->\n{{ Date.now() }}`,
      'Date.now()',
    ),
    [`7:1 error ${clock}`],
  ],
  [
    'comment for all rules in an expression',
    template('<p :a="[/* eslint-disable */ Date.now()]" />', 'Date.now()'),
    [`6:1 error ${clock}`],
  ],
  // Files that cannot be read
  ['wrong template', template('<p>'), ['2:1 error undefined']],
  ['wrong script', template('', 'const = 1'), ['6:7 error undefined']],
]

describe('lintVueSources', () => {
  const found = new Map<string, string[]>()

  beforeAll(() => {
    const path = (i: number) => `src/components/ui/test/Case${i}.vue`
    const problems = lintVueSources(
      new Map(cases.map(([, source], i) => [path(i), source])),
    )
    cases.forEach(([name], i) =>
      found.set(
        name,
        problems
          .filter(({ file }) => file === path(i))
          .map((p) => `${p.line}:${p.column} ${p.severity} ${p.rule}`),
      ),
    )
  }, 60_000)

  it.each(cases)('%s', (name, _, expected) => {
    expect(found.get(name)).toEqual(expected)
  })

  it('only checks classes in src/components/ui', () => {
    const source = template('<p class="tw:bg-pink-500">{{ Date.now() }}</p>')
    const problems = lintVueSources(new Map([['src/views/Test.vue', source]]))
    expect(problems.map(({ rule }) => rule)).toEqual([clock])
  }, 60_000)
})

describe('main', () => {
  const file = 'src/components/ui/alert/UiAlert.vue'
  const oxlintGives = (stdout: string) =>
    vi.mocked(spawnSync).mockReturnValueOnce({
      pid: 1,
      output: [],
      stdout,
      stderr: 'why',
      status: 1,
      signal: null,
    })
  const result = (severity: string, number_of_files = 1) =>
    JSON.stringify({
      number_of_files,
      diagnostics: [{ message: 'Wrong', severity, filename: file, labels: [] }],
    })

  afterEach(() => vi.restoreAllMocks())

  it.each([
    ['error', 1],
    ['warning', 0],
  ])('gives the exit code for an %s', (severity, exitCode) => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.mocked(spawnSync).mockImplementationOnce((_, args) => {
      const folder = (args as string[]).at(-1)
      const stdout = result(severity).replace(file, `${folder}/${file}`)
      return { stdout } as ReturnType<typeof spawnSync>
    })
    expect(main([file])).toBe(exitCode)
    expect(log).toHaveBeenCalledWith(`${file}:1:1: ${severity}: Wrong`)
  })

  it('refuses a folder without .vue files', () => {
    expect(() => main(['lint'])).toThrow('No .vue files in: lint')
  })

  it('fails if Oxlint does not run', () => {
    oxlintGives('no JSON')
    expect(() => main([file])).toThrow('Oxlint did not run.\nno JSONwhy')
  })

  it('fails if Oxlint skips a file', () => {
    oxlintGives(result('warning', 0))
    expect(() => main([file])).toThrow('Oxlint read 0 of 1 files.')
  })
})

describe('findVueFiles', () => {
  it('gives paths in the project with forward slashes', () => {
    const files = findVueFiles(['src/components/ui/alert', 'src/App.vue'])
    expect(files).toContain('src/components/ui/alert/UiAlert.vue')
    expect(files).toContain('src/App.vue')
  })

  it('refuses a folder that does not exist', () => {
    expect(() => findVueFiles(['src/nothing'])).toThrow('src/nothing')
  })

  it('refuses a folder outside the project', () => {
    const outside = join(tmpdir(), 'lint-vue-test')
    mkdirSync(outside, { recursive: true })
    writeFileSync(join(outside, 'Test.vue'), '')
    expect(() => findVueFiles([outside])).toThrow('Not in the project')
    rmSync(outside, { recursive: true })
  })
})
