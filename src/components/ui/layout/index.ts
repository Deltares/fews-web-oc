/**
 * App shell and layout, in place of `v-app`, `v-layout`, `v-main` and
 * `v-footer`: flex markup and Tailwind, no behaviour. `v-container`,
 * `v-row` and `v-col` have no component: use Tailwind grid or flex
 * utilities (see docs/adr/0001-ui-component-library.md).
 */
export { default as UiLayout } from './UiLayout.vue'
export { default as UiMain } from './UiMain.vue'
export { default as UiFooter } from './UiFooter.vue'
export { default as UiSpacer } from './UiSpacer.vue'
export { cssLength } from './length'
export { default as UiSplitView } from './UiSplitView.vue'
