import { watch } from 'vue'
import { systemTimeAuthority } from '@/services/system-time'

/**
 * Sets a default that depends on now, in FEWS time: at once, or when FEWS has
 * answered or failed, and again when the time jumps, e.g. when FEWS answers
 * after it failed. `apply` must leave alone what the user has chosen.
 */
export function useNowDefault(apply: (now: Date) => void): void {
  watch(
    [
      () => systemTimeAuthority.isAwaitingFews(),
      () => systemTimeAuthority.now(),
    ],
    ([isAwaiting, now]) => {
      if (!isAwaiting) apply(now)
    },
    { immediate: true },
  )
}
