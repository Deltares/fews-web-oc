import { defineAsyncComponent, defineComponent, h, ref } from 'vue'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import type { DisplayConfig } from '@/lib/display/DisplayConfig'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import { configManager } from '@/services/application-config'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'

const TimeSeriesWindowComponent = defineAsyncComponent(
  () => import('./TimeSeriesWindowComponent.vue'),
)

/** The toolbar with all panels; the information panel needs no webservice */
export const Toolbar = defineComponent({
  props: {
    ...frameProps,
    title: { type: String, default: 'Water level Lobith' },
    width: { type: String, default: '100%' },
    onlyInformation: { type: Boolean, default: false },
  },
  setup(props) {
    configManager.update({
      VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
    })
    provideHostWebserviceContext({
      getBaseUrl: () => configManager.get('VITE_FEWS_WEBSERVICES_URL'),
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    provideHostRefreshContext({ systemTick: ref<Date>() })
    const settings = getDefaultSettings().charts
    settings.general.toolBar = 'true'
    settings.general.startPanel = 'metaDataPanel'
    settings.metaDataPanel.enabled = true
    settings.verticalProfileChart.enabled = !props.onlyInformation
    settings.timeSeriesChart.enabled = !props.onlyInformation
    settings.timeSeriesTable.enabled = !props.onlyInformation
    return () => {
      const displayConfig: DisplayConfig = {
        id: 'story',
        title: props.title,
        index: 0,
        nodeId: undefined,
        plotId: 'story',
        forecastLegend: undefined,
        class: '',
        period: undefined,
        requests: [],
        subplots: [],
      }
      return frame(props as FrameProps, () =>
        h('div', { style: { height: '240px', width: props.width } }, [
          h(TimeSeriesWindowComponent, {
            settings,
            displayConfig,
            elevationChartDisplayconfig: null,
            informationContent: '<p>Location information</p>',
          }),
        ]),
      )
    }
  },
})
