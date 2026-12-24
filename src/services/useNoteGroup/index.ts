import { computed, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { type LogsDisplay } from '@deltares/fews-pi-requests'
import { usePiForecasterNotes } from '@deltares/fews-web-oc-composables'

export function useNoteGroup(
  logDisplay: MaybeRefOrGetter<LogsDisplay | undefined>,
) {
  const noteGroupId = computed(
    () => toValue(logDisplay)?.manualLog?.noteGroupId,
  )
  const { noteGroups, loading, error, fetch } = usePiForecasterNotes({
    // Without an id there is no filter, so no request: an empty filter would
    // fetch all note groups
    filter: () =>
      noteGroupId.value ? { noteGroupId: noteGroupId.value } : undefined,
    // A note group is configuration: only fetch it when the id changes. A
    // refetch would also reload the logs, whose filters depend on the group
    refresh: { policies: [] },
  })
  const noteGroup = computed(() => noteGroups.value[0])

  // The library does not fetch again for an unchanged id, so retry a failed
  // request on the next display. Without a note group no logs are shown.
  const retry = () => fetch().catch(() => {})
  watch([() => toValue(logDisplay), noteGroupId], ([, id], [, previousId]) => {
    // A new id is fetched by the library itself
    if (id !== previousId) return
    if (error.value) retry()
    // fetch() returns the pending request, which may still fail
    else if (loading.value) fetch().catch(retry)
  })

  return { noteGroup, loading, error }
}
