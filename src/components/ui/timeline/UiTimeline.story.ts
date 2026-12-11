import { defineComponent, h } from 'vue'
import { UiTimeline, UiTimelineItem } from './index'
import UiIconButton from '../button/UiIconButton.vue'
import { frame, frameProps, type FrameProps } from '../storyFrame'

const logs = [
  {
    level: 'info',
    icon: 'mdi-information',
    color: 'info',
    time: '10:00',
    datetime: '2024-05-01T10:00:00Z',
    title: 'Import started',
    description: 'Importing observations from 12 stations',
  },
  {
    level: 'warning',
    icon: 'mdi-alert',
    color: 'warning',
    time: '10:02',
    datetime: '2024-05-01T10:02:00Z',
    title: 'Station Olst missing',
    description: 'No data received in the last 6 hours',
  },
  {
    level: 'error',
    icon: 'mdi-alert-circle',
    color: 'error',
    time: '10:05',
    datetime: '2024-05-01T10:05:00Z',
    title: 'Forecast failed',
    description: 'Sobek exited with code 3',
  },
]

export const Log = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h(UiTimeline, { 'aria-label': 'Log', style: 'width: 400px' }, () =>
          logs.map((log) =>
            h(
              UiTimelineItem,
              {
                key: log.datetime,
                title: log.title,
                time: log.time,
                datetime: log.datetime,
                description: log.description,
                icon: log.icon,
                color: log.color,
              },
              {
                append: () =>
                  h(UiIconButton, {
                    icon: 'mdi-dots-vertical',
                    variant: 'text',
                    size: 'sm',
                    label: `Actions for ${log.title}`,
                  }),
              },
            ),
          ),
        ),
      )
  },
})

export const Steps = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h(
          UiTimeline,
          { 'aria-label': 'Workflow', style: 'width: 400px' },
          () => [
            h(UiTimelineItem, {
              title: 'Import',
              status: 'complete',
              time: '10:00',
            }),
            h(UiTimelineItem, {
              title: 'Forecast',
              status: 'current',
              time: '10:05',
            }),
            h(UiTimelineItem, { title: 'Export', status: 'upcoming' }),
          ],
        ),
      )
  },
})
