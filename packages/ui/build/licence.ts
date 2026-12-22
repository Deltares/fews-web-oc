/** The licence of the repository, for the package on npm (not committed) */
import { copyFileSync } from 'node:fs'
import { resolve } from 'node:path'

const packageRoot = resolve(import.meta.dirname, '..')
copyFileSync(
  resolve(packageRoot, '../../LICENSE'),
  resolve(packageRoot, 'LICENSE'),
)
