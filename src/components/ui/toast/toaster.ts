import { createToaster } from '@ui-sdk/vue/toast'

/**
 * The application's toasts: `toast('Saved')`, `toast.success(…)`,
 * `toast.error(…)`, `toast.promise(…)`, `toast.dismiss(id)`. Shown by
 * `UiToastRegion`, placed once near the root of the app. Callable from
 * anywhere, also outside components (stores, services).
 */
export const toast = createToaster({ duration: 5000 })

export type UiToaster = typeof toast
