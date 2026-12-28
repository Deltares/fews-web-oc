import { resolve } from 'node:path'
import { build } from 'vite-plus'
import { describe, expect, it } from 'vite-plus/test'
import {
  forbiddenReason,
  packageBoundary,
  repositoryRoot,
} from '../../../packages/ui/build/boundary'
import { wrapInLayer } from '../../../packages/ui/build/css'

const reasonOf = (path: string) =>
  forbiddenReason(resolve(repositoryRoot, path))

async function buildEntry(code: string) {
  return build({
    configFile: false,
    logLevel: 'silent',
    resolve: { alias: { '@': resolve(repositoryRoot, 'src') } },
    plugins: [
      packageBoundary(),
      {
        name: 'fixture',
        resolveId: (source) => (source === 'fixture' ? '\0fixture' : null),
        load: (id) => (id === '\0fixture' ? code : null),
      },
    ],
    build: { write: false, rolldownOptions: { input: 'fixture' } },
  })
}

describe('the contents of @deltares/fews-web-oc-ui', () => {
  it.each([
    'src/components/ui/button/UiButton.vue',
    'src/components/ui/button/UiButton.vue?vue&type=script',
    'src/components/ui/layout/length.ts',
    'src/services/useBreakpoints/index.ts',
  ])('allows %s', (path) => {
    expect(reasonOf(path)).toBeUndefined()
  })

  it.each([
    'src/stores/config.ts',
    'src/plugins/i18n.ts',
    'src/router/index.ts',
    'src/components/ui/jsonforms/index.ts',
    'src/components/ui/layout/UiLayout.vue',
    'src/components/ui/drawer/UiNavigationDrawer.vue',
    'src/components/ui/button/UiButton.story.ts',
    'node_modules/luxon/build/es6/luxon.mjs',
  ])('rejects %s', (path) => {
    expect(reasonOf(path)).toBeDefined()
  })

  it('fails the build on app code', async () => {
    await expect(
      buildEntry("export { isShapeName } from '@/services/useShape'"),
    ).rejects.toThrow('src/services/useShape/index.ts is app code')
  })

  it('fails the build on a package that it does not depend on', async () => {
    await expect(
      buildEntry("export { defineStore } from 'pinia'"),
    ).rejects.toThrow('imports pinia')
  })

  it('keeps its dependencies external', async () => {
    await expect(
      buildEntry("export { DateTime } from 'luxon'"),
    ).resolves.toBeDefined()
  })
})

it('puts the style sheet in one layer', () => {
  const css = wrapInLayer(
    '/* banner */ @layer ui-sdk { a { top: 0 } } @property --x { syntax: "*"; inherits: false }' +
      ' @layer theme { :root { --ui-brand: red } } .b { top: 0 }',
  ).replace(/\s+/g, ' ')
  expect(css).toMatch(/^@layer ui-sdk, fews-web-oc-ui; ?@layer ui-sdk \{/)
  const [outside, inside] = css.split('@layer fews-web-oc-ui {')
  expect(outside).toContain('@property --x')
  expect(inside).toContain('--ui-brand: red')
  expect(inside).toContain('.b {')
})
