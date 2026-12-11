/**
 * Dialog. Behaviour (focus trap and return, inert page, scroll lock, Escape,
 * outside press, nested dialogs) comes from @ui-sdk/vue/dialog; `UiDialog`
 * adds the look and the fullscreen layout on small screens.
 */
export { default as UiDialog } from './UiDialog.vue'
export {
  DialogClose as UiDialogClose,
  createDialogController,
} from '@ui-sdk/vue/dialog'
export { isFullscreen, type UiDialogFullscreen } from './fullscreen'
