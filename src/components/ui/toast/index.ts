/**
 * Toasts (snackbars). Behaviour (queue, timers that pause on hover and
 * focus, announcements, swipe, F6, Escape) comes from @ui-sdk/vue/toast;
 * `UiToastRegion` adds the look.
 */
export { default as UiToastRegion } from './UiToastRegion.vue'
export { toast, type UiToaster } from './toaster'
export { createToaster } from '@ui-sdk/vue/toast'
