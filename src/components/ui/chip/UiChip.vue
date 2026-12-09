<template>
  <Toggle
    v-if="inGroup"
    v-slot="{ state }"
    :value="value"
    :disabled="disabled"
    :class="[classes, interactiveClasses]"
    :style="chipColorStyle(color)"
    data-name="ui-chip"
  >
    <UiIcon v-if="state.pressed" name="mdi-check" size="sm" />
    <UiIcon v-else-if="prependIcon" :name="prependIcon" size="sm" />
    <slot />
    <UiIcon v-if="appendIcon" :name="appendIcon" size="sm" />
  </Toggle>
  <span
    v-else
    :class="classes"
    :style="chipColorStyle(color)"
    :data-disabled="disabled ? '' : undefined"
    data-name="ui-chip"
  >
    <UiIcon v-if="prependIcon" :name="prependIcon" size="sm" />
    <slot />
    <UiIcon v-if="appendIcon" :name="appendIcon" size="sm" />
  </span>
</template>

<script setup lang="ts">
/**
 * A chip, the replacement of v-chip: a short label, a status or a filter.
 * Outside a group it is static text. In a UiChipGroup it is a toggle with
 * a `value`, that shows a check mark when it is pressed (so not only the
 * colour tells).
 *
 * `color` is a token or, for data that brings its own colour (a parameter,
 * a status), any CSS colour.
 */
import { computed } from 'vue'
import { Toggle } from '@ui-sdk/vue/toggle'
import UiIcon from '../icon/UiIcon.vue'
import { focusRingClasses, touchTargetClasses } from '../button/variants'
import { chipColorStyle, useInChipGroup, type UiTokenColor } from './chip'

export type UiChipVariant = 'tonal' | 'filled' | 'outlined' | 'text'

const props = withDefaults(
  defineProps<{
    variant?: UiChipVariant
    color?: UiTokenColor | (string & {})
    prependIcon?: string
    appendIcon?: string
    /** Corners of a control instead of the round chip corners */
    square?: boolean
    disabled?: boolean
    /** The value of the chip in a UiChipGroup */
    value?: string
  }>(),
  {
    variant: 'tonal',
    color: 'neutral',
    prependIcon: undefined,
    appendIcon: undefined,
    square: false,
    disabled: false,
    value: undefined,
  },
)

const inGroup = useInChipGroup()

const variants: Record<UiChipVariant, string> = {
  tonal:
    'tw:border-transparent tw:bg-[color-mix(in_srgb,var(--ui-chip-color)_12%,transparent)] tw:text-[color-mix(in_srgb,var(--ui-chip-color)_75%,var(--ui-contrast))]',
  filled:
    'tw:border-transparent tw:bg-(--ui-chip-color) tw:text-(--ui-chip-on-color)',
  outlined:
    'tw:border-(--ui-chip-color) tw:bg-transparent tw:text-[color-mix(in_srgb,var(--ui-chip-color)_75%,var(--ui-contrast))]',
  text: 'tw:border-transparent tw:bg-transparent tw:text-[color-mix(in_srgb,var(--ui-chip-color)_75%,var(--ui-contrast))]',
}

const classes = computed(() => [
  'tw:relative tw:inline-flex tw:shrink-0 tw:items-center tw:gap-1 tw:align-middle',
  'tw:h-(--ui-chip-height) tw:px-[calc(var(--ui-chip-height)/2.5)]',
  'tw:border-solid tw:border-(length:--ui-border-width)',
  'tw:text-[calc(var(--ui-font-size)-0.125rem)] tw:leading-none tw:whitespace-nowrap',
  'tw:data-disabled:opacity-50',
  props.square
    ? 'tw:rounded-(--ui-radius-control)'
    : 'tw:rounded-(--ui-radius-chip)',
  variants[props.variant],
])

const interactiveClasses = [
  'tw:cursor-pointer tw:select-none tw:transition-colors',
  'tw:hover:not-data-disabled:brightness-95 tw:dark:hover:not-data-disabled:brightness-125',
  'tw:data-pressed:border-transparent tw:data-pressed:bg-(--ui-chip-color) tw:data-pressed:text-(--ui-chip-on-color)',
  'tw:data-disabled:cursor-not-allowed',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')
</script>
