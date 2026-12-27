import { defineComponent, h, ref } from 'vue'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import type { KeptStatus } from '@/services/useKeptPicture'
import KeptPictureControl from './KeptPictureControl.vue'

const states: [KeptStatus, string][] = [
  ['ready', '26 Dec 17:00'],
  ['ready', '26 Dec 17:00 · member 12 · T0 26 Dec 06:00'],
  ['same', '26 Dec 17:00'],
  ['loading', '26 Dec 17:00'],
  ['waiting', '26 Dec 17:00'],
  ['failed', '26 Dec 17:00'],
]

/** The button to flip to picture B, in all its states */
export const States = defineComponent({
  props: { ...frameProps, width: { type: Number, default: 380 } },
  setup(props) {
    const isOn = ref(states.map(() => false))
    return () =>
      frame(props as unknown as FrameProps, () =>
        h(
          'div',
          {
            style: `display: flex; flex-direction: column; gap: 8px; width: ${props.width}px`,
          },
          states.map(([status, name], index) =>
            h(KeptPictureControl, {
              key: index,
              status,
              name,
              modelValue: isOn.value[index],
              'onUpdate:modelValue': (on: boolean) => (isOn.value[index] = on),
            }),
          ),
        ),
      )
  },
})

export const Matrix = matrixOf(States)
