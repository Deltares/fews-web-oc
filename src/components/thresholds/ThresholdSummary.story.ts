import { defineComponent, h } from 'vue'
import type { Crossing } from '@/lib/thresholds/model'
import { configManager } from '@/services/application-config'
import ThresholdSummary from './ThresholdSummary.vue'

const now = Date.parse('2026-01-14T12:00:00Z')

function crossing(
  parameterId: string,
  severity: number,
  maxValue: number,
  maxValueTime = '2026-01-14T18:00:00Z',
): Crossing {
  return {
    locationId: 'Borgharen',
    parameterId,
    levelId: String(severity),
    levelName: ['', 'Watch', 'Warning'][severity],
    severity,
    icon: '',
    color: severity > 1 ? '#d32f2f' : '#fb8c00',
    maxValue,
    maxValueTime,
  }
}

const crossings = [
  crossing('Water level', 2, 44.1),
  crossing('Discharge', 1, 1840, '2026-01-13T18:00:00Z'),
]

/** Static, selectable and selected */
export const Items = defineComponent(() => {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
  })
  const props = { crossings, now }
  return () =>
    h('div', { style: 'width: 320px; display: grid; gap: 8px' }, [
      h(ThresholdSummary, props),
      h(ThresholdSummary, { ...props, selectable: true }),
      h(ThresholdSummary, { ...props, selectable: true, isSelected: true }),
    ])
})

/** A level without name or icon, long names, no value and no time */
export const Unnamed = defineComponent(() => {
  return () =>
    h('div', { style: 'width: 320px; display: grid; gap: 8px' }, [
      h(ThresholdSummary, {
        crossings: [
          {
            locationId:
              'A location with a very long name that does not fit in the row',
            parameterId: 'A parameter with a very long name as well',
            levelId: 'severity-3',
            severity: 3,
            icon: '',
          },
        ],
        now,
      }),
    ])
})
