import { defineComponent, h } from 'vue'

import { mockFewsRequests } from '@/components/general/storyRequests'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import ImportExportStatusComponent from './ImportExportStatusComponent.vue'

function feed(dataFeed: string, filesFailedCount: number) {
  return {
    mcId: 'mc',
    dataFeed,
    directory: `/data/${dataFeed}`,
    lastSuccessfulTime: '2026-01-01T12:00:00Z',
    lastSuccessfulTimeBackgroundColor: '#43a047',
    lastSuccessfulFile: `${dataFeed}.nc`,
    filesSuccessfulCount: 4,
    filesFailedCount,
  }
}

const names = ['Weir', 'Bridge', 'Rainfall', '10 minutes', 'Astronomic tide']

/** Imports and half as many exports; one import has failed files */
export const Table = defineComponent({
  props: {
    ...frameProps,
    /** The number of imports */
    count: { type: Number, default: 30 },
  },
  setup(props) {
    const feeds = (count: number, failed?: number) =>
      Array.from({ length: count }, (_, i) =>
        feed(`${names[i % names.length]} ${i}`, i === failed ? 2 : 0),
      )
    mockFewsRequests((url) =>
      url.includes('/import/status')
        ? { importStatus: feeds(props.count, 17) }
        : { exportStatus: feeds(props.count / 2) },
    )
    return () =>
      frame(props as unknown as FrameProps, () =>
        h('div', { style: 'display: flex; height: 480px' }, [
          h(ImportExportStatusComponent, {
            timeOut: 60_000,
            class: 'tw:overflow-y-auto',
          }),
        ]),
      )
  },
})
