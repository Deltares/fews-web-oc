import { defineComponent, h } from 'vue'
import type { LevelThresholdCrossings } from '@deltares/fews-pi-requests'
import { configManager } from '@/services/application-config'
import ThresholdSummary from './ThresholdSummary.vue'

function crossing(parameterId: string, color: string, maxValue: number) {
  return {
    locationId: 'Borgharen',
    parameterId,
    color,
    maxValue,
    maxValueTime: '2026-01-14T18:00:00Z',
  } as unknown as LevelThresholdCrossings
}

const crossings = [
  crossing('Discharge', '#fb8c00', 1840),
  crossing('Water level', '#d32f2f', 44.1),
]

/** Static, selectable and selected */
export const Items = defineComponent(() => {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
  })
  return () =>
    h('div', { style: 'width: 320px; display: grid; gap: 8px' }, [
      h(ThresholdSummary, { crossings }),
      h(ThresholdSummary, { crossings, selectable: true }),
      h(ThresholdSummary, { crossings, selectable: true, isSelected: true }),
    ])
})
