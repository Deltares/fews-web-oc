import { defineComponent, h, ref } from 'vue'
import UiButton from './UiButton.vue'
import { frame, type FrameProps } from '../storyFrame'

const frameProps = {
  theme: { type: String, default: 'light' },
  density: { type: String, default: 'compact' },
}

export const Variants = defineComponent({
  props: frameProps,
  setup(props) {
    const clicks = ref(0)
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: flex; gap: 8px; align-items: center' }, [
          h(
            UiButton,
            { variant: 'filled', onClick: () => clicks.value++ },
            () => 'Filled',
          ),
          h(UiButton, { variant: 'outlined' }, () => 'Outlined'),
          h(UiButton, { variant: 'text' }, () => 'Text'),
          h(UiButton, { variant: 'filled', disabled: true }, () => 'Disabled'),
        ]),
        h('output', { 'data-testid': 'clicks' }, String(clicks.value)),
      ])
  },
})

export const Pending = defineComponent({
  setup() {
    let resolve: () => void = () => {}
    const done = ref(false)
    return () =>
      frame({}, () => [
        h(
          UiButton,
          {
            variant: 'filled',
            onClick: () =>
              new Promise<void>((r) => {
                resolve = () => {
                  done.value = true
                  r()
                }
              }),
          },
          () => 'Save',
        ),
        h(UiButton, { onClick: () => resolve() }, () => 'Finish'),
        h('output', { 'data-testid': 'done' }, String(done.value)),
      ])
  },
})
