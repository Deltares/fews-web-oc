<template>
  <ButtonBase
    :class="
      buttonClasses(resolvedVariant, {
        size: resolvedSize,
        icon: true,
        grouped: !!group,
        vertical: group?.vertical?.() ?? false,
      })
    "
    :disabled="disabled"
    :loading="loading"
    :active="active"
    :spinner-size="iconSizeName"
    :aria-label="label"
    :title="tooltip ? label : undefined"
    data-name="ui-icon-button"
    :data-size="resolvedSize"
  >
    <UiIcon :name="icon" :size="iconSizeName" />
    <!-- Such as a count in the corner of the button -->
    <slot />
  </ButtonBase>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import ButtonBase from './ButtonBase.vue'
import UiIcon from '../icon/UiIcon.vue'
import { useButtonGroup } from './group'
import {
  buttonClasses,
  buttonIconSize,
  type UiButtonSize,
  type UiButtonVariant,
} from './variants'

const props = withDefaults(
  defineProps<{
    icon: string
    label: string
    variant?: UiButtonVariant
    size?: UiButtonSize
    loading?: boolean
    active?: boolean
    disabled?: boolean
    /** The label as a native tooltip; turn it off inside a `UiTooltip` */
    tooltip?: boolean
  }>(),
  {
    variant: undefined,
    size: undefined,
    loading: false,
    active: false,
    disabled: false,
    tooltip: true,
  },
)

const group = useButtonGroup()
const resolvedVariant = computed(
  () => props.variant ?? group?.variant() ?? 'text',
)
const resolvedSize = computed(() => props.size ?? group?.size() ?? 'md')
const iconSizeName = computed(() => buttonIconSize(resolvedSize.value))
</script>
