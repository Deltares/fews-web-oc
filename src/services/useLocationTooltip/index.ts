import {
  usePiLocationTooltip,
  type UsePiLocationTooltipOptions,
  type UsePiLocationTooltipReturn,
} from '@deltares/fews-web-oc-composables'
import type { LocationsTooltipFilter } from '@deltares/fews-pi-requests'
import { computed, toValue, watch, type ComputedRef } from 'vue'

export type UseLocationTooltipOptions = UsePiLocationTooltipOptions

export interface UseLocationTooltipReturn extends Omit<
  UsePiLocationTooltipReturn,
  'tooltip'
> {
  tooltip: ComputedRef<string | null>
}

/** What FEWS refused, which it would do again: not asked in this session */
const refused = new Set<string>()
const toKey = (filter: LocationsTooltipFilter | undefined) =>
  JSON.stringify([filter?.filterId, filter?.locationId])

export function useLocationTooltip(
  options: UseLocationTooltipOptions = {},
): UseLocationTooltipReturn {
  const { tooltip: rawTooltip, ...requestState } = usePiLocationTooltip({
    ...options,
    filter: () => {
      const filter = toValue(options.filter)
      return refused.has(toKey(filter)) ? undefined : filter
    },
    // Only fetch when the filter changes. A background refresh is not needed
    // and could switch the active panel.
    refresh: { policies: [], ...options.refresh },
  })

  watch(
    requestState.error,
    (error) => {
      const response = error?.cause
      if (response instanceof Response && response.status === 400) {
        refused.add(toKey(toValue(options.filter)))
      }
    },
    { flush: 'sync' },
  )

  const tooltip = computed<string | null>((previous) => {
    // The library clears the tooltip when the filter changes. Return an empty
    // string instead of null while the next one loads, because null disables the
    // information panel and would move the user away from it.
    if (requestState.loading.value) return previous == null ? null : ''

    const value = rawTooltip.value
    if (value === null) return null
    return isHTML(value) ? value : formatAsHTML(value)
  })

  return {
    ...requestState,
    tooltip,
  }
}

function isHTML(str: string): boolean {
  const parser = new DOMParser()
  const doc = parser.parseFromString(str, 'text/html')
  return Array.from(doc.body.childNodes).some((node) => node.nodeType === 1)
}

function formatAsHTML(str: string): string {
  return `<pre>${str}</pre>`
}
