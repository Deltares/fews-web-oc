import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { OxlintConfig } from 'vite-plus/lint'

import { lintConfig } from '../lint/config.ts'
import { VueParseError, vueToScript } from '../lint/vue-script.ts'
import type { VueScript } from '../lint/vue-script.ts'

/*
 * Checks .vue files with the Oxlint rules of lint/config.ts, also in their
 * template. Oxlint reads a copy of each file with the template as script.
 *
 * node scripts/lint-vue.ts src/components src/views
 */

export interface Problem {
  /** Relative to the project, with forward slashes */
  file: string
  line: number
  column: number
  severity: 'error' | 'warning'
  message: string
  /** Not there if the file cannot be read */
  rule?: string
}

interface OxlintResult {
  number_of_files: number
  diagnostics: {
    message: string
    severity: string
    filename: string
    code?: string
    labels: { span: { line: number; column: number } }[]
  }[]
}

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** All .vue files in these folders of the project, or the files themselves */
export function findVueFiles(paths: string[]): string[] {
  const files = paths.flatMap((path) => {
    const fullPath = resolve(projectRoot, path)
    if (statSync(fullPath).isFile()) return [fullPath]
    return readdirSync(fullPath, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.vue'))
      .map((file) => join(fullPath, file))
  })
  const projectPaths = [...new Set(files.map(toProjectPath))].sort()
  // The copy of a file outside the project would be outside the temporary folder
  const outside = projectPaths.find((p) => p.startsWith('../') || isAbsolute(p))
  if (outside) throw new Error(`Not in the project: ${outside}`)
  return projectPaths
}

/** The problems in these files; `sources` has their text by project path */
export function lintVueSources(sources: Map<string, string>): Problem[] {
  const problems: Problem[] = []
  const scripts = new Map<string, VueScript>()
  for (const [file, source] of sources) {
    try {
      scripts.set(file, vueToScript(source, file))
    } catch (error) {
      if (!(error instanceof VueParseError)) throw error
      const { message, position } = error
      problems.push({ file, ...position, severity: 'error', message })
    }
  }
  if (scripts.size) problems.push(...lintScripts(scripts))
  return problems.sort(
    (a, b) =>
      a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column,
  )
}

function lintScripts(scripts: Map<string, VueScript>): Problem[] {
  // In the project, because @shadcn/lint looks for the theme from there
  const cache = join(projectRoot, 'node_modules', '.cache')
  mkdirSync(cache, { recursive: true })
  const folder = mkdtempSync(join(cache, 'lint-vue-'))
  try {
    for (const [file, { code }] of scripts) {
      const path = join(folder, file)
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, code)
    }
    // The paths in the configuration are relative to its own folder
    const config: OxlintConfig = {
      ...lintConfig,
      jsPlugins: lintConfig.jsPlugins?.map((plugin) =>
        typeof plugin === 'string' && plugin.startsWith('.')
          ? resolve(projectRoot, plugin)
          : plugin,
      ),
    }
    const configPath = join(folder, '.oxlintrc.json')
    writeFileSync(configPath, JSON.stringify(config))

    const result = runOxlint(configPath, folder)
    if (result.number_of_files !== scripts.size) {
      throw new Error(
        `Oxlint read ${result.number_of_files} of ${scripts.size} files.`,
      )
    }
    return result.diagnostics.map((diagnostic) => {
      const { message, severity, filename, code } = diagnostic
      const file = toSlashes(relative(folder, resolve(projectRoot, filename)))
      const { line, column } = diagnostic.labels[0]?.span ?? {
        line: 1,
        column: 1,
      }
      return {
        file,
        ...scripts.get(file)!.sourcePosition(line, column),
        severity: severity === 'error' ? 'error' : 'warning',
        message,
        rule: code?.replace(/^(.+)\((.+)\)$/, '$1/$2'),
      }
    })
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

function runOxlint(configPath: string, folder: string): OxlintResult {
  const vp = join(projectRoot, 'node_modules', 'vite-plus', 'bin', 'vp')
  const { stdout, stderr, error } = spawnSync(
    process.execPath,
    [vp, 'lint', '-c', configPath, '--no-ignore', '-f', 'json', folder],
    { cwd: projectRoot, encoding: 'utf8', maxBuffer: 2 ** 28 },
  )
  if (error) throw error
  try {
    return JSON.parse(stdout)
  } catch {
    throw new Error(`Oxlint did not run.\n${stdout}${stderr}`)
  }
}

function toProjectPath(path: string): string {
  return toSlashes(relative(projectRoot, path))
}

function toSlashes(path: string): string {
  return path.replaceAll('\\', '/')
}

/** Prints the problems and gives the exit code */
export function main(paths: string[]): number {
  const files = findVueFiles(paths)
  if (!files.length) throw new Error(`No .vue files in: ${paths.join(' ')}`)
  const sources = new Map(
    files.map((file) => [file, readFileSync(join(projectRoot, file), 'utf8')]),
  )
  const problems = lintVueSources(sources)
  for (const { file, line, column, severity, message, rule } of problems) {
    const suffix = rule ? ` [${rule}]` : ''
    console.log(`${file}:${line}:${column}: ${severity}: ${message}${suffix}`)
  }
  const errors = problems.filter(({ severity }) => severity === 'error').length
  const warnings = problems.length - errors
  console.log(
    `\n${files.length} .vue files: ${errors} errors, ${warnings} warnings`,
  )
  return errors ? 1 : 0
}

if (import.meta.main) {
  // Ctrl+C stops Oxlint, and then this script removes the copies
  process.once('SIGINT', () => {})
  process.exitCode = main(process.argv.slice(2))
}
