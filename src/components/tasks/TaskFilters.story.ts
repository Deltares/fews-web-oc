import { defineComponent, h, ref } from 'vue'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { TaskStatus } from '@/lib/taskruns'
import TaskStatusFilterControl from './TaskStatusFilterControl.vue'

export const Status = defineComponent({
  props: frameProps,
  setup(props) {
    const selected = ref(Object.values(TaskStatus))
    return () =>
      frame(props as FrameProps, () => [
        h(TaskStatusFilterControl, {
          modelValue: selected.value,
          'onUpdate:modelValue': (value: TaskStatus[]) =>
            (selected.value = value),
        }),
        h('output', { 'data-testid': 'statuses' }, selected.value.join(', ')),
      ])
  },
})
