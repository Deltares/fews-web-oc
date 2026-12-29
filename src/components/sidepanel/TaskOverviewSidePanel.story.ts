import { defineComponent, h } from 'vue'

import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { mockFewsRequests } from '@/components/general/storyRequests'
import TaskOverviewSidePanel from './TaskOverviewSidePanel.vue'

export const Empty = defineComponent({
  props: frameProps,
  setup(props) {
    // A web service with one workflow and no task runs
    mockFewsRequests(() => ({
      workflows: [{ id: 'forecast', name: 'Forecast' }],
      moduleRunTimes: [],
      taskRuns: [],
    }))
    return () =>
      frame(props as FrameProps, () =>
        h(
          'div',
          { style: 'width: 420px; height: 400px', 'data-testid': 'panel' },
          [h(TaskOverviewSidePanel)],
        ),
      )
  },
})
