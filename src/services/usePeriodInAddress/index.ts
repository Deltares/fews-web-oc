import { toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import { getDisplayTimeZone } from '@/lib/date/timeZone'
import { periodPresetToIntervalItem } from '@/lib/TimeControl/interval'
import {
  getPeriodKey,
  PERIOD_QUERY,
  periodFromQuery,
  periodToQuery,
} from '@/lib/TimeControl/periodQuery'
import { useStateInAddress } from '@/services/useStateInAddress'
import { useAlertsStore } from '@/stores/alerts'
import { useConfigStore } from '@/stores/config'
import { useSystemTimeStore, type SelectedPeriod } from '@/stores/systemTime'

/**
 * Keeps the period of the header in the URL query, for the whole app. Call it
 * once, in the setup of the app.
 *
 * - A period that arrives in the URL, by a link, a reload or the back button of
 *   the browser, becomes the period of the app.
 * - A URL without a period, such as the link of another node, changes nothing:
 *   the period of the app is written to it.
 * - The period is written when the user chooses one, not when a moving period
 *   moves, and the longer period that a chart asks for is not written.
 *
 * @param isZoneKnown - Whether the display time zone is that of the user. The
 * defaults of the configuration arrive after the start of the app.
 */
export function usePeriodInAddress(
  isZoneKnown: MaybeRefOrGetter<boolean> = true,
) {
  const store = useSystemTimeStore()
  const configStore = useConfigStore()
  const alerts = useAlertsStore()
  const { t } = useI18n()

  function read(value: unknown) {
    const presets = configStore.general.timeSettings?.viewPeriodPresets
    return periodFromQuery(
      value,
      store.systemTime,
      presets?.map(periodPresetToIntervalItem),
    )
  }

  const isPeriodOfApp = (value: unknown) => {
    const period = read(value)
    return !!period && getPeriodKey(period) === getPeriodKey(store.userPeriod)
  }

  // A fixed period from the address, as long as it is the one selected
  let arrived: { period: SelectedPeriod; selection: number } | undefined

  function select(period: SelectedPeriod) {
    const { start, end } = period
    // Whole days are again those of the calendar, which move along when the
    // user chooses another time zone
    if (start && end) store.selectRange([start, end])
    else store.selectPeriod(period)
    arrived = { period, selection: store.periodSelectionCount }
  }

  // The address is about moments: these stay when only now is known in which
  // zone they are days
  watch(getDisplayTimeZone, () => {
    if (toValue(isZoneKnown) || !arrived?.period.start) return
    if (arrived.selection === store.periodSelectionCount) select(arrived.period)
  })

  function takeOver(value: unknown) {
    const period = read(value)
    if (period) {
      select(period)
      return
    }
    store.selectPeriod({ interval: 'default' })
    alerts.addAlert({
      type: 'warning',
      message: t('timeControl.unreadablePeriod'),
    })
  }

  useStateInAddress({
    names: [PERIOD_QUERY],
    toQuery: () => ({ [PERIOD_QUERY]: periodToQuery(store.userPeriod) }),
    isOfApp: (query) => isPeriodOfApp(query[PERIOD_QUERY]),
    takeOver: (query) => takeOver(query[PERIOD_QUERY]),
  })
}
