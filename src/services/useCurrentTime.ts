import { ref, watch, type Ref } from 'vue'
import { useIntervalFn } from '@vueuse/core'
import { systemTimeAuthority } from '@/services/system-time'

/** The current time of the system, renewed while the component is there */
export function useCurrentTime(intervalMs = 30_000): Ref<Date> {
  const now = ref(systemTimeAuthority.now())
  useIntervalFn(() => (now.value = systemTimeAuthority.now()), intervalMs)
  // At once when the time jumps, such as to the first answer of FEWS
  watch(
    () => systemTimeAuthority.now(),
    (time) => (now.value = time),
  )
  return now
}
