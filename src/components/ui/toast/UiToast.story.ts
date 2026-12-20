import { defineComponent, h, onUnmounted } from 'vue'
import { createToaster, UiToastRegion } from './index'
import UiButton from '../button/UiButton.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'
import { row } from '../storyParts'

export const Toasts = defineComponent({
  props: {
    ...frameProps,
    side: { type: String, default: 'bottom' },
    duration: { type: Number, default: 5000 },
  },
  setup(props) {
    const toast = createToaster({ duration: props.duration })
    onUnmounted(() => toast.dismiss())

    const buttons: [string, () => void][] = [
      ['Default', () => toast('Display saved')],
      ['Info', () => toast.info('A new forecast is available')],
      ['Success', () => toast.success('Workflow started')],
      ['Warning', () => toast.warning('Some time series are missing')],
      [
        'Error',
        () =>
          toast.error('Download failed', {
            description: 'The server did not respond.',
          }),
      ],
      ['Loading', () => toast.loading('Importing…', { id: 'import' })],
      [
        'Undo',
        () =>
          toast('Location removed', {
            action: { label: 'Undo', onAction: () => toast('Restored') },
          }),
      ],
    ]

    return () =>
      frame(props as FrameProps, () => [
        h(
          'div',
          { style: row },
          buttons.map(([label, onClick]) =>
            h(UiButton, { variant: 'outlined', onClick }, () => label),
          ),
        ),
        h(UiToastRegion, {
          toaster: toast,
          side: props.side as 'top' | 'bottom',
        }),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Toasts)
