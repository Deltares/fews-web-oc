import { defineComponent, h } from 'vue'

import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { mockFewsRequests } from '@/components/general/storyRequests'
import TaskOverviewSidePanel from './TaskOverviewSidePanel.vue'

/** A web service with two workflows, and these task runs */
function storyOf(taskRuns: object[]) {
  return defineComponent({
    props: { ...frameProps, width: { type: Number, default: 420 } },
    setup(props) {
      mockFewsRequests(() => ({
        workflows: [
          { id: 'forecast', name: 'Forecast' },
          { id: 'import', name: 'Import' },
        ],
        moduleRunTimes: [],
        whatIfTemplates: [],
        taskRuns,
      }))
      return () =>
        frame(props as FrameProps, () =>
          h(
            'div',
            {
              style: `width: ${props.width}px; height: 400px`,
              'data-testid': 'panel',
            },
            [h(TaskOverviewSidePanel)],
          ),
        )
    },
  })
}

export const Empty = storyOf([])

const HOUR = 60 * 60 * 1000

/**
 * Three current tasks, and 24 that are not, one every two hours from noon UTC
 * back: over three days. An import failed on the second day, two next to each
 * other on the third.
 */
const taskRuns = Array.from({ length: 27 }, (_, i) => {
  const time = Date.UTC(2026, 0, 14, 12) - Math.max(i - 3, 0) * 2 * HOUR
  const at = (offset: number) =>
    new Date(time + offset).toISOString().replace('.000Z', 'Z')
  const hasFailed = [12, 22, 23].includes(i)
  return {
    id: `task-${i}`,
    forecast: true,
    current: i < 3,
    status: hasFailed ? 'failed' : 'completed fully successful',
    workflowId: hasFailed ? 'import' : 'forecast',
    time0: at(0),
    dispatchTime: at(5 * 60 * 1000),
    completionTime: at(15 * 60 * 1000),
    user: 'forecaster',
    description: `Task ${i}`,
    fssId: 'fss-1',
  }
})

export const Days = storyOf(taskRuns)
