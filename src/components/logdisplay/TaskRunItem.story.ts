import { defineComponent, h } from 'vue'
import TaskRunItem from './TaskRunItem.vue'
import type { LogMessage } from '@/lib/log'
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

const logs = (['ERROR', 'WARN', 'WARN', 'INFO'] as const).map(
  (level) => ({ level }) as LogMessage,
)

/** In a narrow panel: T0 on the day of the entry, and on the day before */
export const Narrow = defineComponent(
  () => () =>
    h(
      'div',
      { style: 'width: 320px; display: grid; gap: 8px' },
      [Date.UTC(2026, 0, 14, 6), Date.UTC(2026, 0, 13, 6)].map((timeZero) =>
        h(TaskRunItem, {
          title: 'Rhine hydrological forecast update',
          entryTime: '2026-01-14T12:15:00Z',
          taskRun: storyTaskRun({ timeZeroTimestamp: timeZero }),
          logs,
        }),
      ),
    ),
)
