/** Checks the declarations: props, generics and constants are not `any` */
import {
  toIsoDate,
  UiButton,
  type UiButtonVariant,
  type UiConfig,
  type UiSelectItem,
} from '@deltares/fews-web-oc-ui'

type Props = InstanceType<typeof UiButton>['$props']

export const variant: UiButtonVariant = 'filled'
export const props: Props = { variant, disabled: true }
export const items: UiSelectItem[] = [{ value: 'a', label: 'A' }]
export const config: UiConfig = { locale: () => 'nl' }
export const date: string = toIsoDate(new Date())

// @ts-expect-error: not a variant
export const wrongVariant: UiButtonVariant = 'elevated'
// @ts-expect-error: not a variant
export const wrongProps: Props = { variant: 'elevated' }
