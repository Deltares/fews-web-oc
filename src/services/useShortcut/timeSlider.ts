import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowReactive,
  type ComputedRef,
  type Ref,
} from 'vue'
import {
  useDefinedShortcut,
  useDefinedShortcutHint,
  useSingleKeyShortcutsEnabled,
} from '.'
import { MODAL_DIALOG, takesLetters } from '@/lib/shortcuts/keyTargets'
import { chooseTimeSlider, isShown } from '@/lib/shortcuts/timeSlider'
import { isFocusByPointer } from './focusByPointer'
import type { RegisteredShortcutId } from '@/lib/shortcuts/definitions'

/**
 * A held key steps at most this often. It has to be longer than a map waits
 * before it loads a picture, so that `isLoading` is true by the next step.
 */
export const REPEAT_STEP_MS = 200

const sliders = shallowReactive(new Set<{ element: HTMLElement }>())

/**
 * Whether there is a time slider to be seen that the keys can be for. Not
 * reactive to what is shown: ask when it is needed.
 */
export function hasShownTimeSlider(): boolean {
  return [...sliders].some(({ element }) => isShown(element))
}

export interface TimeSliderActions {
  previous: () => void
  next: () => void
  playPause: () => void
  followNow: () => void
  /** The picture of the step that is shown is still on its way */
  isLoading: () => boolean
}

export interface TimeKeyHint {
  /** As shown to the user, like "J" */
  text: string
  ariaKeyshortcuts: string
}

type TimeKey = 'previous' | 'next' | 'playPause' | 'followNow'

/**
 * The keys of a time slider, which do what its buttons do. Every slider
 * registers them; `chooseTimeSlider` says which one a key is for. A held step
 * key waits for the picture, as playing does.
 *
 * A slider in a modal dialog has none: the keys of the page wait there.
 *
 * @returns the hint of each key, undefined while the key does nothing
 */
export function useTimeSliderShortcuts(
  element: Readonly<Ref<HTMLElement | null>>,
  actions: TimeSliderActions,
): Record<TimeKey, ComputedRef<TimeKeyHint | undefined>> {
  let slider: { element: HTMLElement } | undefined
  const isInDialog = ref(false)
  onMounted(() => {
    if (!element.value) return
    isInDialog.value = !!element.value.closest(MODAL_DIALOG)
    if (isInDialog.value) return
    slider = { element: element.value }
    sliders.add(slider)
  })
  onBeforeUnmount(() => {
    if (slider) sliders.delete(slider)
  })

  const isForThisSlider = () => {
    const focused = document.activeElement
    const byPointer = isFocusByPointer()
    if (!slider || takesLetters(focused, { byPointer })) return false
    return chooseTimeSlider([...sliders], focused) === slider
  }
  const isSingleKeyEnabled = useSingleKeyShortcutsEnabled()

  function define(key: TimeKey, handler: (event: KeyboardEvent) => void) {
    const id: RegisteredShortcutId = `time.${key}`
    const repeat = key === 'previous' || key === 'next'
    useDefinedShortcut(id, handler, { when: isForThisSlider, repeat })
    const hint = useDefinedShortcutHint(id)
    return computed(() =>
      isSingleKeyEnabled.value && !isInDialog.value
        ? {
            text: hint.text.value,
            ariaKeyshortcuts: hint.ariaKeyshortcuts.value,
          }
        : undefined,
    )
  }

  let steppedAt = 0
  const stepBy = (step: () => void) => (event: KeyboardEvent) => {
    const now = performance.now()
    const isTooSoon = actions.isLoading() || now - steppedAt < REPEAT_STEP_MS
    // A press always steps, like a click
    if (event.repeat && isTooSoon) return
    steppedAt = now
    step()
  }

  return {
    previous: define('previous', stepBy(actions.previous)),
    next: define('next', stepBy(actions.next)),
    playPause: define('playPause', actions.playPause),
    followNow: define('followNow', actions.followNow),
  }
}
