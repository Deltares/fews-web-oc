import { defineComponent, h, ref } from 'vue'
import { UiPopover } from './index'
import UiButton from '../button/UiButton.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

function popoverStory(presentation: 'popover' | 'sheet') {
  return defineComponent({
    props: frameProps,
    setup(props) {
      const applied = ref('')
      const draft = ref('Lobith')
      return () =>
        frame(props as FrameProps, () => [
          h(
            UiPopover,
            { title: 'Filter locations', presentation },
            {
              activator: ({ props: activator }: { props: object }) =>
                h(
                  UiButton,
                  {
                    ...activator,
                    variant: 'outlined',
                    prependIcon: 'mdi-filter',
                  },
                  () => 'Filter',
                ),
              default: ({ close }: { close: () => void }) =>
                h('div', { style: 'display: grid; gap: 8px; width: 240px' }, [
                  h('label', { style: 'display: grid; gap: 4px' }, [
                    'Name contains',
                    h('input', {
                      value: draft.value,
                      onInput: (e: Event) =>
                        (draft.value = (e.target as HTMLInputElement).value),
                      style:
                        'border: 1px solid var(--ui-border); padding: 4px 8px; color: inherit; background: none',
                    }),
                  ]),
                  h(
                    UiButton,
                    {
                      variant: 'filled',
                      onClick: () => {
                        applied.value = draft.value
                        close()
                      },
                    },
                    () => 'Apply',
                  ),
                ]),
            },
          ),
          h('output', { 'data-testid': 'applied' }, applied.value),
        ])
    },
  })
}

export const Popovers = popoverStory('popover')

/** A bottom sheet, as on small touch screens with `presentation="auto"` */
export const Sheet = popoverStory('sheet')

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Popovers, Sheet)
