import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { usePiForecasterNotes } from '@deltares/fews-web-oc-composables'

export function useNoteGroup(
  noteGroupId: MaybeRefOrGetter<string | undefined>,
) {
  const { noteGroups, loading, error } = usePiForecasterNotes({
    // Without an id there is no filter, so no request: an empty filter would
    // fetch all note groups
    filter: () => {
      const id = toValue(noteGroupId)
      return id ? { noteGroupId: id } : undefined
    },
    // A note group is configuration: only fetch it when the id changes. A
    // refetch would also reload the logs, whose filters depend on the group
    refresh: { policies: [] },
  })
  const noteGroup = computed(() => noteGroups.value[0])

  return { noteGroup, loading, error }
}
