import {
  usePiLocationTooltip,
  type UsePiLocationTooltipOptions,
  type UsePiLocationTooltipReturn,
} from '@deltares/fews-web-oc-composables'
import { computed, type ComputedRef } from 'vue'

export type UseLocationTooltipOptions = UsePiLocationTooltipOptions

export interface UseLocationTooltipReturn extends Omit<
  UsePiLocationTooltipReturn,
  'tooltip'
> {
  tooltip: ComputedRef<string | null>
}

export function useLocationTooltip(
  options: UseLocationTooltipOptions = {},
): UseLocationTooltipReturn {
  const { tooltip: rawTooltip, ...requestState } = usePiLocationTooltip({
    ...options,
    // Only fetch when the filter changes. A background refresh is not needed
    // and could switch the active panel.
    refresh: { policies: [], ...options.refresh },
  })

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
