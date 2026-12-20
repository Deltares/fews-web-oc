import { defineComponent, h, ref } from 'vue'
import UiAlert from './UiAlert.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

const types = ['info', 'success', 'warning', 'error'] as const
const variants = ['filled', 'tonal', 'outlined'] as const

export const Alerts = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h(
          'div',
          { style: 'display: grid; gap: 8px; max-width: 640px' },
          variants.flatMap((variant) =>
            types.map((type) =>
              h(UiAlert, {
                type,
                variant,
                'data-testid': `${variant}-${type}`,
                text: `A ${variant} ${type} message`,
              }),
            ),
          ),
        ),
      )
  },
})

export const Closable = defineComponent({
  props: frameProps,
  setup(props) {
    const open = ref(true)
    const closed = ref(0)
    return () =>
      frame(props as FrameProps, () =>
        h('div', { style: 'display: grid; gap: 8px; max-width: 640px' }, [
          h(
            UiAlert,
            {
              type: 'error',
              variant: 'tonal',
              title: 'Import failed',
              closable: true,
              modelValue: open.value,
              'onUpdate:modelValue': (v: boolean) => (open.value = v),
              onClose: () => closed.value++,
            },
            () => 'The file has no time series.',
          ),
          h(UiAlert, {
            type: 'info',
            icon: false,
            'data-testid': 'no-icon',
            text: 'No icon',
          }),
          h('output', { 'data-testid': 'closed' }, String(closed.value)),
        ]),
      )
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Alerts, Closable)
