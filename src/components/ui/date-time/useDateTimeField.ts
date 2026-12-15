/**
 * What the date and time fields share: the root attributes, the native
 * picker on touch, the app locale, today and the bounds in the display time
 * zone.
 */
import { computed, useAttrs, type ComputedRef, type StyleValue } from 'vue'
import { useI18n } from 'vue-i18n'
import { getDisplayTimeZone } from '@/lib/date/timeZone'
import { useDensity } from '@/services/useDensity'
import type { UiFieldDensity } from '../field/classes'
import {
  isValidDate,
  resolveNativePicker,
  toIsoDate,
  toIsoDateTime,
  type DateTimeGranularity,
  type NativeOnTouch,
} from './conversion'

/** `class` and `style` for the field root, when the other attributes go to the input */
export function useRootAttrs(): {
  rootClass: ComputedRef<unknown>
  rootStyle: ComputedRef<StyleValue>
} {
  const attrs = useAttrs()
  return {
    rootClass: computed(() => attrs.class),
    rootStyle: computed(() => attrs.style as StyleValue),
  }
}

/** Whether to render the native input: on touch, unless `nativeOnTouch` is false */
export function useNativePicker(
  nativeOnTouch: () => NativeOnTouch,
  density: () => UiFieldDensity | undefined,
): ComputedRef<boolean> {
  const { isTouch } = useDensity()
  return computed(() =>
    resolveNativePicker(nativeOnTouch(), density(), isTouch.value),
  )
}

/**
 * The app locale (vue-i18n), unless the field has its own: the ui-sdk.dev
 * parts would take the browser's
 */
export function useAppLocale(
  locale: () => string | undefined,
): ComputedRef<string> {
  const { locale: appLocale } = useI18n()
  return computed(() => locale() ?? appLocale.value)
}

/** The time zone, the display time zone by default, and today in it */
export function useToday(
  timeZone: () => string | undefined,
  today: () => string | undefined,
) {
  const resolvedTimeZone = computed(() => timeZone() ?? getDisplayTimeZone())
  const resolvedToday = computed(
    () => today() ?? toIsoDate(new Date(), resolvedTimeZone.value),
  )
  return { resolvedTimeZone, resolvedToday }
}

/** One hint goes to the field; several are listed under it */
export function useDateTimeHints(
  hint: () => string | undefined,
  hints: () => string[] | undefined,
): {
  primaryHint: ComputedRef<string | undefined>
  extraHints: ComputedRef<string[]>
} {
  const allHints = computed(() => [
    ...(hint() ? [hint()!] : []),
    ...(hints() ?? []),
  ])
  return {
    primaryHint: computed(() =>
      allHints.value.length === 1 ? allHints.value[0] : undefined,
    ),
    extraHints: computed(() =>
      allHints.value.length > 1 ? allHints.value : [],
    ),
  }
}

/** `min` and `max` as ISO dates and date-times in the time zone */
export function useDateTimeBounds(options: {
  min: () => Date | undefined
  max: () => Date | undefined
  granularity: () => DateTimeGranularity
  timeZone: () => string | undefined
}) {
  const { resolvedTimeZone } = useToday(options.timeZone, () => undefined)
  const boundGranularity = computed<DateTimeGranularity>(() =>
    options.granularity() === 'second' ? 'second' : 'minute',
  )
  const minDateTime = computed(() => {
    const min = options.min()
    return isValidDate(min)
      ? toIsoDateTime(min, boundGranularity.value, resolvedTimeZone.value)
      : undefined
  })
  const maxDateTime = computed(() => {
    const max = options.max()
    return isValidDate(max)
      ? toIsoDateTime(max, boundGranularity.value, resolvedTimeZone.value)
      : undefined
  })
  const minDate = computed(() => {
    const min = options.min()
    return isValidDate(min) ? toIsoDate(min, resolvedTimeZone.value) : undefined
  })
  const maxDate = computed(() => {
    const max = options.max()
    return isValidDate(max) ? toIsoDate(max, resolvedTimeZone.value) : undefined
  })
  return { resolvedTimeZone, minDateTime, maxDateTime, minDate, maxDate }
}
