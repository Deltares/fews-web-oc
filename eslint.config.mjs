import { plugin as shadcn } from '@shadcn/lint'
import tsParser from '@typescript-eslint/parser'
import { defineConfig } from 'eslint/config'
import vueParser from 'vue-eslint-parser'

// @shadcn/lint only checks the ui-sdk.dev + Tailwind components in
// src/components/ui. The Vuetify screens are not linted yet.
const settings = {
  shadcn: {
    ui: '@/components/ui',
    themeImports: ['^@ui-sdk/'],
  },
}

const rules = {
  // Existing components still contain arbitrary values; raise to 'error' once they are gone.
  'shadcn/no-arbitrary-values': 'warn',
  'shadcn/no-raw-colors': 'error',
}

export default defineConfig([
  {
    files: ['src/components/ui/**/*.vue'],
    languageOptions: {
      parser: vueParser,
      parserOptions: { parser: tsParser },
    },
    plugins: { shadcn },
    settings,
    rules,
  },
  {
    files: ['src/components/ui/**/*.ts'],
    languageOptions: { parser: tsParser },
    plugins: { shadcn },
    settings,
    rules,
  },
])
