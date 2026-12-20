import { defineComponent, h, ref } from 'vue'
import { UiDialog, UiDialogClose } from './index'
import UiButton from '../button/UiButton.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'
import { row } from '../storyParts'

type Activator = { props: object }

const field = () =>
  h('label', { style: 'display: grid; gap: 4px' }, [
    'Name',
    h('input', {
      value: 'Rhine at Lobith',
      style:
        'border: 1px solid var(--ui-border); padding: 4px 8px; color: inherit; background: none',
    }),
  ])

const closeButton = (label: string, value?: string) =>
  h(
    UiDialogClose,
    { value },
    {
      render: ({ props }: Activator) =>
        h(
          UiButton,
          { ...props, variant: value ? 'filled' : 'text' },
          () => label,
        ),
    },
  )

export const Dialogs = defineComponent({
  props: {
    ...frameProps,
    fullscreen: { type: [Boolean, String], default: 'auto' },
  },
  setup(props) {
    const result = ref('')
    const nestedOpen = ref(false)
    const persistentOpen = ref(false)
    const fullscreen = () => props.fullscreen as boolean | 'auto'

    const nested = () =>
      h(
        UiDialog,
        {
          title: 'Discard changes?',
          maxWidth: 360,
          fullscreen: false,
          open: nestedOpen.value,
          'onUpdate:open': (v: boolean) => (nestedOpen.value = v),
        },
        {
          default: () => 'The changes to this location are lost.',
          actions: () => [
            closeButton('Keep'),
            closeButton('Discard', 'discard'),
          ],
        },
      )

    const edit = () =>
      h(
        UiDialog,
        {
          title: 'Edit location',
          description: 'Changes apply to new forecasts.',
          fullscreen: fullscreen(),
          onClosed: () => (result.value = 'closed'),
        },
        {
          activator: ({ props: activator }: Activator) =>
            h(UiButton, { ...activator, variant: 'outlined' }, () => 'Edit'),
          default: () => [
            field(),
            h(
              UiButton,
              {
                variant: 'text',
                style: 'margin-top: 8px',
                onClick: () => (nestedOpen.value = true),
              },
              () => 'Reset…',
            ),
            nested(),
          ],
          actions: () => [closeButton('Cancel'), closeButton('Save', 'save')],
        },
      )

    const persistent = () =>
      h(
        UiDialog,
        {
          title: 'Run workflow',
          persistent: true,
          closable: false,
          fullscreen: fullscreen(),
          open: persistentOpen.value,
          'onUpdate:open': (v: boolean) => (persistentOpen.value = v),
        },
        {
          activator: ({ props: activator }: Activator) =>
            h(UiButton, { ...activator, variant: 'outlined' }, () => 'Run'),
          default: () => 'Choose an answer to continue.',
          actions: () => [closeButton('Cancel'), closeButton('Start', 'start')],
        },
      )

    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: row }, [edit(), persistent()]),
        h('output', { 'data-testid': 'result' }, result.value),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Dialogs)
