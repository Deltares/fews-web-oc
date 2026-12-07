import { defineComponent, h, ref } from 'vue'
import {
  UiMenu,
  UiMenuContent,
  UiMenuItem,
  UiMenuSeparator,
  UiMenuSub,
  UiMenuSubContent,
  UiMenuSubTrigger,
  UiMenuTrigger,
} from './index'
import { frame, type FrameProps } from '../storyFrame'

// Slot contents as separate functions, to keep the render functions flat
const exportItems = () => [
  h(UiMenuItem, { value: 'csv' }, () => 'CSV'),
  h(UiMenuItem, { value: 'xlsx' }, () => 'Excel'),
  h(UiMenuItem, { value: 'pi-xml', disabled: true }, () => 'PI-XML'),
]

const exportSub = () => [
  h(UiMenuSubTrigger, null, () => 'Export as'),
  h(UiMenuSubContent, null, exportItems),
]

const menuItems = () => [
  h(UiMenuItem, { value: 'refresh' }, () => 'Refresh'),
  h(UiMenuItem, { value: 'download' }, () => 'Download'),
  h(UiMenuSeparator),
  h(UiMenuSub, null, exportSub),
]

const menu = () => [
  h(UiMenuTrigger, { variant: 'outlined' }, () => 'Actions'),
  h(UiMenuContent, null, menuItems),
]

export const Nested = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
  },
  setup(props) {
    const action = ref('')
    const onAction = (value: string) => (action.value = value)
    return () =>
      frame(props as FrameProps, () => [
        h(UiMenu, { onAction }, menu),
        h('output', { 'data-testid': 'action' }, action.value),
      ])
  },
})
