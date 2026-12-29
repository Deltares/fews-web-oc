import type { TopologyNode } from '@deltares/fews-pi-requests'
import {
  computed,
  defineAsyncComponent,
  defineComponent,
  h,
  onUnmounted,
  watchEffect,
  type PropType,
} from 'vue'
import AnalysisProductChart from '@/components/analysis/AnalysisProductChart.vue'
import MoreInfoSidePanel from '@/components/sidepanel/MoreInfoSidePanel.vue'
import SidePanelContent from '@/components/sidepanel/SidePanelContent.vue'
import type { ProductChart } from '@/lib/analysis'
import type { ReportDisplay } from '@/lib/products/documentDisplay'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { configManager } from '@/services/application-config'
import { systemTimeAuthority } from '@/services/system-time'
import { useDocumentDimmingFromUserSettings } from '@/services/useDocumentPaper/userSettings'
import type { ProductMetaDataType } from '@/services/useProducts/types'
import { useTheme } from '@/services/useTheme'
import ProductReportView from '@/views/ProductReportView.vue'
import ReportsDisplayView from '@/views/ReportsDisplayView.vue'

// The stores it imports read the configuration, which the story sets first
const DynamicReportWorkspace = defineAsyncComponent(
  () => import('@/components/reports/DynamicReportWorkspace.vue'),
)

type Theme = 'light' | 'dark'

const props = {
  theme: { type: String as PropType<Theme>, default: 'dark' },
  /** The document of a dynamic report; the test serves the others */
  html: { type: String, default: '' },
  /** The file of a product or of "More info" */
  file: { type: String, default: 'document.html' },
  /** The server of the documents, by default the one of the page */
  origin: { type: String, default: '' },
  height: { type: Number, default: 480 },
}

interface StoryProps {
  theme: Theme
  html: string
  file: string
  origin: string
  height: number
}

const productConfig = {
  id: 'bulletin',
  name: 'Bulletin',
  type: 'report',
  relativeViewPeriod: { unit: 'day', start: '-7', end: '0' },
  editPermissions: true,
  report: {
    archiveProduct: { id: 'bulletin', areaId: 'Basin', sourceId: 'Forecasts' },
  },
} as unknown as ReportDisplay

/** A display with a white document, in the theme of the whole page */
function createStory(content: (props: StoryProps) => unknown) {
  return defineComponent({
    props,
    setup(props) {
      const origin = props.origin || globalThis.location.origin
      configManager.update({ VITE_FEWS_WEBSERVICES_URL: `${origin}/test-fews` })
      systemTimeAuthority.setFallbackRunningNow(
        new Date('2026-12-25T02:00:00Z'),
      )
      const theme = useTheme()
      const initialSetting = theme.setting.value
      watchEffect(() => theme.setSetting(props.theme))
      onUnmounted(() => theme.setSetting(initialSetting))
      useDocumentDimmingFromUserSettings()

      return () =>
        h(
          'div',
          {
            style: `height: ${props.height}px; background: var(--ui-background); color: var(--ui-on-surface)`,
          },
          [content(props) as ReturnType<typeof h>],
        )
    },
  })
}

const reportSettings = getDefaultSettings()
reportSettings.report.reportName = true
reportSettings.report.analysisTimes = true
reportSettings.report.downloadReport = true

export const ServerReport = createStory(() =>
  h(ReportsDisplayView, {
    topologyNode: {
      id: 'reports',
      name: 'Reports',
      reportDisplay: { reports: [{ moduleInstanceId: 'Bulletin' }] },
    } as TopologyNode,
    settings: reportSettings,
  }),
)

export const Product = createStory(() =>
  h(ProductReportView, { config: productConfig }),
)

export const DynamicReport = createStory(({ html, height }) =>
  h(DynamicReportWorkspace, {
    html,
    displayId: 'forecast',
    settings: reportSettings,
    canEdit: true,
    showExport: true,
    style: `height: ${height}px`,
  }),
)

export const MoreInfo = createStory(({ file, height }) => [
  h('div', { id: 'main-side-panel', style: `height: ${height}px` }),
  h(SidePanelContent, { title: 'More info' }, () =>
    h(MoreInfoSidePanel, {
      topologyNode: { id: 'n', name: 'Node', documentFile: file },
    }),
  ),
])

/** The choice of the user is for all documents */
export const TwoDocuments = createStory(({ height }) => [
  h('div', { style: `height: ${height / 2}px` }, [h(ServerReport)]),
  h('div', { style: `height: ${height / 2}px` }, [h(Product)]),
])

export const Analysis = createStory(({ file }) => {
  const chart = computed(
    () =>
      ({
        id: 'product',
        type: 'product',
        title: 'Bulletin',
        product: {
          attributes: { name: 'Bulletin' },
          relativePathProducts: [file],
        } as unknown as ProductMetaDataType,
      }) as unknown as ProductChart,
  )
  return h(AnalysisProductChart, { chart: chart.value })
})
