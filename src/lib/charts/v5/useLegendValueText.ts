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
        const withUnit = unit ? `${text} ${unit}` : text
        // The list says of which time its values are, and gives the others theirs
        if (isFull || !value.says) return withUnit
        return value.says === 'now'
          ? t('charts.inWords.now', { value: withUnit })
          : `${withUnit} · ${d(value.time!, value.says)}`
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
