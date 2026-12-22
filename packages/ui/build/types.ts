/**
 * Writes the type declarations to dist/types. They are those of the source,
 * with the `@/` alias and extensionless imports made relative paths with an
 * extension, so they resolve in any app and module resolution.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'

const packageRoot = resolve(import.meta.dirname, '..')
const types = resolve(packageRoot, 'dist/types')

execFileSync(
  process.execPath,
  [
    resolve(packageRoot, '../../node_modules/vue-tsc/bin/vue-tsc.js'),
    '-p',
    resolve(packageRoot, 'tsconfig.json'),
  ],
  { stdio: 'inherit' },
)

function resolveSpecifier(file: string, specifier: string): string {
  const target = specifier.startsWith('@/')
    ? resolve(types, 'src', specifier.slice(2))
    : resolve(dirname(file), specifier)
  const path = [target, `${target}/index`].find((candidate) =>
    existsSync(`${candidate}.d.ts`),
  )
  if (!path) throw new Error(`${file}: no declarations for ${specifier}`)
  const result = relative(dirname(file), path).replaceAll('\\', '/')
  return `${result.startsWith('.') ? '' : './'}${result}.js`
}

for (const name of globSync('**/*.d.ts', { cwd: types })) {
  const file = resolve(types, name)
  const source = readFileSync(file, 'utf8')
  const output = source.replace(
    /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])((?:@\/|\.\.?\/)[^"']+)\2/g,
    (_, start: string, quote: string, specifier: string) =>
      `${start}${quote}${resolveSpecifier(file, specifier)}${quote}`,
  )
  if (/["']@\//.test(output)) throw new Error(`${file} uses the @/ alias`)
  writeFileSync(file, output)
}
