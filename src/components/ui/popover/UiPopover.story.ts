import { defineComponent, h, ref, type Ref } from 'vue'
import { UiPopover } from './index'
import UiButton from '../button/UiButton.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

function filterButton({ props: activator }: { props: object }) {
  return h(
    UiButton,
    { ...activator, variant: 'outlined', prependIcon: 'mdi-filter' },
    () => 'Filter',
  )
}

function onDraftInput(draft: Ref<string>, event: Event) {
  draft.value = (event.target as HTMLInputElement).value
}

function filterForm(draft: Ref<string>, apply: () => void) {
  return h('div', { style: 'display: grid; gap: 8px; width: 240px' }, [
    h('label', { style: 'display: grid; gap: 4px' }, [
      'Name contains',
      h('input', {
        value: draft.value,
        onInput: (event: Event) => onDraftInput(draft, event),
        style:
          'border: 1px solid var(--ui-border); padding: 4px 8px; color: inherit; background: none',
      }),
    ]),
    h(UiButton, { variant: 'filled', onClick: apply }, () => 'Apply'),
  ])
}

function popoverStory(presentation: 'popover' | 'sheet') {
  return defineComponent({
    props: frameProps,
    setup(props) {
      const applied = ref('')
      const draft = ref('Lobith')
      const popoverSlots = {
        activator: filterButton,
        default: ({ close }: { close: () => void }) =>
          filterForm(draft, () => {
            applied.value = draft.value
            close()
          }),
      }
      return () =>
        frame(props as FrameProps, () => [
          h(
            UiPopover,
            { title: 'Filter locations', presentation },
            popoverSlots,
          ),
          h('output', { 'data-testid': 'applied' }, applied.value),
        ])
    },
  })
}

export const Popovers = popoverStory('popover')

/** A bottom sheet, as on small touch screens with `presentation="auto"` */
export const Sheet = popoverStory('sheet')

/** It stays open while the user works in the page next to it */
export const Persistent = defineComponent({
  props: frameProps,
  setup(props) {
    const count = ref(0)
    return () =>
      frame(props as FrameProps, () => [
        h(
          UiPopover,
          { label: 'Filter locations', persistent: true },
          { activator: filterButton, default: () => 'Stays open' },
        ),
        h(
          'button',
          {
            style: 'margin-left: 400px',
            onClick: () => (count.value += 1),
          },
          `Clicked ${count.value}`,
        ),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Popovers, Sheet)
