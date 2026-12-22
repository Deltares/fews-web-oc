import { defineComponent, h } from 'vue'
import ProductsBrowserTable from './ProductsBrowserTable.vue'
import { configManager } from '@/services/application-config'
import type { ProductMetaDataType } from '@/services/useProducts/types'

const products: ProductMetaDataType[] = ['Summary.pdf', 'Forecast.png'].map(
  (key) => ({
    key,
    version: '1',
    areaId: 'Basin',
    sourceId: 'Forecasts',
    relativePathMetaDataFile: key + '.xml',
    relativePathProducts: [key],
    dataSetCreationTime: '2026-01-01T10:00:00Z',
    timeZero: '2026-01-01T09:00:00Z',
    attributes: { name: key, author: 'Alex' },
  }),
)

export const Reports = defineComponent(() => {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews/`,
  })
  return () =>
    h(ProductsBrowserTable, {
      products,
      config: {
        type: 'table',
        preview: false,
        headers: [
          { attribute: 'name', title: 'Name' },
          { attribute: 'author', title: 'Author' },
        ],
      },
    })
})
