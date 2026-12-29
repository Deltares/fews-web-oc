<template>
  <Toggle
    v-if="inGroup"
    v-slot="{ state }"
    :value="value"
    :disabled="disabled"
    :class="[
      classes,
      interactiveClasses,
      variant === 'filled' && chipFilledHoverClasses,
    ]"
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
    :aria-disabled="disabled ? 'true' : undefined"
    data-name="ui-chip"
  >
    <UiIcon v-if="prependIcon" :name="prependIcon" size="sm" />
    <slot />
    <UiIcon v-if="appendIcon" :name="appendIcon" size="sm" />
  </span>
</template>

<script setup lang="ts">
// A pressed chip shows a check mark, so not only its colour tells.
import { computed } from 'vue'
import { Toggle } from '@ui-sdk/vue/toggle'
import UiIcon from '../icon/UiIcon.vue'
import {
  chipClasses,
  chipColorStyle,
  chipFilledHoverClasses,
  chipInteractiveClasses as interactiveClasses,
  useInChipGroup,
  type UiChipVariant,
  type UiTokenColor,
} from './chip'

export type { UiChipVariant } from './chip'

const props = withDefaults(
  defineProps<{
    variant?: UiChipVariant
    color?: UiTokenColor | (string & {})
    prependIcon?: string
    appendIcon?: string
    square?: boolean
    disabled?: boolean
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

const classes = computed(() => chipClasses(props.variant, props.square))
</script>
