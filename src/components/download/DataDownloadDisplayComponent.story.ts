import type { TopologyNode } from '@deltares/fews-pi-requests'
import { defineAsyncComponent, defineComponent, h } from 'vue'
import { configManager } from '@/services/application-config'

// It makes its webservice client when it is set up, after the URL is set
const DataDownloadDisplayComponent = defineAsyncComponent(
  () => import('./DataDownloadDisplayComponent.vue'),
)

const topologyNode = {
  id: 'download',
  name: 'Download',
  filterIds: ['measurements'],
  dataDownloadDisplay: {
    attributes: [{ id: 'region', name: 'Region' }],
  },
} as unknown as TopologyNode

/** The data download page; the test answers the requests to /test-fews */
export const Default = defineComponent(() => {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
  })
  return () => h(DataDownloadDisplayComponent, { topologyNode })
})
