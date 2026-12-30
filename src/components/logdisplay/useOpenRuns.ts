import { reactive, watch } from 'vue'
import type { LogListItem } from '@/services/useLogDisplayLogs'

/**
 * Which task runs are open in a list of logs. Kept here and not in their rows,
 * which are only there while they are in view.
 */
export function useOpenRuns(getLogDisplayId: () => string | undefined) {
  const keys = reactive(new Set<string>())
  watch(getLogDisplayId, () => keys.clear())

  const isOpen = ({ key }: LogListItem) => keys.has(key)

  function setOpen({ key }: LogListItem, open: boolean) {
    if (open) keys.add(key)
    else keys.delete(key)
  }

  /**
   * Which row stays at its place when the list is refreshed: first of all an
   * open run, which is being read. At the top new messages come into view.
   */
  function getPlaceRank(item: LogListItem, isAtTop: boolean): number {
    if (isOpen(item)) return 2
    return item.type === 'logItem' && !isAtTop ? 1 : 0
  }

  return { isOpen, setOpen, getPlaceRank }
}
