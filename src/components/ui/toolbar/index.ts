/**
 * Toolbars, in place of `v-toolbar`, `v-app-bar` and `v-toolbar-items`.
 * `UiToolbar` is the bar; `UiToolbarItems` makes a set of controls one tab
 * stop with arrow keys between them (the ui-sdk.dev Toolbar).
 */
export { default as UiToolbar } from './UiToolbar.vue'
export { default as UiToolbarItems } from './UiToolbarItems.vue'
export { default as UiToolbarButton } from './UiToolbarButton.vue'
export { default as UiToolbarSeparator } from './UiToolbarSeparator.vue'
export {
  ToolbarButton as UiToolbarButtonBase,
  ToolbarGroup as UiToolbarGroup,
  ToolbarInput as UiToolbarInput,
  ToolbarLink as UiToolbarLink,
  createToolbarController,
} from '@ui-sdk/vue/toolbar'
export type { ToolbarController } from '@ui-sdk/vue/toolbar'
export type { UiToolbarColor } from './classes'
