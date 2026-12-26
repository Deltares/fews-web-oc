import { ref, type Ref } from 'vue'
import { useIntervalFn } from '@vueuse/core'
import { systemTimeAuthority } from '@/services/system-time'

/** The current time of the system, renewed while the component is there */
export function useCurrentTime(intervalMs = 30_000): Ref<Date> {
  const now = ref(systemTimeAuthority.now())
  useIntervalFn(() => (now.value = systemTimeAuthority.now()), intervalMs)
  return now
}
