<template>
  <Tooltip
    v-model:open="open"
    :delay="delay"
    :close-delay="closeDelay"
    :disabled="disabled"
    :toggleable="toggleable"
    :type="type"
  >
    <TooltipTrigger>
      <template #render="{ props: triggerProps }">
        <slot name="activator" :props="activatorProps(triggerProps)" />
      </template>
    </TooltipTrigger>
    <TooltipContent
      :side="side"
      :align="align"
      :side-offset="sideOffset"
      :collision-padding="8"
      :class="tooltipClasses"
      data-name="ui-tooltip"
    >
      <slot>{{ text }}</slot>
    </TooltipContent>
  </Tooltip>
</template>

<script setup lang="ts">
/**
 * A short label for its activator, shown after `delay` on hover and at once
 * on keyboard focus; Escape closes it. On a touch screen a long press opens
 * it (`long-press`), or with `toggleable` a tap. Bind the slot props to the
 * activator: `<template #activator="{ props }"><UiButton v-bind="props" />`.
 */
import { mergeProps, onBeforeUnmount } from 'vue'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/vue/tooltip'
import { createLongPress } from './longPress'
import { tooltipClasses } from './classes'

const props = withDefaults(
  defineProps<{
    text?: string
    side?: 'top' | 'bottom' | 'left' | 'right'
    align?: 'start' | 'center' | 'end'
    sideOffset?: number
    /** Hover delay in ms before it opens */
    delay?: number
    closeDelay?: number
    disabled?: boolean
    /** A press on the activator opens and closes it, also on touch */
    toggleable?: boolean
    /** `label` repeats the name of the activator; `description` adds to it */
    type?: 'label' | 'description'
    longPress?: boolean
  }>(),
  {
    text: undefined,
    side: 'bottom',
    align: 'center',
    sideOffset: 4,
    delay: 500,
    closeDelay: 0,
    disabled: false,
    toggleable: false,
    type: undefined,
    longPress: true,
  },
)

const open = defineModel<boolean>('open', { default: false })

const hold = createLongPress({
  open: () => (open.value = true),
  close: () => (open.value = false),
  isOpen: () => open.value,
})
onBeforeUnmount(hold.stop)

function activatorProps(triggerProps: Record<string, unknown>) {
  if (!props.longPress || props.toggleable || props.disabled) {
    return triggerProps
  }
  return mergeProps(triggerProps, hold.props)
}
</script>
