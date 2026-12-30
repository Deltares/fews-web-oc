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
import { computed } from 'vue'
import { Toggle } from '@ui-sdk/vue/toggle'
import UiIcon from '../icon/UiIcon.vue'
import { useButtonGroup } from './group'
import {
  buttonIconSize,
  toggleClasses,
  type UiButtonSize,
  type UiToggleVariant,
} from './variants'

const props = withDefaults(
  defineProps<{
    value: string
    icon?: string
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
const iconSizeName = computed(() => buttonIconSize(resolvedSize.value))
</script>
