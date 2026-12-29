import { shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'
import {
  adjustTableHeaderColor,
  resolveChartColorContext,
  resolveColorOnElement,
} from '@/lib/table/adjustHeaderColor'
import { useTheme } from '@/services/useTheme'
import { useSystemTimeStore } from '@/stores/systemTime'
import { useUserSettingsStore } from '@/stores/userSettings'

/** What the panels and the menus of the map stand on */
const SURFACE = 'var(--ui-surface)'

/**
 * The color of a run outside the charts, as a line, a text or a box: the one
 * that its line has in a chart, and also visible on the panel. FEWS gives one
 * color for both themes. Undefined without a color.
 */
export function useRunColor(
  color: MaybeRefOrGetter<string | undefined>,
  element: MaybeRefOrGetter<Element | null | undefined>,
) {
  const { name: theme } = useTheme()
  const userSettings = useUserSettingsStore()
  const systemTime = useSystemTimeStore()
  const adjusted = shallowRef(toValue(color))

  watch(
    () =>
      [
        toValue(color),
        toValue(element),
        theme.value,
        userSettings.chartEngine === 'v5'
          ? userSettings.chartColorContrast
          : 'none',
        systemTime.hasServerTime,
      ] as const,
    ([own, target, themeName, contrast, hasFutureTint]) => {
      const context = resolveChartColorContext(
        themeName,
        contrast,
        target,
        hasFutureTint,
      )
      const inChart = adjustTableHeaderColor(own, context, target)
      const surface = resolveColorOnElement(SURFACE, target)
      adjusted.value = adjustTableHeaderColor(
        inChart,
        { theme: themeName, background: surface, colorContrast: contrast },
        target,
      )
    },
    // The page has the colors of another theme only then
    { immediate: true, flush: 'post' },
  )
  return adjusted
}
