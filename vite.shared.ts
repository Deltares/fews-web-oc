import tailwindcss from '@tailwindcss/vite'
import { loadEnv, type Plugin, type PluginOption } from 'vite-plus'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import { configDefaults } from 'vite-plus'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const GIT_CANDIDATE_PATHS =
  process.platform === 'win32'
    ? [
        'C:/Program Files/Git/cmd/git.exe',
        'C:/Program Files/Git/bin/git.exe',
        'C:/Program Files (x86)/Git/cmd/git.exe',
      ]
    : ['/usr/bin/git', '/usr/local/bin/git']

function runGit(args: string[], fallback = ''): string {
  try {
    const gitPath =
      process.env.GIT_EXECUTABLE ??
      GIT_CANDIDATE_PATHS.find((path) => existsSync(path))
    if (!gitPath) return fallback
    return execFileSync(gitPath, args, { encoding: 'utf8' }).trim()
  } catch {
    return fallback
  }
}

const commitHash = runGit(['rev-parse', '--short', 'HEAD'], 'unknown')
const commitTag = runGit(['tag', '--points-at', 'HEAD'])
const buildDate = new Date().toISOString()

const localhostURLs = [
  `ws://localhost:*`,
  `http://localhost:*`,
  `https://localhost:*`,
  `ws://127.0.0.1:*`,
  `http://127.0.0.1:*`,
  `https://127.0.0.1:*`,
].join(' ')

// CSP sources are origins: drop the path of the webservices URL. A relative URL
// (dev server proxy) needs no source, as 'self' covers it.
function cspOrigin(url?: string): string {
  if (!url || url.startsWith('/')) return ''
  return new URL(url).origin
}

/**
 * Preloads the MDI webfont (@mdi/font, imported in src/plugins/vuetify.ts),
 * so icons do not appear late: without it the browser only requests the
 * font when the first icon is drawn, after the CSS and the scripts.
 */
export function mdiFontPreload(): Plugin {
  // The URL as the style sheet has it (with its ?v= query), so the preloaded
  // font is the one the @font-face uses
  const fontUrl =
    /url\(["']?(\/[^)"']*materialdesignicons-webfont[^)"']*\.woff2[^)"']*)["']?\)/
  let base = '/'
  return {
    name: 'weboc-mdi-font-preload',
    apply: 'build',
    configResolved(config) {
      base = config.base
    },
    transformIndexHtml: {
      // After Vite added the style sheets, so only pages that load the font
      // (not the error page) preload it
      order: 'post',
      handler(html, ctx) {
        const styleSheets = new Set(
          [
            ...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g),
          ].map((match) => match[1]),
        )
        const href = Object.values(ctx.bundle ?? {})
          .filter(
            (file) =>
              file.type === 'asset' &&
              styleSheets.has(`${base}${file.fileName}`),
          )
          .map(
            (file) =>
              fontUrl.exec(String((file as { source: unknown }).source))?.[1],
          )
          .find((url) => url !== undefined)
        if (!href) return []
        return [
          {
            tag: 'link',
            attrs: {
              rel: 'preload',
              href,
              as: 'font',
              type: 'font/woff2',
              crossorigin: '',
            },
            injectTo: 'head',
          },
        ]
      },
    },
  }
}

// Vite adds style sheets as <style> elements in development only
const DEV_STYLE_NONCE = 'weboc-dev'

/** The `style-src` source for the <style> elements of the Vite dev server */
export const devStyleSource = `'nonce-${DEV_STYLE_NONCE}'`

/**
 * Lets ui-sdk work with a Content Security Policy without 'unsafe-inline' in
 * `style-src`: with this tag, without a nonce, it uses constructed style
 * sheets instead of <style> elements. The dev server has a nonce for Vite.
 */
export function cspNonceMeta(): Plugin {
  let isBuild = true
  return {
    name: 'weboc-csp-nonce-meta',
    configResolved(config) {
      isBuild = config.command === 'build'
    },
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: {
          property: 'csp-nonce',
          ...(isBuild ? {} : { nonce: DEV_STYLE_NONCE }),
        },
        injectTo: 'head-prepend',
      },
    ],
  }
}

export const federatedModuleFederationAdapter =
  './src/lib/moduleFederation/index.ts'

/** The public entry of @deltares/fews-web-oc-ui: source, not its build */
export const uiPackageEntry = resolve(
  import.meta.dirname,
  'packages/ui/src/index.ts',
)

// https://vitejs.dev/config/
export function createWebOCConfig(
  mode: string,
  moduleFederationAdapter: string,
  additionalPlugins: PluginOption[] = [],
) {
  const env = loadEnv(mode, process.cwd(), '')
  const fewsOrigin = cspOrigin(env.VITE_FEWS_WEBSERVICES_URL)

  /** @param styleSource An extra source for `style-src` */
  const contentSecurityPolicy = (styleSource = '') =>
    [
      `default-src 'none'`,
      `manifest-src 'self' ${fewsOrigin}`,
      [
        `font-src`,
        `'self'`,
        `${fewsOrigin}`,
        `${env.DEV_CSP_FONT_SRC ?? ''}`,
        localhostURLs,
      ].join(' '),
      `img-src 'self' data: blob: ${fewsOrigin} ${env.DEV_CSP_IMG_SRC ?? ''}`, // FEWS webservices
      `media-src 'self' ${env.DEV_CSP_MEDIA_SRC ?? ''}`,
      [
        `script-src`,
        `'self'`,
        `blob:`,
        `'wasm-unsafe-eval'`, // smart query language model
        `${env.DEV_CSP_SCRIPT_SRC ?? ''}`,
        localhostURLs,
      ].join(' '),
      [
        `style-src`,
        `'self'`,
        `${fewsOrigin}`,
        `${env.DEV_CSP_STYLE_SRC ?? ''}`,
        styleSource,
      ].join(' '),
      `worker-src 'self' blob: ${env.DEV_CSP_WORKER_SRC ?? ''}`, // maplibre-gl
      [
        `connect-src`,
        `'self'`,
        `https://basemaps.cartocdn.com`,
        `https://*.basemaps.cartocdn.com`,
        `https://login.microsoftonline.com`,
        `${fewsOrigin}`,
        `${env.DEV_CSP_CONNECT_SRC ?? ''}`,
        localhostURLs,
      ].join(' '), // FEWS webservices, Authentication, Basemaps
      [
        `frame-src`,
        `'self'`,
        `blob:`,
        `${fewsOrigin}`,
        `${env.DEV_CSP_FRAME_SRC ?? ''}`,
      ].join(' '),
    ].join('; ')

  return {
    define: {
      __GIT_HASH__: JSON.stringify(commitHash),
      __GIT_TAG__: JSON.stringify(commitTag),
      __BUILD_DATE__: JSON.stringify(buildDate),
    },
    build: {
      emptyOutDir: true,
      rolldownOptions: {
        input: {
          main: resolve(import.meta.dirname, 'index.html'),
          error: resolve(import.meta.dirname, 'error/index.html'),
        },
      },
    },
    server: {
      port: 5173,
      watch: { ignored: ['**/.worktrees/**'] },
      proxy: {
        '/FewsWebServices/': {
          target: env.DEV_SERVER_PROXY_FEWS_PI,
          changeOrigin: true,
          // Basic auth credentials as "user:password"
          auth: env.DEV_SERVER_PROXY_AUTH || undefined,
        },
      },
      headers: {
        'content-security-policy': contentSecurityPolicy(devStyleSource),
      },
    },
    preview: {
      headers: { 'content-security-policy': contentSecurityPolicy() },
    },
    resolve: {
      alias: {
        '@weboc/module-federation': resolve(
          import.meta.dirname,
          moduleFederationAdapter,
        ),
        '@': resolve(import.meta.dirname, './src'),
        // The WebOC is the source of the package, see packages/ui
        '@deltares/fews-web-oc-ui': uiPackageEntry,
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
    plugins: [
      tailwindcss(),
      mdiFontPreload(),
      cspNonceMeta(),
      vue({
        template: {
          compilerOptions: {
            isCustomElement: (tag) => tag === 'schematic-status-display',
            // ...
          },
        },
      }),
      ...additionalPlugins,
      mode === 'production'
        ? vuetify({
            styles: {
              configFile:
                resolve(import.meta.dirname, './src') + '/styles/settings.scss',
            },
          })
        : vuetify(),
    ],
    optimizeDeps: {
      exclude: ['@deltares/fews-ssd-webcomponent', 'vuetify'],
    },
    test: {
      include: ['**/*.test.?(c|m)[jt]s?(x)'],
      exclude: [...configDefaults.exclude, '**/.worktrees/**'],
    },
  }
}
