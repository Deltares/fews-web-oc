<template>
  <Popover
    v-model:open="open"
    :modal="modal"
    :presentation="presentation"
    @open-change="onOpenChange"
  >
    <PopoverTrigger>
      <template #render="{ props: triggerProps }">
        <slot name="activator" :props="triggerProps" />
      </template>
    </PopoverTrigger>
    <PopoverContent
      :side="side"
      :align="align"
      :side-offset="sideOffset"
      :collision-padding="8"
      :initial-focus="initialFocus"
      :class="popoverClasses"
      :aria-label="title ? undefined : label"
      :style="maxWidth ? { '--ui-popover-max-width': maxWidth } : undefined"
      data-name="ui-popover"
    >
      <PopoverTitle
        v-if="title"
        class="tw:m-0 tw:mb-2 tw:text-(length:--ui-font-size) tw:font-medium"
      >
        {{ title }}
      </PopoverTitle>
      <slot :close="close" />
    </PopoverContent>
  </Popover>
</template>

<script setup lang="ts">
/**
 * Rich content, such as a small form, next to its activator. It is placed
 * on the side with room and follows the activator. Escape, a press outside
 * or focus leaving it closes it, and focus returns to the activator.
 *
 * With `presentation="sheet"` it slides up from the bottom of the window
 * instead, as a bottom sheet that a downward swipe dismisses; `"auto"` does
 * that on small touch screens. A sheet is modal unless `modal` is false.
 */
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/vue/popover'
import { popoverClasses } from './classes'

const props = withDefaults(
  defineProps<{
    title?: string
    /** The accessible name when there is no title */
    label?: string
    side?: 'top' | 'bottom' | 'left' | 'right'
    align?: 'start' | 'center' | 'end'
    sideOffset?: number
    /** `true` makes the page inert and traps focus while it is open */
    modal?: boolean
    /** `sheet` is a bottom sheet; `auto` one on small touch screens */
    presentation?: 'popover' | 'sheet' | 'auto'
    initialFocus?: 'content' | HTMLElement | (() => HTMLElement | null)
    /**
     * It stays open while the user works next to it: only Escape, its
     * activator and its own buttons close it
     */
    persistent?: boolean
    /** A CSS length; 24rem by default, never wider than the window */
    maxWidth?: string
  }>(),
  {
    title: undefined,
    label: undefined,
    side: 'bottom',
    align: 'start',
    sideOffset: 4,
    // Not false: a sheet is modal by default, a popover is not
    modal: undefined,
    presentation: 'popover',
    initialFocus: undefined,
    persistent: false,
    maxWidth: undefined,
  },
)

const open = defineModel<boolean>('open', { default: false })

// What happens next to the popover, not in it
const outsideReasons = new Set(['outside-press', 'focus-out', 'window-blur'])

function onOpenChange(
  next: boolean,
  details: { reason: string; cancel: () => void },
) {
  if (props.persistent && !next && outsideReasons.has(details.reason)) {
    details.cancel()
  }
}

function close() {
  open.value = false
}
</script>
