<template>
  <Toggle
    :value="value"
    :disabled="disabled"
    :aria-label="icon && !$slots.default ? label : undefined"
    :class="
      toggleClasses(resolvedVariant, {
        size: resolvedSize,
        icon: !!icon && !$slots.default,
        grouped: !!group,
        vertical: group?.vertical?.() ?? false,
      })
    "
    data-name="ui-toggle"
  >
    <UiIcon v-if="icon" :name="icon" :size="iconSizeName" />
    <slot />
  </Toggle>
</template>

<script setup lang="ts">
/**
 * A toggle in a UiToggleGroup, identified by its `value`. With only an
 * `icon` it needs a `label`, its accessible name.
 */
import { computed } from 'vue'
import { Toggle } from '@ui-sdk/vue/toggle'
import UiIcon from '../icon/UiIcon.vue'
import { useButtonGroup } from './group'
import {
  toggleClasses,
  type UiButtonSize,
  type UiToggleVariant,
} from './variants'

const props = withDefaults(
  defineProps<{
    value: string
    icon?: string
    /** Accessible name when the toggle has only an icon */
    label?: string
    disabled?: boolean
    variant?: UiToggleVariant
    size?: UiButtonSize
  }>(),
  {
    icon: undefined,
    label: undefined,
    disabled: false,
    variant: undefined,
    size: undefined,
  },
)

const group = useButtonGroup()
const resolvedVariant = computed<UiToggleVariant>(() => {
  const variant = props.variant ?? group?.variant()
  return variant === 'text' ? 'text' : 'outlined'
})
const resolvedSize = computed(() => props.size ?? group?.size() ?? 'md')
const iconSizeName = computed(() => (resolvedSize.value === 'sm' ? 'sm' : 'md'))
</script>
