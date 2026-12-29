import type { ArchiveProductsMetadataEntry } from '@deltares/fews-pi-requests'
import { defineComponent, h, onBeforeUnmount } from 'vue'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import { setDisplayTimeZone } from '@/lib/date/timeZone'
import type { ReportDisplay } from '@/lib/products/documentDisplay'
import { configManager } from '@/services/application-config'
import { systemTimeAuthority } from '@/services/system-time'
import ProductReportView from './ProductReportView.vue'

const FAKE_BASE_URL = '/test-fews-product-report'

const config = {
  id: 'bulletin',
  name: 'Bulletin',
  type: 'report',
  relativeViewPeriod: { unit: 'day', start: '-7', end: '0' },
  editPermissions: true,
  report: {
    archiveProduct: { id: 'bulletin', areaId: 'Basin', sourceId: 'Forecasts' },
  },
} as unknown as ReportDisplay

const product = (day: number, file: string): ArchiveProductsMetadataEntry => ({
  version: '1',
  areaId: 'Basin',
  sourceId: 'Forecasts',
  relativePathMetaDataFile: `${day}/metaData.xml`,
  relativePathProducts: [`${day}/${file}`],
  dataSetCreationTime: `2026-12-${day}T09:00:00Z`,
  timeZero: `2026-12-${day}T09:00:00Z`,
  attributes: [
    { key: 'productId', value: 'bulletin' },
    { key: 'name', value: 'Bulletin' },
  ],
})

const report = (day: string) => `<!doctype html><html lang="en"><head>
  <title>Bulletin</title></head><body><h1>Bulletin of ${day} December</h1>
  ${'<p>Water levels are within the usual range.</p>'.repeat(40)}
  <p>End of the bulletin</p></body></html>`

const chart = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300">
  <path d="M0 250 L200 100 L400 180 L600 60" fill="none" stroke="navy"/></svg>`

interface Scenario {
  files?: string[]
  failFirst?: 'list' | 'product'
  /** Saving a report never gets an answer */
  neverSaves?: boolean
}

/** Answers the requests for products, everything else as before */
function fakeFews(scenario: Scenario, originalFetch: typeof fetch) {
  const { files = ['report.html', 'report.html'] } = scenario
  let failure = scenario.failFirst

  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input)
    if (!url.includes(FAKE_BASE_URL)) return originalFetch(input, init)

    const isSave = input instanceof Request && input.method === 'POST'
    if (isSave && scenario.neverSaves) return new Promise<Response>(() => {})

    const path = new URL(url, globalThis.location.origin).searchParams.get(
      'relativePath',
    )
    const isList = url.includes('/archive/productsmetadata')
    if (!isList && !path) return Response.json({})
    if (failure === (isList ? 'list' : 'product')) {
      failure = undefined
      return new Response('Server error', { status: 500 })
    }
    if (isList) {
      const productsMetadata = files.map((file, i) => product(23 + i, file))
      return Response.json({ productsMetadata })
    }
    return path!.endsWith('.html')
      ? new Response(report(path!.split('/')[0]), {
          headers: { 'Content-Type': 'text/html' },
        })
      : new Response(chart, { headers: { 'Content-Type': 'image/svg+xml' } })
  }) as typeof fetch
}

function createStory(scenario: Scenario) {
  return defineComponent({
    props: frameProps,
    setup(props) {
      setDisplayTimeZone('Europe/Amsterdam')
      systemTimeAuthority.setFallbackRunningNow(
        new Date('2026-12-25T02:00:00Z'),
      )
      configManager.update({
        VITE_FEWS_WEBSERVICES_URL: `${globalThis.location.origin}${FAKE_BASE_URL}`,
      })

      const originalFetch = globalThis.fetch.bind(globalThis)
      globalThis.fetch = fakeFews(scenario, originalFetch)
      onBeforeUnmount(() => {
        globalThis.fetch = originalFetch
      })

      return () =>
        frame(props as FrameProps, () =>
          h('div', { style: 'height: 460px' }, [
            h(ProductReportView, { config }),
          ]),
        )
    },
  })
}

export const Default = createStory({})
export const Image = createStory({ files: ['chart.png'] })
export const Empty = createStory({ files: [] })
export const ListFailed = createStory({ failFirst: 'list' })
export const ReportFailed = createStory({ failFirst: 'product' })
export const NeverSaves = createStory({ neverSaves: true })
export const Matrix = matrixOf(Default, ReportFailed)
