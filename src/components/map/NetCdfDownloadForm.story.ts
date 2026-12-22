import { defineComponent, h } from 'vue'
import { configManager } from '@/services/application-config'
import NetCdfDownloadForm from './NetCdfDownloadForm.vue'

export const FullGrid = defineComponent(() => {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews/`,
  })
  return () =>
    h(NetCdfDownloadForm, {
      modelValue: true,
      layerName: 'precipitation',
      defaultStartTime: '2026-01-01T06:00:00Z',
      defaultEndTime: '2026-01-03T18:00:00Z',
    })
})
