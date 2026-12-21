import { defineComponent, h } from 'vue'
import TaskRunItem from './TaskRunItem.vue'
import { storyTaskRun } from '@/components/tasks/taskRunStoryFixtures'

export const Collapsed = defineComponent(
  () => () =>
    h('div', { style: 'width: 720px' }, [
      h(TaskRunItem, {
        title: 'Forecast workflow',
        entryTime: '2026-01-01T06:15:00Z',
        taskRun: storyTaskRun(),
        logs: [],
      }),
    ]),
)
