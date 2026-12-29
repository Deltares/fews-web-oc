import { readFileSync } from 'node:fs'
import { isAbsolute, relative, resolve } from 'node:path'
import type { Plugin } from 'vite-plus'

export const packageRoot = resolve(import.meta.dirname, '..')
export const repositoryRoot = resolve(packageRoot, '../..')

/**
 * The app modules the package may contain, besides the components. Only add
 * modules without state of the app: no stores, router, configuration or
 * messages. What the components need from the app goes through `configureUi`.
 */
const allowedAppModules = [
  // Tailwind's breakpoints and media queries of the window
  'src/services/useBreakpoints/index.ts',
  // Whether an element is a field to type in
  'src/lib/shortcuts/keyTargets.ts',
  // Parses an icon name
  'src/lib/icons/index.ts',
]

/** Parts of src/components/ui that are for the WebOC only */
const excludedComponents = [
  /^src\/components\/ui\/(jsonforms|drawer)\//,
  // The length helper is used elsewhere
  /^src\/components\/ui\/layout\/(?!length\.ts$)/,
  /\.story\.\w+$/,
  /^src\/components\/ui\/story\w+\.ts$/,
]

/** Why a module must not be in the package, or undefined if it may */
export function forbiddenReason(id: string): string | undefined {
  const file = id.split('?')[0].replace(/^\0/, '')
  if (!isAbsolute(file)) return undefined
  const path = relative(repositoryRoot, file).replaceAll('\\', '/')
  if (path.startsWith('packages/ui/src/')) return undefined
  if (path.startsWith('src/components/ui/')) {
    return excludedComponents.some((pattern) => pattern.test(path))
      ? `${path} is not part of the package`
      : undefined
  }
  if (allowedAppModules.includes(path)) return undefined
  if (path.includes('node_modules/')) {
    return `${path} would be bundled: add it to the dependencies`
  }
  return `${path} is app code`
}

function packageNameOf(source: string): string {
  return source
    .split('/')
    .slice(0, source.startsWith('@') ? 2 : 1)
    .join('/')
}

type Manifest = Record<
  'dependencies' | 'devDependencies' | 'peerDependencies',
  Record<string, string> | undefined
>

function readManifest(root: string): Manifest {
  return JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
}

/**
 * Keeps the dependencies of the package external, and fails the build when
 * the public entry reaches app code or a package it does not declare.
 */
export function packageBoundary(): Plugin {
  const { dependencies = {}, peerDependencies = {} } = readManifest(packageRoot)
  const app = readManifest(repositoryRoot)
  return {
    name: 'fews-web-oc-ui-boundary',
    enforce: 'pre',
    buildStart() {
      // The package is built from the source and the packages of the WebOC
      for (const [name, range] of Object.entries(dependencies)) {
        if (app.dependencies?.[name] !== range) {
          this.error(
            `${name} is ${range} in packages/ui and ` +
              `${app.dependencies?.[name]} in the WebOC`,
          )
        }
      }
    },
    resolveId(source, importer) {
      const isPackage = /^(@[\w-]+\/)?[\w][\w.-]*(\/.*)?$/.test(source)
      if (!importer || !isPackage) return null
      const name = packageNameOf(source)
      if (name in dependencies || name in peerDependencies) {
        return { id: source, external: true }
      }
      this.error(
        `${importer} imports ${source}, which @deltares/fews-web-oc-ui ` +
          'does not depend on',
      )
    },
    moduleParsed({ id, importers }) {
      const reason = forbiddenReason(id)
      if (reason) {
        this.error(`${reason}; imported by ${importers.join(', ')}`)
      }
    },
  }
}
