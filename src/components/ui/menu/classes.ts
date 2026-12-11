// Fade and scale in from the trigger; none for prefers-reduced-motion
export const popupMotionClasses = [
  'tw:origin-(--transform-origin) tw:transition-[opacity,scale] tw:duration-150',
  'tw:data-starting-style:opacity-0 tw:data-starting-style:scale-95',
  'tw:data-ending-style:opacity-0 tw:data-ending-style:scale-95',
  'tw:motion-reduce:transition-none',
].join(' ')

// Without a min-width, so a select can match the width of its trigger
export const popupClasses = [
  'tw:max-h-(--available-height) tw:overflow-auto tw:p-1',
  'tw:rounded-(--ui-radius-container) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface-raised) tw:text-(--ui-on-surface) tw:shadow-(--ui-shadow)',
  'tw:text-(length:--ui-font-size) tw:outline-none',
].join(' ')

export const menuContentClasses = `${popupClasses} tw:min-w-40`

export const menuItemClasses = [
  'tw:flex tw:items-center tw:gap-(--ui-control-gap) tw:w-full',
  // Inside the popup's 4px padding; never negative for square corners
  'tw:min-h-(--ui-item-height) tw:px-(--ui-control-px) tw:rounded-[max(0px,calc(var(--ui-radius-container)-2px))]',
  'tw:cursor-default tw:select-none tw:outline-none',
  'tw:data-highlighted:bg-(--ui-hover) tw:data-open:bg-(--ui-hover)',
  'tw:data-disabled:opacity-50',
].join(' ')
