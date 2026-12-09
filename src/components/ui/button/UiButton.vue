<template>
  <ButtonBase
    :class="[
      buttonClasses(resolvedVariant, {
        size: resolvedSize,
        grouped: !!group,
        vertical: group?.vertical?.() ?? false,
      }),
      block && 'tw:flex tw:w-full',
    ]"
    :disabled="disabled"
    :loading="loading"
    :active="active"
    :spinner-size="iconSizeName"
    data-name="ui-button"
  >
    <UiIcon v-if="prependIcon" :name="prependIcon" :size="iconSizeName" />
    <slot />
    <UiIcon v-if="appendIcon" :name="appendIcon" :size="iconSizeName" />
  </ButtonBase>
</template>

<script setup lang="ts">
/**
 * A button with a text label, the replacement of v-btn. Native attributes
 * and listeners pass through: return a Promise from @click to make it
 * pending, or set `loading` yourself. In a UiButtonGroup it takes the
 * variant and size of the group, unless it sets its own.
 *
 * For a button with only an icon use UiIconButton, which requires a label.
 */
import { computed } from 'vue'
import ButtonBase from './ButtonBase.vue'
import UiIcon from '../icon/UiIcon.vue'
import { useButtonGroup } from './group'
import {
  buttonClasses,
  type UiButtonSize,
  type UiButtonVariant,
} from './variants'

const props = withDefaults(
  defineProps<{
    /** How important the action is; default `text` (or the group's) */
    variant?: UiButtonVariant
    /** `md` follows the control height of the density, `sm` is smaller */
    size?: UiButtonSize
    /** An icon before the label, `mdi-<name>` or `fews:<resource>` */
    prependIcon?: string
    /** An icon after the label */
    appendIcon?: string
    /** Busy: shows a spinner, sets aria-busy and ignores clicks */
    loading?: boolean
    /** Shows the button as active (e.g. the current view) */
    active?: boolean
    disabled?: boolean
    /** Fills the width of its container */
    block?: boolean
  }>(),
  {
    variant: undefined,
    size: undefined,
    prependIcon: undefined,
    appendIcon: undefined,
    loading: false,
    active: false,
    disabled: false,
    block: false,
  },
)

const group = useButtonGroup()
const resolvedVariant = computed(
  () => props.variant ?? group?.variant() ?? 'text',
)
const resolvedSize = computed(() => props.size ?? group?.size() ?? 'md')
const iconSizeName = computed(() => (resolvedSize.value === 'sm' ? 'sm' : 'md'))
</script>
