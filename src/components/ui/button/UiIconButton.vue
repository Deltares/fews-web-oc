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
  >
    <UiIcon :name="icon" :size="iconSizeName" />
  </ButtonBase>
</template>

<script setup lang="ts">
/**
 * A button with only an icon, the replacement of `<v-btn icon="…">`. The
 * `label` is required: it is the accessible name of the button. Round,
 * unless the shape is square; in a group it shares the corners of the group.
 * With `sm` the button is drawn smaller but keeps a touch target of
 * --ui-target-size.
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
    /** `mdi-<name>` or `fews:<resource>` */
    icon: string
    /** Accessible name of the button */
    label: string
    variant?: UiButtonVariant
    size?: UiButtonSize
    loading?: boolean
    active?: boolean
    disabled?: boolean
    /** Also shows the label as a native tooltip (title) */
    tooltip?: boolean
  }>(),
  {
    variant: undefined,
    size: undefined,
    loading: false,
    active: false,
    disabled: false,
    tooltip: false,
  },
)

const group = useButtonGroup()
const resolvedVariant = computed(
  () => props.variant ?? group?.variant() ?? 'text',
)
const resolvedSize = computed(() => props.size ?? group?.size() ?? 'md')
const iconSizeName = computed(() => (resolvedSize.value === 'sm' ? 'sm' : 'md'))
</script>
