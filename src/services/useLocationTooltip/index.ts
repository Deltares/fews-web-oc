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
  const { tooltip: rawTooltip, ...requestState } = usePiLocationTooltip(options)

  const tooltip = computed(() => {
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
