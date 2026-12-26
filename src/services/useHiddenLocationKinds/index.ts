import { useStorage } from '@vueuse/core'
import { toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import {
  takeFormerChoice,
  type FormerChoice,
  type LocationKind,
} from '@/lib/map/locationKinds'

const HIDDEN_KEY = 'weboc-hidden-location-kinds-v1.0.0'
const FORMER_KNOWN_KEY = 'weboc-known-location-categories-v1.0.0'
const FORMER_SELECTED_KEY = 'weboc-selected-location-categories-v1.0.0'

/** What is stored, or nothing when it is not a list of strings */
function parseList(value: string | null): string[] {
  try {
    const list: unknown = JSON.parse(value ?? '[]')
    return Array.isArray(list)
      ? list.filter((item): item is string => typeof item === 'string')
      : []
  } catch {
    return []
  }
}

/**
 * The kinds of locations that are switched off, on all maps and for the rest of
 * the session. A kind that is not among them is shown, so a new one is too.
 *
 * A choice from before the kinds is taken over as soon as the kind is on a map.
 */
export function useHiddenLocationKinds(
  kinds: MaybeRefOrGetter<LocationKind[]>,
): Ref<string[]> {
  const hiddenKinds = useStorage<string[]>(HIDDEN_KEY, [], sessionStorage, {
    serializer: { read: parseList, write: JSON.stringify },
    writeDefaults: false,
  })

  watch(
    () => toValue(kinds),
    (present) => {
      const former = readFormerChoice()
      if (!former.known.length || !present.length) return
      let rest = former
      const off: string[] = []
      for (const kind of present) {
        const taken = takeFormerChoice(kind, rest)
        rest = taken.former
        if (taken.isOff) off.push(kind.id)
      }
      writeFormerChoice(rest)
      if (off.length) {
        hiddenKinds.value = [...new Set([...hiddenKinds.value, ...off])]
      }
    },
    { immediate: true },
  )

  return hiddenKinds
}

function readFormerChoice(): FormerChoice {
  return {
    known: parseList(sessionStorage.getItem(FORMER_KNOWN_KEY)),
    selected: parseList(sessionStorage.getItem(FORMER_SELECTED_KEY)),
  }
}

function writeFormerChoice(former: FormerChoice) {
  if (former.known.length) {
    sessionStorage.setItem(FORMER_KNOWN_KEY, JSON.stringify(former.known))
    sessionStorage.setItem(FORMER_SELECTED_KEY, JSON.stringify(former.selected))
  } else {
    sessionStorage.removeItem(FORMER_KNOWN_KEY)
    sessionStorage.removeItem(FORMER_SELECTED_KEY)
  }
}
