import { defineComponent, h, ref } from 'vue'
import { UiExpansionPanel, UiExpansionPanels } from './index'
import type { UiSelection } from '../list/listbox'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

export const Panels = defineComponent({
  props: { ...frameProps, multiple: { type: Boolean, default: false } },
  setup(props) {
    const open = ref<UiSelection>(props.multiple ? [] : null)
    return () =>
      frame(props as FrameProps, () => [
        h(
          UiExpansionPanels,
          {
            modelValue: open.value,
            'onUpdate:modelValue': (value: UiSelection) => (open.value = value),
            multiple: props.multiple,
            style: 'max-width: 420px',
          },
          () => [
            h(UiExpansionPanel, {
              value: 'requests',
              title: 'Shared requests',
              text: 'Requests that others shared with you.',
            }),
            h(
              UiExpansionPanel,
              { value: 'mine', prependIcon: 'mdi-account' },
              {
                title: () => h('span', { class: 'tw:flex-1' }, 'My requests'),
                default: () => 'Requests you made.',
              },
            ),
            h(UiExpansionPanel, {
              value: 'archived',
              title: 'Archived',
              text: 'Not available.',
              disabled: true,
            }),
          ],
        ),
        h('output', { 'data-testid': 'open' }, JSON.stringify(open.value)),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Panels)
