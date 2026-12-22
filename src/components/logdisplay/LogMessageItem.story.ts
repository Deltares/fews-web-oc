import { defineComponent, h, ref } from 'vue'
import LogMessageItem from './LogMessageItem.vue'
import type { LogDisplayDisseminationAction } from '@deltares/fews-pi-requests'
import type { LogMessage } from '@/lib/log'

const log = {
  type: 'manual',
  id: 'log-1',
  taskRunId: 'task-run-1',
  text: 'Water levels are rising upstream.',
  level: 'INFO',
  user: 'alex',
  entryTime: '2026-01-01T06:15:00Z',
  eventAcknowledged: false,
} as unknown as LogMessage

/** A message of the current user, who can edit and delete it. */
export const OwnMessage = defineComponent(() => {
  const result = ref('')
  return () =>
    h('div', { style: 'width: 480px' }, [
      h(LogMessageItem, {
        log,
        userName: 'alex',
        noteGroup: { id: 'notes-1', name: 'Notes' } as never,
        disseminations: [
          {
            id: 'mail',
            description: 'Send by mail',
            iconId: 'mdi-email',
            manualLog: true,
          } as unknown as LogDisplayDisseminationAction,
        ],
        disseminationStatus: {},
        onDisseminateLog: (_log: LogMessage, action: { id: string }) => {
          result.value = `disseminated ${action.id}`
        },
        onDeleteLog: (message: LogMessage) => {
          result.value = String(message.id)
        },
      }),
      h('output', result.value),
    ])
})
