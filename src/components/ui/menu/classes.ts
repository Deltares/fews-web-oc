// Without a min-width, so a select can match the width of its trigger
export const popupClasses = [
  'tw:max-h-(--available-height) tw:overflow-auto tw:p-1',
  'tw:rounded-(--ui-radius) tw:border tw:border-(--ui-border)',
  'tw:bg-(--ui-surface-raised) tw:text-(--ui-on-surface) tw:shadow-(--ui-shadow)',
  'tw:text-(length:--ui-font-size) tw:outline-none',
].join(' ')

export const menuContentClasses = `${popupClasses} tw:min-w-40`

export const menuItemClasses = [
  'tw:flex tw:items-center tw:gap-(--ui-control-gap) tw:w-full',
  'tw:min-h-(--ui-item-height) tw:px-(--ui-control-px) tw:rounded-[calc(var(--ui-radius)-2px)]',
  'tw:cursor-default tw:select-none tw:outline-none',
  'tw:data-highlighted:bg-(--ui-hover) tw:data-open:bg-(--ui-hover)',
  'tw:data-disabled:opacity-50',
].join(' ')
