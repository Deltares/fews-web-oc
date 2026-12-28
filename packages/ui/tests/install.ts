/**
 * Installs the packed package (build it first: the .npmrc of the repository
 * turns off the prepack script) in a copy of fixture/, outside the repository
 * so nothing resolves to the packages of the WebOC, then checks its types and
 * builds it as an app and as a micro frontend. The tools have the versions
 * of the WebOC.
 */
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { fixtureRoot, remoteUrl } from './paths.ts'

const packageRoot = resolve(import.meta.dirname, '..')
const repositoryRoot = resolve(packageRoot, '../..')

function run(command: string, args: string[], cwd: string): string {
  return execFileSync(command, args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, REMOTE_BASE: `${remoteUrl}/` },
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'inherit'],
  })
}

function installedVersion(name: string): string {
  const path = resolve(repositoryRoot, 'node_modules', name, 'package.json')
  const manifest = JSON.parse(readFileSync(path, 'utf8'))
  // The `vite` of Vite+ has a version of its own; other apps use Vite itself
  return manifest.bundledVersions?.[name] ?? manifest.version
}

rmSync(fixtureRoot, { recursive: true, force: true })
mkdirSync(fixtureRoot, { recursive: true })
cpSync(resolve(packageRoot, 'fixture'), fixtureRoot, { recursive: true })

const [{ filename }] = JSON.parse(
  run(
    'npm',
    ['pack', '--json', '--silent', '--pack-destination', fixtureRoot],
    packageRoot,
  ).replace(/^[^[]*(?=\[\s*\{)/, ''),
) as { filename: string }[]

const tools = [
  '@mdi/font',
  '@module-federation/vite',
  '@vitejs/plugin-vue',
  'typescript',
  'vite',
  'vue',
  'vue-tsc',
]
const flags = ['--ignore-scripts', '--no-audit', '--no-fund']
run(
  'npm',
  [
    'install',
    ...flags,
    `./${filename}`,
    ...tools.map((name) => `${name}@${installedVersion(name)}`),
  ],
  fixtureRoot,
)
for (const script of ['type-check', 'build', 'build:remote']) {
  try {
    console.log(run('npm', ['run', script], fixtureRoot))
  } catch (error) {
    console.error((error as { stdout?: string }).stdout ?? error)
    process.exit(1)
  }
}
