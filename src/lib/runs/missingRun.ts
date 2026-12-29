import type { TaskRun } from '@/lib/taskruns'

/** Why a map shows the current run in place of the one that was chosen */
export interface MissingRun {
  /** Of a run that is `loading`, nothing is said yet */
  reason: 'noPicture' | 'loading' | 'failed' | 'gone'
  /** What is known of it */
  run?: TaskRun
}
