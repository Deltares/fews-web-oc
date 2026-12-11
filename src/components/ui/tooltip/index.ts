/**
 * Tooltip. Behaviour (hover delay and grouping, keyboard focus, Escape,
 * placement) comes from @ui-sdk/vue/tooltip; `UiTooltip` adds the look and a
 * long press on touch screens.
 */
export { default as UiTooltip } from './UiTooltip.vue'
export { createLongPress, holdDuration, moveTolerance } from './longPress'
