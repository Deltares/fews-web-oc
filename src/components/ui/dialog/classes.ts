export const dialogBackdropClasses = [
  'tw:fixed tw:inset-0 tw:bg-(--ui-scrim)',
  'tw:transition-opacity tw:duration-200 tw:motion-reduce:transition-none',
  'tw:data-starting-style:opacity-0 tw:data-ending-style:opacity-0',
].join(' ')

const base = [
  'tw:fixed tw:flex tw:flex-col tw:overflow-hidden tw:outline-none',
  'tw:bg-(--ui-surface-raised) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)',
  'tw:transition-[opacity,scale,translate] tw:duration-200 tw:motion-reduce:transition-none',
  'tw:data-starting-style:opacity-0 tw:data-ending-style:opacity-0',
].join(' ')

const windowed = [
  'tw:inset-0 tw:m-auto tw:h-fit tw:w-[calc(100%-2rem)] tw:max-w-(--ui-dialog-width)',
  'tw:max-h-[calc(var(--visual-viewport-height,100dvh)-2rem)]',
  'tw:rounded-(--ui-radius-container) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:shadow-(--ui-shadow-dialog)',
  'tw:data-starting-style:scale-95 tw:data-ending-style:scale-95',
].join(' ')

// Fills the visible part of the window, clear of notches and home bars
const fullscreen = [
  'tw:inset-x-0 tw:top-0 tw:m-0 tw:w-full tw:max-w-none',
  'tw:h-[var(--visual-viewport-height,100dvh)] tw:max-h-none',
  'tw:pt-[env(safe-area-inset-top)] tw:pb-[env(safe-area-inset-bottom)]',
  'tw:ps-[env(safe-area-inset-left)] tw:pe-[env(safe-area-inset-right)]',
  'tw:data-starting-style:translate-y-4 tw:data-ending-style:translate-y-4',
].join(' ')

export function dialogContentClasses(isFullscreen: boolean): string {
  return `${base} ${isFullscreen ? fullscreen : windowed}`
}
