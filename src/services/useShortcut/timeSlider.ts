import {
  computed,
  onBeforeUnmount,
  onMounted,
  shallowReactive,
  type ComputedRef,
  type Ref,
} from 'vue'
import {
  useDefinedShortcut,
  useDefinedShortcutHint,
  useSingleKeyShortcutsEnabled,
} from '.'
import { takesLetters } from '@/lib/shortcuts/keyTargets'
import { chooseTimeSlider } from '@/lib/shortcuts/timeSlider'
import type { RegisteredShortcutId } from '@/lib/shortcuts/definitions'

/**
 * A held key steps at most this often. It has to be longer than a map waits
 * before it loads a picture, so that `isLoading` is true by the next step.
 */
export const REPEAT_STEP_MS = 200

const sliders = shallowReactive(new Set<{ element: HTMLElement }>())

/** Whether there is a time slider on the page that the keys can be for */
export const hasTimeSlider = computed(() => sliders.size > 0)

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
 * @returns the hint of each key, undefined while single keys are off
 */
export function useTimeSliderShortcuts(
  element: Readonly<Ref<HTMLElement | null>>,
  actions: TimeSliderActions,
): Record<TimeKey, ComputedRef<TimeKeyHint | undefined>> {
  let slider: { element: HTMLElement } | undefined
  onMounted(() => {
    if (!element.value) return
    slider = { element: element.value }
    sliders.add(slider)
  })
  onBeforeUnmount(() => {
    if (slider) sliders.delete(slider)
  })

  const isForThisSlider = () => {
    const focused = document.activeElement
    if (!slider || takesLetters(focused)) return false
    return chooseTimeSlider([...sliders], focused) === slider
  }
  const isSingleKeyEnabled = useSingleKeyShortcutsEnabled()

  function define(key: TimeKey, handler: (event: KeyboardEvent) => void) {
    const id: RegisteredShortcutId = `time.${key}`
    const repeat = key === 'previous' || key === 'next'
    useDefinedShortcut(id, handler, { when: isForThisSlider, repeat })
    const hint = useDefinedShortcutHint(id)
    return computed(() =>
      isSingleKeyEnabled.value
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
