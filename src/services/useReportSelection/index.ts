import {
  buildReportQuerySelection,
  defaultReportItem,
  readReportQuery,
  resolveReportSelection,
  withReportQuery,
  type ReportQuerySelection,
  type ResolvedReportSelection,
} from '@/lib/router/reportQuery'
import type { Report } from '@deltares/fews-pi-requests'
import { computed, inject, ref, watch, type Ref } from 'vue'
import { routeLocationKey, routerKey } from 'vue-router'

/**
 * The selected report and analysis time. With `syncUrl` the URL query holds the
 * selection, so it can be linked to and follows browser back; otherwise (on a
 * dashboard) it is kept here. Nothing is written until the user chooses.
 */
export function useReportSelection(
  reports: Ref<Report[] | undefined>,
  syncUrl: boolean,
) {
  const route = inject(routeLocationKey, undefined)
  const router = inject(routerKey, undefined)

  const localSelection = ref<ReportQuerySelection>()
  // A new list of reports starts without a choice
  watch(reports, (list) => {
    if (!list) localSelection.value = undefined
  })

  const selection = computed(() =>
    syncUrl ? readReportQuery(route?.query) : localSelection.value,
  )
  const resolved = computed<ResolvedReportSelection>(() =>
    reports.value
      ? resolveReportSelection(reports.value, selection.value)
      : { status: 'empty' },
  )

  function write(next: ReportQuerySelection | undefined) {
    if (syncUrl && router && route) {
      void router.push({
        query: withReportQuery(route.query, next),
        hash: route.hash,
      })
    } else {
      localSelection.value = next
    }
  }

  return {
    resolved,
    select(report: Report, item = defaultReportItem(report)) {
      write(buildReportQuerySelection(report, item))
    },
    showCurrent() {
      write(undefined)
    },
  }
}
