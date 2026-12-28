import { computed, onScopeDispose, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  isNavigationFailure,
  NavigationFailureType,
  useRouter,
  type RouteLocationNormalized,
} from 'vue-router'
import { periodPresetToIntervalItem } from '@/lib/TimeControl/interval'
import {
  getPeriodKey,
  PERIOD_QUERY,
  periodFromQuery,
  periodToQuery,
} from '@/lib/TimeControl/periodQuery'
import { useAlertsStore } from '@/stores/alerts'
import { useConfigStore } from '@/stores/config'
import { useSystemTimeStore } from '@/stores/systemTime'

/** Not on the pages to sign in, where the address is of someone else */
const hasPeriod = (route: RouteLocationNormalized) =>
  route.matched.length > 0 && route.meta.layout !== 'EmptyLayout'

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
 */
export function usePeriodInAddress() {
  const router = useRouter()
  const store = useSystemTimeStore()
  const configStore = useConfigStore()
  const alerts = useAlertsStore()
  const { t } = useI18n()

  const text = computed(() => periodToQuery(store.userPeriod))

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

  function takeOver(value: unknown) {
    const period = read(value)
    store.selectPeriod(period ?? { interval: 'default' })
    if (period) return
    alerts.addAlert({
      type: 'warning',
      message: t('timeControl.unreadablePeriod'),
    })
  }

  // The navigation under way, which an update of the URL would cancel
  let pending: RouteLocationNormalized | undefined
  // The period on its way to the URL
  let writing: string | undefined
  // What was tried last: not again when the page does not keep it
  let tried: string | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  async function write() {
    const route = router.currentRoute.value
    const inUrl = route.query[PERIOD_QUERY]
    if (pending || !hasPeriod(route)) return
    if (inUrl === text.value || isPeriodOfApp(inUrl)) return
    const attempt = JSON.stringify([route.fullPath, text.value])
    if (attempt === tried) return
    tried = attempt
    writing = text.value
    const failure = await router.replace({
      path: route.path,
      query: { ...route.query, [PERIOD_QUERY]: text.value },
      hash: route.hash,
    })
    writing = undefined
    if (isNavigationFailure(failure, NavigationFailureType.cancelled)) {
      tried = undefined
      writeSoon()
    }
  }

  // After the navigations that others start at the same moment
  function writeSoon() {
    clearTimeout(timer)
    timer = setTimeout(() => {
      write().catch((error) => console.error(error))
    })
  }
  watch(text, writeSoon)

  const stops = [
    router.beforeEach((to) => {
      pending = to
    }),
    router.afterEach((to, from, failure) => {
      // A redirect back to where the user is ends with another target
      const isDuplicate = isNavigationFailure(
        failure,
        NavigationFailureType.duplicated,
      )
      if (to !== pending && !isDuplicate) return
      pending = undefined
      const value = to.query[PERIOD_QUERY]
      // Links within the app copy the query, also just after another choice
      const isCopy = value === from.query[PERIOD_QUERY] || value === writing
      const isNew = !failure && value !== undefined && !isCopy
      if (isNew && hasPeriod(to) && !isPeriodOfApp(value)) takeOver(value)
      writeSoon()
    }),
    router.onError(() => {
      pending = undefined
    }),
  ]
  onScopeDispose(() => {
    clearTimeout(timer)
    stops.forEach((stop) => stop())
  })
}
