import { defineComponent, h } from 'vue'
import UploadProductForm from './UploadProductForm.vue'

/** The form as the last row of the table of products */
export const Upload = defineComponent(
  () => () =>
    h('table', { style: { width: '100%' } }, [
      h('tbody', [
        h(UploadProductForm, {
          type: 'upload',
          viewPeriod: {},
        }),
      ]),
    ]),
)
