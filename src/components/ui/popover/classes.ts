import { popupClasses } from '../menu/classes'

// Fade and scale in from the trigger, as menus. Only for a popover: a sheet
// slides in, and ui-sdk moves it with `translate`.
const popoverMotionClasses = [
  'tw:origin-(--transform-origin) tw:transition-[opacity,scale] tw:duration-150',
  'tw:data-[presentation=popover]:data-starting-style:opacity-0 tw:data-[presentation=popover]:data-starting-style:scale-95',
  'tw:data-[presentation=popover]:data-ending-style:opacity-0 tw:data-[presentation=popover]:data-ending-style:scale-95',
  'tw:motion-reduce:transition-none',
].join(' ')

// A bottom sheet: the width of the window, rounded at the top only, clear of
// the home bar
const sheetClasses = [
  'tw:data-[presentation=sheet]:w-full tw:data-[presentation=sheet]:max-w-none',
  'tw:data-[presentation=sheet]:rounded-b-none tw:data-[presentation=sheet]:border-b-0',
  'tw:data-[presentation=sheet]:pb-[max(0.75rem,env(safe-area-inset-bottom))]',
].join(' ')

export const popoverClasses = `${popupClasses} tw:p-3 tw:max-w-[min(var(--ui-popover-max-width,24rem),calc(100vw-1rem))] ${popoverMotionClasses} ${sheetClasses}`
