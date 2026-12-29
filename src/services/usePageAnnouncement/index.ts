import { announce, prepareAnnouncements } from '@ui-sdk/core'
import { toValue, watch, type MaybeRefOrGetter } from 'vue'
import type { PageName } from '@/services/usePageName'

/**
 * Tells a screen reader which page is shown after a change of the node or the
 * view, in the live region that all announcements share. Not at the first
 * page, which the screen reader reads itself, and not for another location or
 * time, as the page stays the same.
 */
export function usePageAnnouncement(
  { name, key }: PageName,
  isEmbedded: MaybeRefOrGetter<boolean> = false,
) {
  // Some screen readers need the region before its text changes
  prepareAnnouncements(document)

  let announcedKey: string | undefined
  watch(
    key,
    (newKey) => {
      // Between two pages, or its names are still loading
      if (newKey === undefined || newKey === announcedKey) return
      const isFirst = announcedKey === undefined
      announcedKey = newKey
      if (isFirst || toValue(isEmbedded) || !name.value) return
      announce(name.value)
    },
    { immediate: true },
  )
}
