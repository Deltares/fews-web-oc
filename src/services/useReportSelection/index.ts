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
import { computed, inject, ref, type Ref } from 'vue'
import { routeLocationKey, routerKey } from 'vue-router'

interface Options {
  /** Keep the selection in the URL query instead of here */
  syncUrl: boolean
  /** Whether an analysis time can be chosen, or only the current one */
  itemSelectable: () => boolean
  /** The topology node shown, which a choice kept here belongs to */
  node: () => string | undefined
}

/**
 * The selected report and analysis time. In the URL query it can be linked to
 * and follows browser back; a dashboard keeps it here. Nothing is written until
 * the user chooses.
 */
export function useReportSelection(
  reports: Ref<Report[] | undefined>,
  options: Options,
) {
  const route = inject(routeLocationKey, undefined)
  const router = inject(routerKey, undefined)

  const localChoice = ref<{
    node: string | undefined
    selection: ReportQuerySelection | undefined
  }>()

  function localSelection() {
    const choice = localChoice.value
    return choice?.node === options.node() ? choice?.selection : undefined
  }

  /** Without a choice of time, only the report counts: it opens as current */
  function allowed(selection: ReportQuerySelection | undefined) {
    if (!selection || options.itemSelectable()) return selection
    return selection.report ? { report: selection.report } : undefined
  }

  const selection = computed(() =>
    allowed(options.syncUrl ? readReportQuery(route?.query) : localSelection()),
  )
  const resolved = computed<ResolvedReportSelection>(() =>
    reports.value
      ? resolveReportSelection(reports.value, selection.value)
      : { status: 'empty' },
  )

  function write(next: ReportQuerySelection | undefined) {
    if (options.syncUrl && router && route) {
      void router.push({
        query: withReportQuery(route.query, allowed(next)),
        hash: route.hash,
      })
    } else {
      localChoice.value = { node: options.node(), selection: next }
    }
  }

  return {
    resolved,
    /**
     * What the user chose here, for a link to the same report; nothing
     * without a choice, and in the URL the choice is there already
     */
    chosen: computed(() =>
      options.syncUrl ? undefined : allowed(localSelection.value),
    ),
    select(report: Report, item = defaultReportItem(report)) {
      write(buildReportQuerySelection(report, item))
    },
    /** The current item of `report`, or the current report */
    showCurrent(report?: Report) {
      write(report && { report: report.moduleInstanceId })
    },
  }
}
