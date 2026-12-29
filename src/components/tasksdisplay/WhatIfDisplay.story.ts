import { defineAsyncComponent, defineComponent, h, ref } from 'vue'
import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import type { WorkflowItem } from '@/lib/workflows'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { configManager } from '@/services/application-config'
import { useAlertsStore } from '@/stores/alerts'
import { provideStoryRoute } from './whatIfStoryRoute'

// It makes its webservice clients when it is imported, after the URL is set
const WhatIfDisplay = defineAsyncComponent(() => import('./WhatIfDisplay.vue'))

/** The What-if form; the test answers the requests to /test-fews */
export const Default = defineComponent({
  props: {
    ...frameProps,
    locale: { type: String, default: 'en-GB' },
    hideTimeZeroSelect: { type: Boolean, default: true },
    /** A second template to choose */
    hasOther: { type: Boolean, default: false },
    /** The name of the route of the display next to the form */
    display: { type: String, default: 'TopologySpatialDisplay' },
  },
  setup(props) {
    const alertsStore = useAlertsStore()
    configManager.update({
      VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
    })
    provideHostWebserviceContext({
      getBaseUrl: () => configManager.get('VITE_FEWS_WEBSERVICES_URL'),
      getAuthorizationHeaders: () => Promise.resolve(new Headers()),
    })
    provideHostRefreshContext({ systemTick: ref<Date>() })
    provideStoryRoute(() => props.display)
    void setI18nLanguage(i18n, props.locale)
    const workflows = [
      { id: 'workflow', name: 'Workflow', whatIfTemplateId: 'template' },
      { id: 'other', name: 'Other', whatIfTemplateId: 'other' },
    ].slice(0, props.hasOther ? 2 : 1) as WorkflowItem[]
    return () =>
      frame(props as FrameProps, () => [
        h(WhatIfDisplay, {
          workflows,
          hideTimeZeroSelect: props.hideTimeZeroSelect,
        }),
        h(
          'div',
          { 'data-testid': 'messages' },
          alertsStore.alerts.map(({ message }) => h('p', message)),
        ),
      ])
  },
})
