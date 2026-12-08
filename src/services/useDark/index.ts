import { useTheme } from '@/services/useTheme'

/** Whether the WebOC shows the dark theme. */
export function useDark() {
  return useTheme().isDark
}
