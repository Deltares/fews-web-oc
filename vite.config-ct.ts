// playwright/vite.config.ts
import { defineConfig, type Connect, type Plugin } from 'vite-plus'
import { readFile } from 'node:fs/promises'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import tailwindcss from '@tailwindcss/vite'
import { resolve, sep } from 'node:path'
import { cspNonceMeta, devStyleSource } from './vite.shared'

/** Outside the 517x range Vite falls back to when 5173 is in use */
const DEFAULT_PORT = 6173

/** The port that is asked for, if any */
function getRequestedPort(): number | undefined {
  const value = process.env.CT_SERVER_PORT
  if (!value) return undefined
  const port = Number(value)
  // Not the default instead: the server there can be of another worktree
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`CT_SERVER_PORT is not a port number: "${value}"`)
  }
  return port
}

const requestedPort = getRequestedPort()
export const CT_SERVER_PORT = requestedPort ?? DEFAULT_PORT
export const IS_CT_PORT_REQUESTED = requestedPort !== undefined

/**
 * Serve the CSS files in tests/fixtures/dynamic-report/static as FEWS static
 * resources, for the DynamicReportContent stories.
 */
function fewsStaticResources(): Plugin {
  const prefix = '/test-fews/rest/fewspiservice/v1/resources/static/'
  const root = resolve(
    import.meta.dirname,
    'tests/fixtures/dynamic-report/static',
  )
  const serve: Connect.NextHandleFunction = async (req, res, next) => {
    let path: string
    try {
      path = decodeURIComponent(req.url?.split('?')[0] ?? '')
    } catch {
      return next()
    }
    if (!path.startsWith(prefix) || !path.endsWith('.css')) return next()
    const file = resolve(root, path.slice(prefix.length))
    // Do not serve files outside the fixtures folder
    if (!file.startsWith(root + sep)) return next()
    try {
      const css = await readFile(file)
      res.setHeader('Content-Type', 'text/css')
      res.end(css)
    } catch {
      next()
    }
  }
  return {
    name: 'fews-static-resources',
    configureServer: (server) => void server.middlewares.use(serve),
    configurePreviewServer: (server) => void server.middlewares.use(serve),
  }
}

/**
 * Serves the built gallery with little work for each test: the browser keeps
 * its files, and they are not compressed.
 */
function serveBuiltAssets(): Plugin {
  return {
    name: 'serve-built-assets',
    configurePreviewServer: (server) =>
      void server.middlewares.use((req, res, next) => {
        // Vite preview compresses each response again, also on localhost
        delete req.headers['accept-encoding']
        if (req.url?.startsWith('/assets/')) {
          // Vite preview sets no-cache itself, after this
          const setHeader = res.setHeader.bind(res)
          res.setHeader = (name, value) =>
            setHeader(
              name,
              name.toLowerCase() === 'cache-control'
                ? 'max-age=31536000, immutable'
                : value,
            )
        }
        next()
      }),
  }
}

export default defineConfig({
  // Do not load the local .env files, e.g. an .env.development that enables
  // authentication. The stories configure what they need themselves.
  envDir: false,
  server: {
    port: CT_SERVER_PORT,
    // Fail instead of moving to another port that Playwright does not know
    strictPort: true,
    // Like production: without 'unsafe-inline', so a component that needs it
    // fails its tests. The nonce is for the <style> elements of Vite.
    headers: {
      'content-security-policy': `style-src 'self' ${devStyleSource}`,
    },
    // Compile the stories and find their dependencies at startup. Otherwise
    // parallel workers each wait on a cold compile, and a dependency found
    // mid-run makes Vite reload the pages of tests that are running.
    warmup: {
      clientFiles: [
        './playwright/gallery/main.ts',
        './src/**/*.story.{ts,js,vue}',
      ],
    },
  },
  // The built gallery, see `webServer` in playwright-ct.config.ts
  build: {
    outDir: 'dist-ct',
    reportCompressedSize: false,
    // Minified CSS draws a few pixels differently from the screenshots
    cssMinify: false,
    rolldownOptions: {
      input: 'playwright/gallery/index.html',
      output: {
        // Every file that a page loads costs time in each test, so put what
        // most stories use in one file. With a lower count this file includes
        // MapLibre, and its styles then apply to stories without a map.
        codeSplitting: {
          groups: [
            {
              name: 'shared',
              test: /\.(js|mjs|ts|vue)$/,
              minShareCount: 25,
            },
          ],
        },
        // Otherwise modules in the shared file run before what they import
        strictExecutionOrder: true,
      },
    },
  },
  preview: {
    port: CT_SERVER_PORT,
    strictPort: true,
    headers: { 'content-security-policy': "style-src 'self'" },
  },
  plugins: [
    fewsStaticResources(),
    serveBuiltAssets(),
    cspNonceMeta(),
    tailwindcss(),
    vue({
      // Keeps the `setupState` of components in the built gallery, which the
      // TimeSeriesComponent story uses to start an edit
      features: { prodDevtools: true },
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag === 'schematic-status-display',
          // ...
        },
      },
    }),
    vuetify(),
  ],
  optimizeDeps: {
    exclude: ['@deltares/fews-ssd-webcomponent', 'vuetify'],
  },
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, './src'),
      '@deltares/fews-web-oc-ui': resolve(
        import.meta.dirname,
        './packages/ui/src/index.ts',
      ),
      '@weboc/module-federation': resolve(
        import.meta.dirname,
        './src/lib/moduleFederation/standalone.ts',
      ),
      'vuetify/labs/VNumberInput': resolve(
        import.meta.dirname,
        'node_modules/vuetify/lib/components/VNumberInput/index.js',
      ),
      'vuetify/labs/VTimePicker': resolve(
        import.meta.dirname,
        'node_modules/vuetify/lib/components/VTimePicker/index.js',
      ),
      'vuetify/labs/VStepperVertical': resolve(
        import.meta.dirname,
        'node_modules/vuetify/lib/components/VStepperVertical/index.js',
      ),
    },
  },
})
