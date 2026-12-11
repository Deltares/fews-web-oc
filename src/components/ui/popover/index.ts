/**
 * Popover. Behaviour (placement and collisions, Escape, outside press, focus
 * return) comes from @ui-sdk/vue/popover; `UiPopover` adds the look.
 */
export { default as UiPopover } from './UiPopover.vue'
export {
  PopoverClose as UiPopoverClose,
  createPopoverController,
} from '@ui-sdk/vue/popover'
