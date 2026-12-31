import type {
  ForecasterNoteGroup,
  LogsDisplay,
} from '@deltares/fews-pi-requests'
import { defineComponent, h, type Component } from 'vue'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import LogDisplayComponent from './LogDisplayComponent.vue'
import LogSidePanelComponent from './LogSidePanelComponent.vue'
import { mockFewsRequests } from '@/components/general/storyRequests'

declare global {
  interface Window {
    acknowledgeErrors?: () => void
    addLogs?: () => void
    changeLogs?: (change: LogChange) => void
    /** How many answers with logs there were */
    logAnswers?: number
  }
}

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

/** Today is one task run of 30 messages, of which one is an error */
export const LongRun = storyOf(LogDisplayComponent, 'height: 600px', [
  ...Array.from({ length: 30 }, (_, i) => ({
    ...logs[0],
    id: `run-${i}`,
    taskRunId: 'run',
    text: `Message ${i + 1} of the run`,
    level: i === 20 ? 'ERROR' : 'INFO',
  })),
  ...logs.slice(8),
])

/** Its errors are acknowledged once the test asks, shown after a refresh */
export const RefreshSidePanel = defineComponent({
  props: frameProps,
  setup(props) {
    let acknowledged = false
    window.acknowledgeErrors = () => (acknowledged = true)
    mockFewsRequests(() => ({
      logs: levelLogs.map((log) => ({
        ...log,
        eventAcknowledged: acknowledged && log.level === 'ERROR',
      })),
      taskRuns: [],
      workflows: [],
    }))
    return () =>
      frame(props as FrameProps, () =>
        h(
          'div',
          {
            style:
              'display: flex; flex-direction: column; width: 320px; height: 640px',
          },
          [
            h(LogSidePanelComponent, {
              logDisplay,
              noteGroup: undefined,
              taskRunId: undefined,
            }),
          ],
        ),
      )
  },
})

const createNewLogs = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    ...logs[0],
    id: `new-${i}`,
    taskRunId: `new-${i}`,
    text: `New message ${i + 1}`,
    entryTime: `2026-01-14T12:0${i + 1}:00Z`,
  }))

function newLogsStory(component: Component, style: string) {
  return defineComponent({
    props: frameProps,
    setup(props) {
      let added = 0
      window.addLogs = () => (added += 3)
      window.logAnswers = 0
      mockFewsRequests(() => {
        window.logAnswers!++
        return {
          logs: [...createNewLogs(added), ...logs],
          taskRuns: [],
          workflows: [],
        }
      })
      return () =>
        frame(props as FrameProps, () =>
          h('div', { style: `display: flex; ${style}` }, [
            h(component, { logDisplay }),
          ]),
        )
    },
  })
}

/** Three more messages each time the test asks, shown after a refresh */
export const NewLogs = newLogsStory(LogDisplayComponent, 'height: 600px')

export const NewLogsSidePanel = newLogsStory(
  LogSidePanelComponent,
  'flex-direction: column; width: 420px; height: 640px',
)

/**
 * Task runs with notes of the user between them. A new note is there after a
 * refresh, together with three more messages each time the test asks.
 */
function notesStory(component: Component, style: string) {
  return defineComponent({
    props: frameProps,
    setup(props) {
      let added = 0
      window.addLogs = () => (added += 3)
      const createNote = (id: string, text: string, entryTime: string) => ({
        ...logs[0],
        id,
        taskRunId: 'notes',
        user: 'Current User Preferred Username',
        text,
        entryTime,
      })
      const notes = [3, 11, 19].map((index) =>
        createNote(
          `note-${index}`,
          `Note ${index}`,
          logs[index].entryTime.replace(':00Z', ':30Z'),
        ),
      )
      mockFewsRequests((url) => {
        if (url.includes('forecasternote')) {
          notes.unshift(
            createNote('own', 'My new note', '2026-01-14T12:30:00Z'),
          )
          return {}
        }
        const system = [...createNewLogs(added), ...logs]
        return {
          logs: url.includes('logType=manual') ? notes : system,
          taskRuns: [],
          workflows: [],
        }
      })
      return () =>
        frame(props as FrameProps, () =>
          h('div', { style: `display: flex; ${style}` }, [
            h(component, {
              logDisplay: {
                ...logDisplay,
                manualLog: { noteGroupId: 'notes' },
              },
              noteGroup: {
                id: 'notes',
                name: 'Notes',
                note: {
                  eventCodeId: 'note',
                  maxNumberOfLines: 5,
                  maxNumberOfCharactersInLine: 80,
                },
              },
            }),
          ]),
        )
    },
  })
}

export const Notes = notesStory(LogDisplayComponent, 'height: 600px')

export const NotesSidePanel = notesStory(
  LogSidePanelComponent,
  'flex-direction: column; width: 420px; height: 640px',
)

interface LogChange {
  /** New notes above the others */
  added?: number
  /** Of every fourth note, of three lines before */
  lines?: number
  /** Messages of the newest run, of two before */
  messages?: number
}

/** Runs and notes, each at its own time, which change as the test asks */
export const ChangingRows = defineComponent({
  props: frameProps,
  setup(props) {
    let state: Required<LogChange> = { added: 0, lines: 3, messages: 2 }
    window.changeLogs = (change) => (state = { ...state, ...change })
    window.logAnswers = 0
    const NEWEST = Date.UTC(2026, 0, 14, 20)
    const timeOf = (minutes: number) =>
      new Date(NEWEST + minutes * 60_000).toISOString().replace('.000Z', 'Z')
    const createLog = (id: string, minutes: number, text: string) => ({
      ...logs[0],
      id,
      taskRunId: id,
      user: 'Forecaster',
      text,
      entryTime: timeOf(minutes),
    })
    const linesOf = (count: number) =>
      Array.from({ length: count }, (_, i) => `Line ${i + 1}`).join('\n')
    const indexes = Array.from({ length: 80 }, (_, i) => i)
    mockFewsRequests((url) => {
      if (url.includes('logType=')) window.logAnswers!++
      const { added, lines, messages } = state
      const notes = [
        ...Array.from({ length: added }, (_, i) =>
          createLog(`new-${i}`, i + 1, 'New note'),
        ),
        ...indexes
          .filter((i) => i % 2 === 1)
          .map((i) =>
            createLog(`note-${i}`, -i, linesOf(i % 8 === 1 ? lines : 1)),
          ),
      ]
      const runs = indexes
        .filter((i) => i % 2 === 0)
        .flatMap((i) =>
          Array.from({ length: i === 2 ? messages : 1 }, (_, part) => ({
            ...createLog(`run-${i}`, -i, `Message ${part + 1}`),
            id: `run-${i}-${part}`,
          })),
        )
      return {
        logs: url.includes('logType=manual') ? notes : runs,
        taskRuns: [],
        workflows: [],
      }
    })
    return () =>
      frame(props as FrameProps, () =>
        h('div', { style: 'display: flex; height: 600px' }, [
          h(LogDisplayComponent, {
            logDisplay: { ...logDisplay, manualLog: { noteGroupId: 'notes' } },
            noteGroup: {
              id: 'notes',
              name: 'Notes',
              note: {
                eventCodeId: 'note',
                maxNumberOfLines: 5,
                maxNumberOfCharactersInLine: 80,
              },
            } as unknown as ForecasterNoteGroup,
          }),
        ]),
      )
  },
})

/** Manual messages, of which the newest errors are acknowledged */
export const Acknowledged = defineComponent({
  props: frameProps,
  setup(props) {
    // Today's error and warning and one of yesterday are acknowledged
    const levels: Record<number, string> = {
      1: 'ERROR',
      3: 'WARN',
      10: 'ERROR',
      18: 'ERROR',
    }
    const messages = logs.slice(0, 24).map((log, i) => ({
      ...log,
      user: 'Forecaster',
      level: levels[i] ?? 'INFO',
      eventAcknowledged: [1, 3, 10].includes(i),
    }))
    mockFewsRequests(() => ({ logs: messages, taskRuns: [], workflows: [] }))
    const manual = {
      id: 'logs',
      name: 'Logs',
      manualLog: { noteGroupId: 'notes' },
    } as unknown as LogsDisplay
    const noteGroup = {
      id: 'notes',
      name: 'Notes',
      note: {
        eventCodeId: 'note',
        maxNumberOfLines: 5,
        maxNumberOfCharactersInLine: 80,
      },
    } as unknown as ForecasterNoteGroup
    return () =>
      frame(props as FrameProps, () =>
        h(
          'div',
          {
            style:
              'display: flex; flex-direction: column; width: 320px; height: 640px',
          },
          [
            h(LogSidePanelComponent, {
              logDisplay: manual,
              noteGroup,
              taskRunId: undefined,
            }),
          ],
        ),
      )
  },
})

/** One day that fits few rows: marks only for its critical message */
export const OneDay = storyOf(
  LogDisplayComponent,
  'height: 500px',
  levelLogs.slice(16, 24).map((log, i) => ({
    ...log,
    level: i === 5 ? 'ERROR' : 'INFO',
  })),
)
