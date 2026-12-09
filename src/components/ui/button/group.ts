import { inject, provide, type InjectionKey } from 'vue'
import type { UiButtonSize, UiButtonVariant } from './variants'

/**
 * What a UiButtonGroup or UiToggleGroup tells the buttons inside it: their
 * variant and size, unless a button sets its own, and that the group owns
 * the outer corners.
 */
export interface ButtonGroupContext {
  variant: () => UiButtonVariant | undefined
  size: () => UiButtonSize | undefined
  /** Whether the group stacks its buttons vertically */
  vertical?: () => boolean
}

const buttonGroupKey: InjectionKey<ButtonGroupContext> =
  Symbol('ui-button-group')

export function provideButtonGroup(context: ButtonGroupContext) {
  provide(buttonGroupKey, context)
}

export function useButtonGroup(): ButtonGroupContext | undefined {
  return inject(buttonGroupKey, undefined)
}
