import postcss, { type AtRule, type ChildNode } from 'postcss'
import type { Plugin } from 'vite-plus'

/** Declared first in the WebOC, see src/styles/layers.css */
export const layerName = 'fews-web-oc-ui'

/**
 * Puts a style sheet in one cascade layer. The WebOC declares that layer
 * before all others, so there the style sheet changes nothing: not the order
 * of utilities, nor tokens that a preset or the branding set. In other apps
 * their own styles, which are not in a layer, win over it.
 *
 * Outside it stay the `ui-sdk` layer, to which ui-sdk also adds styles while
 * running, and @property, which can't be in a layer.
 */
export function wrapInLayer(css: string): string {
  const root = postcss.parse(css)
  const outside: ChildNode[] = []
  const inside: ChildNode[] = []
  root.each((node) => {
    const isOutside =
      node.type === 'atrule' &&
      (node.name === 'property' ||
        (node.name === 'layer' && node.params === 'ui-sdk'))
    // The banner of Tailwind and the comments of the source
    if (node.type !== 'comment') (isOutside ? outside : inside).push(node)
  })
  const layer: AtRule = postcss.atRule({ name: 'layer', params: layerName })
  layer.append(inside)
  return postcss
    .root({
      nodes: [
        postcss.atRule({ name: 'layer', params: `ui-sdk, ${layerName}` }),
        ...outside,
        layer,
      ],
    })
    .toString()
}

/**
 * Builds src/style.css and the styles of the components to dist/style.css.
 * The import is added here and not in src/index.ts: the WebOC, which uses
 * that file as well, has its own style sheet.
 */
export function layeredStyleSheet(entry: string): Plugin {
  return {
    name: 'fews-web-oc-ui-css',
    transform: {
      order: 'pre',
      handler(code, id) {
        return id === entry ? `import './style.css'\n${code}` : null
      },
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        for (const [name, output] of Object.entries(bundle)) {
          if (output.type === 'asset' && name.endsWith('.css')) {
            output.source = wrapInLayer(String(output.source))
          }
        }
      },
    },
  }
}
