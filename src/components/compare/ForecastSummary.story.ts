import { defineComponent, h, ref } from 'vue'
import ForecastSummary from './ForecastSummary.vue'
import {
  seedStoryWorkflows,
  storyTaskRun,
} from '@/components/tasks/taskRunStoryFixtures'

export const Collapsed = defineComponent(() => {
  seedStoryWorkflows()
  const task = storyTaskRun()
  const expanded = ref(false)

  return () =>
    h('div', { style: 'width: 360px' }, [
      h(ForecastSummary, {
        task,
        startTime: null,
        endTime: null,
        expanded: expanded.value,
        'onUpdate:expanded': (value: boolean) => {
          expanded.value = value
        },
      }),
    ])
})
