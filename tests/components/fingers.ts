import type { Page } from '@playwright/test'

export interface Point {
  x: number
  y: number
}

/** Fingers on the screen: real touch events, which can also scroll the page */
export async function useFingers(page: Page) {
  const session = await page.context().newCDPSession(page)
  const send = (
    type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
    points: Point[],
  ) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((point, id) => ({ ...point, id })),
    })
  const frame = () =>
    page.evaluate(() => new Promise((done) => requestAnimationFrame(done)))

  async function moveTo(from: Point[], to: Point[], steps = 8) {
    for (let step = 1; step <= steps; step++) {
      await send(
        'touchMove',
        from.map((start, index) => ({
          x: start.x + ((to[index].x - start.x) * step) / steps,
          y: start.y + ((to[index].y - start.y) * step) / steps,
        })),
      )
      await frame()
    }
  }

  return {
    down: (...points: Point[]) => send('touchStart', points),
    moveTo,
    up: () => send('touchEnd', []),
    cancel: () => send('touchCancel', []),
    async tap(point: Point) {
      await send('touchStart', [point])
      await send('touchEnd', [])
      await frame()
    },
    /**
     * One gesture of as many fingers as there are places to start from. They
     * rest before they lift: after a finger that lifts while it moves, Chromium
     * on Linux sends no click for the next tap.
     */
    async drag(from: Point[], to: Point[]) {
      await send('touchStart', from)
      await moveTo(from, to)
      await page.waitForTimeout(200)
      await moveTo(to, to, 2)
      await send('touchEnd', [])
      await frame()
    },
  }
}
