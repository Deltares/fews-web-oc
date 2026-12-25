import Image from '@tiptap/extension-image'

export const CustomImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),

      alt: {
        parseHTML: (element) => element.getAttribute('alt'),
      },

      src: {
        parseHTML: (element) => element.getAttribute('src'),
      },

      width: {
        parseHTML: (element) => element.getAttribute('width'),
      },

      height: {
        parseHTML: (element) => element.getAttribute('height'),
      },
    }
  },

  // With `resize` the node view of Tiptap sets a style attribute, which a
  // strict style-src Content Security Policy blocks
  addNodeView() {
    const createNodeView = this.parent?.()
    if (!createNodeView) return null
    return (props) => {
      const { style, ...HTMLAttributes } = props.HTMLAttributes
      const nodeView = createNodeView({ ...props, HTMLAttributes })
      const image = (nodeView.dom as HTMLElement).querySelector('img')
      if (!image) return nodeView

      // The size that the node view set wins
      if (style) image.style.cssText = `${style};${image.style.cssText}`
      const update = nodeView.update?.bind(nodeView)
      if (update) {
        nodeView.update = (...args) => {
          const isUpdated = update(...args)
          const css = image.getAttribute('style')
          if (isUpdated && css) image.style.cssText = css
          return isUpdated
        }
      }
      return nodeView
    }
  },
})

export default CustomImage
