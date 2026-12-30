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
 * Button on top of the ui-sdk.dev Button behavior. Native attributes and
 * listeners pass through: return a Promise from @click to make it pending.
 */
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
    variant?: UiButtonVariant
    size?: UiButtonSize
    prependIcon?: string
    appendIcon?: string
    loading?: boolean
    active?: boolean
    disabled?: boolean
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
const iconSizeName = computed(() => buttonIconSize(resolvedSize.value))
</script>
