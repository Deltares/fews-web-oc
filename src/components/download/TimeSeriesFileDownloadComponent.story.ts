import { configManager } from '@/services/application-config'
import { defineComponent, h, ref } from 'vue'
import TimeSeriesFileDownloadComponent from './TimeSeriesFileDownloadComponent.vue'

export const Metadata = defineComponent(() => {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: window.location.origin + '/test-fews',
  })
  const open = ref(true)
  return () =>
    h('div', [
      h(TimeSeriesFileDownloadComponent, {
        modelValue: open.value,
        'onUpdate:modelValue': (value: boolean) => {
          open.value = value
        },
        filter: {
          filterId: 'measurements',
          parameterIds: 'flow',
          locationIds: 'station',
          qualifierIds: undefined,
          onlyHeaders: true,
        },
      }),
    ])
})
