import { inject, provide, type InjectionKey } from 'vue'
import type { UiButtonSize, UiButtonVariant } from './variants'

export interface ButtonGroupContext {
  variant: () => UiButtonVariant | undefined
  size: () => UiButtonSize | undefined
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
