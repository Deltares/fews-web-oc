import { color as parseColor } from 'd3'
import { shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { usePlaceTheme } from '@/components/ui/theme/placeTheme'
import {
  adjustTableHeaderColor,
  resolveChartColorContext,
  resolveColorOnElement,
} from '@/lib/table/adjustHeaderColor'
import { onColor } from '@/services/useBranding/palette'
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
  const { name: appTheme } = useTheme()
  // The controls of a map have the theme of the base map
  const placeTheme = usePlaceTheme()
  const userSettings = useUserSettingsStore()
  const systemTime = useSystemTimeStore()
  const adjusted = shallowRef(toValue(color))

  watch(
    () =>
      [
        toValue(color),
        toValue(element),
        appTheme.value,
        placeTheme?.value ?? appTheme.value,
        userSettings.chartEngine === 'v5'
          ? userSettings.chartColorContrast
          : 'none',
        systemTime.hasServerTime,
      ] as const,
    ([own, target, theme, place, contrast, hasFutureTint]) => {
      const context = resolveChartColorContext(
        theme,
        contrast,
        target,
        hasFutureTint,
      )
      const inChart = adjustTableHeaderColor(own, context, target)
      const surface = resolveColorOnElement(SURFACE, target)
      adjusted.value = adjustTableHeaderColor(
        inChart,
        { theme: place, background: surface, colorContrast: contrast },
        target,
      )
    },
    // The page has the colors of another theme only then
    { immediate: true, flush: 'post' },
  )
  return adjusted
}

/** The box in the color of the line, with a tick that is visible on it */
export function getCheckboxColors(ownColor: string | undefined) {
  if (!ownColor) {
    return {
      '--ui-brand': 'var(--ui-contrast)',
      '--ui-brand-contrast': 'var(--ui-surface)',
    }
  }
  const hex = parseColor(ownColor)?.formatHex()
  return {
    '--ui-brand': ownColor,
    ...(hex ? { '--ui-brand-contrast': onColor(hex) } : {}),
  }
}
