import { defineComponent, h } from 'vue'
import DownloadDisclaimerAcceptance from './DownloadDisclaimerAcceptance.vue'
import { configManager } from '@/services/application-config'
import { useDownloadDisclaimerStore } from '@/stores/downloadDisclaimer'

export const Configured = defineComponent(() => {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews/`,
  })
  useDownloadDisclaimerStore().isConfigured = true
  return () =>
    h('div', { style: 'width: 400px' }, [h(DownloadDisclaimerAcceptance)])
})
