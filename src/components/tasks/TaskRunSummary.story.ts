import { defineComponent, h, ref } from 'vue'
import TaskRunSummary from './TaskRunSummary.vue'
import { TaskStatus } from '@/lib/taskruns'
import { seedStoryWorkflows, storyTaskRun } from './taskRunStoryFixtures'

export const Collapsed = defineComponent(() => {
  seedStoryWorkflows()
  const task = storyTaskRun({
    status: TaskStatus.Running,
    completionTimestamp: null,
  })
  const expanded = ref(false)
  const followed = ref(false)

  return () =>
    h('div', { style: 'width: 360px' }, [
      h(TaskRunSummary, {
        task,
        isFollowed: followed.value,
        expanded: expanded.value,
        'onUpdate:expanded': (value: boolean) => {
          expanded.value = value
        },
        onFollow: () => {
          followed.value = true
        },
        onUnfollow: () => {
          followed.value = false
        },
      }),
    ])
})
