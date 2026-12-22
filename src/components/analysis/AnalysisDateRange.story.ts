import { defineComponent, h, reactive } from 'vue'
import type { CollectionSettings } from '@/lib/analysis'
import AnalysisDateRange from './AnalysisDateRange.vue'

export const Default = defineComponent(() => {
  const settings = reactive<CollectionSettings>({
    startTime: new Date(2026, 0, 5),
    endTime: new Date(2026, 0, 9),
    liveUpdate: { enabled: false, daysBeforeNow: 7, daysAfterNow: 1 },
  })
  return () =>
    h('div', [
      h(AnalysisDateRange, {
        settings,
        startTime: settings.startTime,
        endTime: settings.endTime,
      }),
      h(
        'output',
        [settings.startTime, settings.endTime]
          .map((date) => date.toLocaleDateString('sv-SE'))
          .join('..'),
      ),
    ])
})
