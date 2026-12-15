/**
 * Tabs and windows, in place of `v-tabs`, `v-tab`, `v-tabs-window`,
 * `v-window` and `v-window-item`.
 */
export { default as UiTabs } from './UiTabs.vue'
export { default as UiTab } from './UiTab.vue'
export { default as UiTabPanel } from './UiTabPanel.vue'
export { default as UiWindow } from './UiWindow.vue'
export { default as UiWindowItem } from './UiWindowItem.vue'
export { createTabsController } from '@ui-sdk/vue/tabs'
export type { TabsController } from '@ui-sdk/vue/tabs'
export type { UiTabItem, UiTabsAlign } from './tabs'
