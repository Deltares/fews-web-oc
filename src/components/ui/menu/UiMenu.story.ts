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

export const Nested = defineComponent({
  props: {
    theme: { type: String, default: 'light' },
    density: { type: String, default: 'compact' },
  },
  setup(props) {
    const action = ref('')
    return () =>
      frame(props as FrameProps, () => [
        h(
          UiMenu,
          { onAction: (value: string) => (action.value = value) },
          () => [
            h(UiMenuTrigger, { variant: 'outlined' }, () => 'Actions'),
            h(UiMenuContent, null, () => [
              h(UiMenuItem, { value: 'refresh' }, () => 'Refresh'),
              h(UiMenuItem, { value: 'download' }, () => 'Download'),
              h(UiMenuSeparator),
              h(UiMenuSub, null, () => [
                h(UiMenuSubTrigger, null, () => 'Export as'),
                h(UiMenuSubContent, null, () => [
                  h(UiMenuItem, { value: 'csv' }, () => 'CSV'),
                  h(UiMenuItem, { value: 'xlsx' }, () => 'Excel'),
                  h(
                    UiMenuItem,
                    { value: 'pi-xml', disabled: true },
                    () => 'PI-XML',
                  ),
                ]),
              ]),
            ]),
          ],
        ),
        h('output', { 'data-testid': 'action' }, action.value),
      ])
  },
})
