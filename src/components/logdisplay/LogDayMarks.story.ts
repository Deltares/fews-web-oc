import type { LogsDisplay } from '@deltares/fews-pi-requests'
import { defineComponent, h, type Component } from 'vue'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import LogDisplayComponent from './LogDisplayComponent.vue'
import LogSidePanelComponent from './LogSidePanelComponent.vue'
import { mockFewsRequests } from '@/components/general/storyRequests'

const DAY_IN_MS = 24 * 60 * 60 * 1000

/** Five days of logs, eight tasks a day, from noon UTC back */
const logs = Array.from({ length: 40 }, (_, i) => ({
  id: `log-${i}`,
  taskRunId: `task-${i}`,
  text: `Message ${(i % 8) + 1} of day ${Math.floor(i / 8) + 1}`,
  level: 'INFO',
  code: 'Import',
  entryTime: new Date(
    Date.UTC(2026, 0, 14, 12) -
      Math.floor(i / 8) * DAY_IN_MS -
      (i % 8) * 60 * 1000,
  )
    .toISOString()
    .replace('.000Z', 'Z'),
}))

/**
 * The same five days with critical and warning messages: a warning today, two
 * errors of one task run yesterday that show as one folded row, two errors
 * next to each other the day after, and a warning. The oldest two days have
 * none.
 */
const levelLogs = logs.map((log, i) => {
  if (i === 2 || i === 30) return { ...log, level: 'WARN' }
  if (i === 12 || i === 13) return { ...log, taskRunId: 'run', level: 'ERROR' }
  if (i === 19 || i === 20) return { ...log, level: 'ERROR' }
  return log
})

const logDisplay = {
  id: 'logs',
  name: 'Logs',
  systemLog: { logLevel: 'INFO' },
} as unknown as LogsDisplay

function storyOf(component: Component, style: string, messages = logs) {
  return defineComponent({
    props: frameProps,
    setup(props) {
      mockFewsRequests(() => ({
        logs: messages,
        taskRuns: [],
        workflows: [],
      }))
      return () =>
        frame(props as FrameProps, () =>
          h('div', { style: `display: flex; ${style}` }, [
            h(component, { logDisplay }),
          ]),
        )
    },
  })
}

export const Display = storyOf(LogDisplayComponent, 'height: 600px')

export const SidePanel = storyOf(
  LogSidePanelComponent,
  'flex-direction: column; width: 420px; height: 640px',
)

export const Levels = storyOf(LogDisplayComponent, 'height: 600px', levelLogs)

export const LevelsSidePanel = storyOf(
  LogSidePanelComponent,
  'flex-direction: column; width: 320px; height: 640px',
  levelLogs,
)

/** One day that fits few rows: marks only for its critical message */
export const OneDay = storyOf(
  LogDisplayComponent,
  'height: 500px',
  levelLogs.slice(16, 24).map((log, i) => ({
    ...log,
    level: i === 5 ? 'ERROR' : 'INFO',
  })),
)
