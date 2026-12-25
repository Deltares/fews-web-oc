import type {
  TooltipEntryFormatter,
  TooltipHeaderFormatter,
  TooltipMissingFormatter,
} from '@deltares/fews-web-oc-charts'

type Translate = (key: string, values?: Record<string, string>) => string
type FormatDate = (value: number, key: 'dateTime' | 'shortDateTime') => string

/**
 * The texts of a tooltip along time: the time of the pointer as header, the
 * time of a value that is of another moment, and what a series without a
 * value has. A value of another time never looks like the current one.
 */
export function createTooltipFormatters(t: Translate, d: FormatDate) {
  const formatHeader: TooltipHeaderFormatter = ({ x, scale }) =>
    scale === 'x' && typeof x === 'number' ? d(x, 'dateTime') : undefined

  // Ensembles describe a distribution and keep their own details
  const formatEntry: TooltipEntryFormatter = ({ details }, { kind, ownX }) =>
    ownX === undefined || (kind !== 'series' && kind !== 'layer')
      ? undefined
      : { details: [...details, d(ownX, 'shortDateTime')] }

  const formatMissing: TooltipMissingFormatter = ({
    name,
    state,
    lastX,
    nextX,
  }) => {
    // Without a name there is nothing to say this about
    if (!name.trim()) return null
    if (state === 'ended' && lastX !== undefined) {
      return t('charts.endedAt', { time: d(lastX, 'shortDateTime') })
    }
    if (state === 'notStarted' && nextX !== undefined) {
      return t('charts.startsAt', { time: d(nextX, 'shortDateTime') })
    }
    return t('charts.noValue')
  }

  return { formatHeader, formatEntry, formatMissing }
}
