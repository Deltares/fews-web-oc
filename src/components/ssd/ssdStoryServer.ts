import { systemTimeAuthority } from '@/services/system-time'

type Answer = 'ok' | 'fail' | 'wait'

interface SsdRequest {
  request: string
  panel: string
  /** `latest`, or the time that was asked for */
  time: string
  cache: RequestCache
  /** When it was asked for */
  at: number
}

const HOUR_MS = 3_600_000

/** What the made-up web service answers, for the buttons and for tests */
export interface SsdStoryServer {
  list: Answer
  drawings: Answer
  /** How long a drawing takes */
  delay: number
  /** By click type; without results there is nothing to do */
  clicks: Record<string, 'works' | 'nothing' | 'fail' | 'wait'>
  /** Width and height of the drawings */
  size: [number, number]
  requests: SsdRequest[]
  /** Answers what waits, in this order or the other way round */
  answer: (isReversed?: boolean) => void
}

function toWholeSeconds(date: Date) {
  return date.toISOString().replace('.000Z', 'Z')
}

/** Every hour, from twelve hours ago until six hours from now */
function getPeriod() {
  const hour = Math.floor(systemTimeAuthority.now().getTime() / HOUR_MS)
  const [start, end] = [hour - 12, hour + 6].map((hours) =>
    toWholeSeconds(new Date(hours * HOUR_MS)),
  )
  return `${start}/${end}/PT1H`
}

/** Drawings of a gate between two reaches of a river */
function draw(
  [width, height]: [number, number],
  panel: string,
  time: string,
  count: number,
) {
  const hour = time === 'latest' ? 12 : new Date(time).getUTCHours()
  const level = 2 + Math.round(Math.sin(hour / 4) * 60) / 100
  const water = 190 - level * 30
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:fews="http://www.wldelft.nl/fews" viewBox="0 0 ${width} ${height}" font-family="sans-serif">
    <rect width="${width}" height="${height}" fill="#f4f6f8"/>
    <text x="16" y="26" font-size="16" fill="#333">${panel}</text>
    <text x="${width - 16}" y="26" font-size="12" text-anchor="end" fill="#555" id="time">${time} #${count}</text>
    <rect x="20" y="${water}" width="${width / 2 - 40}" height="${200 - water}" fill="#5b9bd5"/>
    <rect x="${width / 2 + 20}" y="160" width="${width / 2 - 40}" height="40" fill="#5b9bd5"/>
    <path d="M20 200H${width - 20}" stroke="#555" stroke-width="4"/>
    <text x="40" y="${water - 8}" font-size="16" fill="#111">${level.toFixed(2)} m</text>
    <text x="${width / 2 + 40}" y="150" font-size="16" fill="#111">1.33 m</text>
    <g id="gate" fews:id="gate-1" fews:click="true" tabindex="0">
      <rect x="${width / 2 - 14}" y="60" width="28" height="${60 + hour * 3}" fill="#c0504d"/>
      <text x="${width / 2}" y="52" font-size="14" text-anchor="middle" fill="#111">Gate</text>
    </g>
  </svg>`
}

function getList() {
  const dimension = { name: 'time', period: getPeriod() }
  return {
    title: 'Story schematics',
    displayGroups: [
      {
        name: 'story',
        title: 'Story',
        displayPanels: [
          { name: 'river', title: 'River', dimension },
          { name: 'canal', title: 'Canal', dimension },
          { name: 'pumps', title: 'Pumps' },
        ],
      },
    ],
  }
}

/**
 * Answers the requests of schematic displays in this window. There is no test
 * server with drawings, so stories and tests use this one.
 */
export function useSsdStoryServer(start: Partial<SsdStoryServer>) {
  let waiting: (() => void)[] = []
  let count = 0
  const server: SsdStoryServer = {
    list: 'ok',
    drawings: 'ok',
    delay: 0,
    clicks: { LEFTSINGLECLICK: 'works', WEBOCDASHBOARD: 'nothing' },
    size: [640, 220],
    requests: [],
    answer: (isReversed) => {
      const answers = isReversed ? waiting.toReversed() : waiting
      waiting = []
      for (const answer of answers) answer()
    },
    ...start,
  }

  async function answerWith(kind: Answer, body: BodyInit, signal: AbortSignal) {
    await new Promise<void>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason))
      if (kind === 'wait') waiting.push(resolve)
      else if (server.delay > 0) setTimeout(resolve, server.delay)
      else resolve()
    })
    return kind === 'fail'
      ? new Response('Made-up failure', { status: 503 })
      : new Response(body)
  }

  async function answerClick(clickType: string): Promise<Response> {
    const kind = server.clicks[clickType] ?? 'nothing'
    if (kind === 'wait') await new Promise(() => {})
    if (kind === 'fail') return new Response('', { status: 500 })
    const result = { type: 'PI', requests: [] }
    return Response.json({ results: kind === 'works' ? [result] : [] })
  }

  function answerSsd(request: Request) {
    const query = new URL(request.url).searchParams
    const kind = query.get('request') ?? ''
    const panel = query.get('ssd') ?? ''
    const asked = query.get('time') ?? ''
    const time = !asked || asked.startsWith('1970') ? 'latest' : asked
    const at = systemTimeAuthority.now().getTime()
    const { cache } = request
    server.requests.push({ request: kind, panel, time, cache, at })
    if (kind === 'GetCapabilities') {
      const list = JSON.stringify(getList())
      return answerWith(server.list, list, request.signal)
    }
    if (kind === 'GetAction') {
      return answerClick(query.get('action') ?? '')
    }
    count += 1
    const drawing = draw(server.size, panel, time, count)
    return answerWith(server.drawings, drawing, request.signal)
  }

  const originalFetch = globalThis.fetch.bind(globalThis)
  globalThis.fetch = (input, init) => {
    const request = new Request(input, init)
    const { pathname } = new URL(request.url)
    if (!pathname.includes('/test-fews/')) return originalFetch(input, init)
    if (pathname.endsWith('/ssd')) return answerSsd(request)
    return Promise.resolve(new Response('{}', { status: 404 }))
  }
  Object.assign(globalThis, { ssdServer: server })
  return {
    server,
    stop: () => {
      globalThis.fetch = originalFetch
    },
  }
}
