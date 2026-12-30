import { useI18n } from 'vue-i18n'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import type { LegendValue } from './legendValues'

/** The value of a series at the selected time, or why there is none */
export function useLegendValueText() {
  const { t } = useI18n()
  const { d } = useDisplayDateFormat()

  return (value: LegendValue, unit?: string, isFull = false): string => {
    switch (value.state) {
      case 'value': {
        const text = (isFull && value.fullText) || value.text
        return unit ? `${text} ${unit}` : text
      }
      case 'ended':
        return t('charts.endedAt', { time: d(value.time, 'shortDateTime') })
      case 'notStarted':
        return t('charts.startsAt', { time: d(value.time, 'shortDateTime') })
      default:
        return t('charts.noValue')
    }
  }
}
