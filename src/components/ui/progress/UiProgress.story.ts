import { defineComponent, h, ref } from 'vue'
import UiProgressCircular from './UiProgressCircular.vue'
import UiProgressLinear from './UiProgressLinear.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'
import { row } from '../storyParts'

export const Progress = defineComponent({
  props: frameProps,
  setup(props) {
    const value = ref(40)
    return () =>
      frame(props as FrameProps, () =>
        h('div', { style: 'display: grid; gap: 16px; max-width: 480px' }, [
          h('div', { style: row }, [
            h(UiProgressCircular, {
              label: 'Loading locations',
              'data-testid': 'spinner',
            }),
            h(UiProgressCircular, {
              value: value.value,
              label: 'Download',
              size: 'lg',
              color: 'primary',
            }),
            h(UiProgressCircular, { size: 20, 'data-testid': 'decorative' }),
            h(UiProgressCircular, { size: 'sm', color: 'error' }),
          ]),
          h(UiProgressLinear, { label: 'Loading data' }),
          h(UiProgressLinear, {
            value: value.value,
            label: 'Import',
            color: 'success',
          }),
          h('input', {
            type: 'range',
            'aria-label': 'Value',
            value: value.value,
            onInput: (e: Event) =>
              (value.value = Number((e.target as HTMLInputElement).value)),
          }),
        ]),
      )
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Progress)
