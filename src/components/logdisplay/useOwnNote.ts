import { computed, nextTick, shallowRef, watch, type Ref } from 'vue'
import { isLogMessageByCurrentUser } from '@/lib/log/utils'
import type { LogListItem } from '@/services/useLogDisplayLogs'

export interface OwnNoteOptions {
  items: Readonly<Ref<LogListItem[]>>
  isLoading: Readonly<Ref<boolean>>
  userName: Readonly<Ref<string>>
  scrollToIndex: (index: number) => void
  /** Which other row stays at its place, see `useOpenRuns` */
  getPlaceRank: (item: LogListItem, isAtTop: boolean) => number
}

/**
 * Shows a note that the user added once it is in the list, also when the list
 * stays at its place for an open run.
 */
export function useOwnNote(options: OwnNoteOptions) {
  const { items, isLoading, userName, scrollToIndex } = options
  /** The rows from before the note */
  const known = shallowRef<Set<string>>()
  const shownKey = shallowRef<string>()
  let isLoadingNote = false

  const isOwnNote = (item: LogListItem) =>
    item.type === 'logItem' &&
    item.logs.some((log) => isLogMessageByCurrentUser(log, userName.value))
  const index = computed(() => {
    const before = known.value
    if (!before) return -1
    return items.value.findIndex(
      (item) => !before.has(item.key) && isOwnNote(item),
    )
  })

  function expectNote() {
    known.value = new Set(items.value.map(({ key }) => key))
    shownKey.value = undefined
    isLoadingNote = false
  }

  watch(
    items,
    async () => {
      if (index.value < 0) return
      // Once the list has its new height
      await nextTick()
      if (index.value < 0) return
      shownKey.value = items.value[index.value].key
      scrollToIndex(index.value)
      known.value = undefined
    },
    { flush: 'post' },
  )
  // The other answers can come later. A note that is filtered out is not shown
  // when the filter changes.
  watch(isLoading, async (loading) => {
    if (loading) isLoadingNote = true
    if (loading || !isLoadingNote) return
    await nextTick()
    known.value = undefined
    shownKey.value = undefined
  })

  function getPlaceRank(item: LogListItem, isAtTop: boolean): number {
    // The list goes to the note
    if (index.value >= 0) return 0
    if (item.key === shownKey.value) return Infinity
    return options.getPlaceRank(item, isAtTop)
  }

  return { expectNote, getPlaceRank }
}
