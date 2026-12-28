import { plugin as shadcn } from '@shadcn/lint'
import tsParser from '@typescript-eslint/parser'
import { defineConfig } from 'eslint/config'
import vue from 'eslint-plugin-vue'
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

// Data is about the time of FEWS, which can differ from the computer, e.g. in
// a replay or training
const message =
  "This is the clock of the computer. For data use the FEWS time: systemTimeAuthority.now() or useNowDefault. A timer, animation or cache age is an exception: say so in an 'eslint-disable-next-line no-restricted-syntax -- why' comment."
const computerClock = [
  // new Date(), also as new globalThis.Date()
  'NewExpression:matches([callee.name="Date"], [callee.property.name="Date"])[arguments.length=0]',
  // Date() without new is the time of now, whatever it is given
  'CallExpression:matches([callee.name="Date"], [callee.property.name="Date"])',
  'MemberExpression:matches([object.name="Date"], [object.property.name="Date"])[property.name="now"]',
  'CallExpression[callee.object.name="DateTime"][callee.property.name=/^(now|local|utc)$/][arguments.length=0]',
  // DateTime.local({ zone }) with options only
  'CallExpression[callee.object.name="DateTime"][callee.property.name=/^(local|utc)$/][arguments.length=1][arguments.0.type="ObjectExpression"]',
].map((selector) => ({ selector, message }))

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
  {
    files: ['src/{components,views,lib}/**/*.{ts,vue}'],
    ignores: ['**/*.{test,spec,story,stories,cy}.ts'],
    rules: { 'no-restricted-syntax': ['error', ...computerClock] },
  },
  {
    files: ['src/{components,views,lib}/**/*.ts'],
    languageOptions: { parser: tsParser },
  },
  {
    // Also in the templates
    files: ['src/{components,views,lib}/**/*.vue'],
    languageOptions: {
      parser: vueParser,
      parserOptions: { parser: tsParser },
    },
    plugins: { vue },
    rules: { 'vue/no-restricted-syntax': ['error', ...computerClock] },
  },
])
