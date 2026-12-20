import { defineComponent, h, ref } from 'vue'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import SelectCard from './SelectCard.vue'

interface Method {
  id: string
  label: string
}

// Objects as values, like the analysis functions use them
const methods: Method[] = [
  { id: 'mean', label: 'Mean' },
  { id: 'min', label: 'Minimum' },
  { id: 'max', label: 'Maximum' },
]

export const Multiple = defineComponent({
  props: frameProps,
  setup(props) {
    const selected = ref<Method[]>([methods[0]])
    return () =>
      frame(props as FrameProps, () => [
        h(SelectCard<Method, Method, true>, {
          items: methods,
          label: 'Resampling methods',
          multiple: true,
          getItemValue: (item: Method) => item,
          getItemTitle: (item: Method) => item.label,
          modelValue: selected.value,
          'onUpdate:modelValue': (value: Method[]) => (selected.value = value),
          style: 'height: 200px',
        }),
        h(
          'output',
          { 'data-testid': 'selected' },
          selected.value.map((method) => method.id).join(','),
        ),
      ])
  },
})

export const Single = defineComponent({
  props: frameProps,
  setup(props) {
    const selected = ref<string | undefined>('min')
    return () =>
      frame(props as FrameProps, () => [
        h(SelectCard<string, string, false>, {
          items: methods.map((method) => method.id),
          label: 'Regression equation',
          modelValue: selected.value,
          'onUpdate:modelValue': (value: string | undefined) =>
            (selected.value = value),
          style: 'height: 200px',
        }),
        h('output', { 'data-testid': 'selected' }, selected.value ?? ''),
      ])
  },
})

export const Matrix = matrixOf(Multiple, Single)
