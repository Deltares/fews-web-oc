import type { OxlintConfig } from 'vite-plus/lint'

/**
 * The rules of `vp lint`. Oxlint only reads the `<script>` of a .vue file, so
 * `scripts/lint-vue.ts` gives it the template as script, with these rules.
 */
export const lintConfig: OxlintConfig = {
  // Only the rules below, not the defaults of Oxlint
  plugins: [],
  categories: { correctness: 'off' },
  options: { reportUnusedDisableDirectives: 'warn' },
  jsPlugins: ['./lint/weboc-plugin.js', '@shadcn/lint'],
  settings: {
    shadcn: {
      ui: '@/components/ui',
      themeImports: ['^@ui-sdk/'],
    },
  },
  overrides: [
    {
      // @shadcn/lint only checks the ui-sdk.dev + Tailwind components in
      // src/components/ui. The Vuetify screens are not linted yet.
      files: ['src/components/ui/**/*.{ts,vue}'],
      rules: {
        // Existing components still contain arbitrary values; raise to 'error' once they are gone.
        'shadcn/no-arbitrary-values': 'warn',
        'shadcn/no-raw-colors': 'error',
      },
    },
    {
      files: ['src/{components,views,lib}/**/*.{ts,vue}'],
      excludeFiles: ['**/*.{test,spec,story,stories,cy}.ts'],
      rules: { 'weboc/no-computer-clock': 'error' },
    },
  ],
}
