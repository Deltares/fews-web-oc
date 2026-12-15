import { computed, useAttrs, type ComputedRef, type StyleValue } from 'vue'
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

export function useNativePicker(
  nativeOnTouch: () => NativeOnTouch,
  density: () => UiFieldDensity | undefined,
): ComputedRef<boolean> {
  const { isTouch } = useDensity()
  return computed(() =>
    resolveNativePicker(nativeOnTouch(), density(), isTouch.value),
  )
}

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

export function useDateTimeBounds(options: {
  min: () => Date | undefined
  max: () => Date | undefined
  granularity: () => DateTimeGranularity
  timeZone: () => string | undefined
}) {
  const resolvedTimeZone = computed(
    () => options.timeZone() ?? getDisplayTimeZone(),
  )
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
