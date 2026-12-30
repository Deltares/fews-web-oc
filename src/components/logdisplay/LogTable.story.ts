import { defineComponent, h } from 'vue'

import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import type { LogMessage } from '@/lib/log'
import LogTable from './LogTable.vue'

const levels: Record<number, LogMessage['level']> = {
  6: 'WARN',
  25: 'ERROR',
  26: 'ERROR',
}

/** The messages of one task run, the newest first: two errors and a warning */
export const Run = defineComponent({
  props: { ...frameProps, count: { type: Number, default: 50 } },
  setup(props) {
    const logs = Array.from(
      { length: props.count },
      (_, i) =>
        ({
          id: `log-${i}`,
          type: 'system',
          taskRunId: 'run',
          code: 'Import',
          text: `Message ${String(i + 1).padStart(2, '0')}`,
          level: levels[i] ?? 'INFO',
          entryTime: new Date(Date.UTC(2026, 0, 14, 12) - i * 60 * 1000)
            .toISOString()
            .replace('.000Z', 'Z'),
        }) as unknown as LogMessage,
    )
    return () =>
      frame(props as unknown as FrameProps, () =>
        h(LogTable, { logs, disseminations: [], disseminationStatus: {} }),
      )
  },
})
