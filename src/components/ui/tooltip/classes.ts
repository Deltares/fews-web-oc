import { popupMotionClasses } from '../menu/classes'

export const tooltipClasses = [
  'tw:max-w-80 tw:px-2 tw:py-1 tw:rounded-(--ui-radius-control)',
  'tw:bg-(--ui-surface-variant) tw:text-(--ui-on-surface-variant)',
  'tw:text-(length:--ui-font-size) tw:leading-snug tw:break-words',
  popupMotionClasses,
  'tw:data-instant:transition-none',
].join(' ')
