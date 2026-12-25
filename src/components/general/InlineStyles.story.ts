import { defineComponent, h, ref } from 'vue'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import { defineCustomElements } from '@deltares/fews-ssd-webcomponent/loader'
import { dynamicReportExtensions } from '@/components/reports/dynamic/dynamicReportExtensions'
import EditReport from '@/components/reports/EditReport.vue'
import SsdComponent from '@/components/ssd/SsdComponent.vue'
import Product from '@/components/products/Product.vue'
import type { ProductMetaDataType } from '@/services/useProducts/types'
import { configManager } from '@/services/application-config'
import HtmlDisplay from './HtmlDisplay.vue'

/*
 * HTML and SVG with inline styles, as FEWS configurations have them. The
 * gallery has a Content Security Policy that blocks inline styles.
 */

const origin = globalThis.location.origin

/** The test serves the HTML */
export const Html = () => h(HtmlDisplay, { url: '/test-inline-styles.html' })

/** The test serves the product */
export const HtmlProduct = defineComponent({
  setup() {
    configManager.update({ VITE_FEWS_WEBSERVICES_URL: `${origin}/test-fews/` })
    const product = {
      attributes: { name: 'Bulletin' },
      relativePathProducts: ['bulletin.html'],
    } as unknown as ProductMetaDataType
    return () => h(Product, { product })
  },
})

/** The test serves the SVG */
export const Ssd = defineComponent({
  setup() {
    configManager.update({ VITE_FEWS_WEBSERVICES_URL: `${origin}/test-fews/` })
    defineCustomElements(globalThis.window)
    const time = ref(1)
    return () => [
      h('button', { onClick: () => time.value++ }, 'Next time'),
      h(SsdComponent, {
        src: `${origin}/test-fews/ssd?ssd=panel&time=${time.value}`,
      }),
    ]
  },
})

/** The editor of products, with the HTML that it saves */
export const ProductEditor = defineComponent({
  setup() {
    const html = ref(
      '<style>.warning { background-color: rgb(1, 2, 3) }</style>' +
        '<p class="warning" style="text-align: right">Dear ' +
        '<span style="color: rgb(4, 5, 6)">reader <span style="font-size: 30px">!</span></span>' +
        '<span style="font-weight: 700; font-style: italic">important</span></p>',
    )
    return () => [
      h(EditReport, {
        modelValue: html.value,
        'onUpdate:modelValue': (value?: string) => (html.value = value ?? ''),
      }),
      h('output', { 'data-testid': 'saved' }, html.value),
    ]
  },
})

const PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

/** The image view of the report editor, which can resize an image */
export const ReportImage = defineComponent({
  setup() {
    const editor = useEditor({
      extensions: dynamicReportExtensions,
      injectCSS: false,
      content: `<p><img src="${PIXEL}" alt="chart" width="40" height="30" style="width: 90px; border: 3px solid rgb(1, 2, 3)"></p>`,
    })
    return () => [
      h(EditorContent, { editor: editor.value }),
      h(
        'button',
        {
          onClick: () =>
            editor.value
              ?.chain()
              .setNodeSelection(1)
              .updateAttributes('image', { style: 'opacity: 0.5' })
              .run(),
        },
        'Change style',
      ),
    ]
  },
})
