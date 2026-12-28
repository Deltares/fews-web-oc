import { defineConfig } from 'vite-plus'
import { federation } from '@module-federation/vite'
import {
  createWebOCConfig,
  federatedModuleFederationAdapter,
  uiPackageEntry,
} from './vite.shared.js'
import { lintConfig } from './lint/config.js'
import uiPackage from './packages/ui/package.json' with { type: 'json' }

export default defineConfig(({ mode }) => {
  const config = createWebOCConfig(mode, federatedModuleFederationAdapter, [
    federation({
      name: 'delft-fews-weboc',
      shared: {
        vue: { singleton: true },
        '@deltares/fews-web-oc-composables': { singleton: true },
        // The components of src/components/ui, for the micro frontends. They
        // bring their own dependencies (ui-sdk, TanStack Table, luxon), so
        // only the package itself is shared.
        '@deltares/fews-web-oc-ui': {
          singleton: true,
          import: uiPackageEntry,
          version: uiPackage.version,
          requiredVersion: `^${uiPackage.version}`,
        },
      },
    }),
  ])
  // The shared module above resolves to the source; an alias would bypass it
  const { '@deltares/fews-web-oc-ui': _source, ...alias } = config.resolve.alias
  return {
    ...config,
    resolve: { ...config.resolve, alias },
    lint: lintConfig,
    // `vp check` lints; Prettier formats, see `npm run format`
    check: { fmt: false },
  }
})
