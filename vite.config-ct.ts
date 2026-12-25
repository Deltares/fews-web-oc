// playwright/vite.config.ts
import { defineConfig, type Connect, type Plugin } from 'vite'
import { readFile } from 'node:fs/promises'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import tailwindcss from '@tailwindcss/vite'
import { resolve, sep } from 'node:path'
import { cspNonceMeta, devStyleSource } from './vite.shared'

/** Outside the 517x range Vite falls back to when 5173 is in use */
export const CT_SERVER_PORT = 6173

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

/** Lets the browser keep the files of the built gallery between the tests */
function cacheBuiltAssets(): Plugin {
  return {
    name: 'cache-built-assets',
    configurePreviewServer: (server) =>
      void server.middlewares.use((req, res, next) => {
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
    // Only served from this machine: a fast build with readable stack traces
    minify: false,
    reportCompressedSize: false,
    rolldownOptions: { input: 'playwright/gallery/index.html' },
  },
  preview: {
    port: CT_SERVER_PORT,
    strictPort: true,
    headers: { 'content-security-policy': "style-src 'self'" },
  },
  plugins: [
    fewsStaticResources(),
    cacheBuiltAssets(),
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
