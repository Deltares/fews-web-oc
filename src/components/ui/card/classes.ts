/*
 * Class strings for cards and sheets. Colours, corners, border and shadows
 * come from the theme and shape tokens, paddings from the density tokens.
 */
export type UiCardVariant = 'elevated' | 'outlined' | 'flat' | 'tonal'

export type UiSheetColor = 'surface' | 'surface-light' | 'background'

const surfaces: Record<UiCardVariant, string> = {
  elevated: 'tw:bg-(--ui-surface) tw:shadow-(--ui-shadow-raised)',
  outlined:
    'tw:bg-(--ui-surface) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  flat: 'tw:bg-(--ui-surface)',
  tonal: 'tw:bg-(--ui-surface-light)',
}

const colors: Record<UiSheetColor, string> = {
  surface: 'tw:bg-(--ui-surface)',
  'surface-light': 'tw:bg-(--ui-surface-light)',
  background: 'tw:bg-(--ui-background)',
}

const sheetVariants: Record<Exclude<UiCardVariant, 'tonal'>, string> = {
  elevated: 'tw:shadow-(--ui-shadow-raised)',
  outlined:
    'tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  flat: '',
}

export function cardClasses(variant: UiCardVariant): string {
  return [
    'tw:relative tw:box-border tw:flex tw:min-w-0 tw:flex-col tw:overflow-hidden',
    'tw:rounded-(--ui-radius-container) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)',
    surfaces[variant],
  ].join(' ')
}

export function sheetClasses(
  variant: Exclude<UiCardVariant, 'tonal'>,
  color: UiSheetColor,
  rounded: boolean,
): string {
  return [
    'tw:box-border tw:text-(--ui-on-surface)',
    colors[color],
    sheetVariants[variant],
    rounded ? 'tw:rounded-(--ui-radius-container)' : '',
  ]
    .filter(Boolean)
    .join(' ')
}

export const cardItemClasses =
  'tw:flex tw:items-center tw:gap-(--ui-control-gap) tw:px-(--ui-control-px) tw:pt-3 tw:pb-1'

// Directly in a card (composed rather than through the header) the title and
// subtitle get the header's padding.
export const cardTitleClasses =
  'tw:m-0 tw:min-w-0 tw:text-base tw:font-medium tw:leading-snug tw:[overflow-wrap:anywhere] tw:[[data-name=ui-card]>&]:px-(--ui-control-px) tw:[[data-name=ui-card]>&]:pt-3'

export const cardSubtitleClasses =
  'tw:m-0 tw:min-w-0 tw:text-[0.875em] tw:leading-snug tw:text-(--ui-muted) tw:[[data-name=ui-card]>&]:px-(--ui-control-px)'

export const cardTextClasses =
  'tw:px-(--ui-control-px) tw:py-2 tw:text-(length:--ui-font-size) tw:leading-normal'

export const cardActionsClasses =
  'tw:mt-auto tw:flex tw:flex-wrap tw:items-center tw:gap-(--ui-control-gap) tw:min-h-[calc(var(--ui-control-height)+1rem)] tw:px-2 tw:py-2'
