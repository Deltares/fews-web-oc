import type { Locator } from '@playwright/test'

/** The least size of a touch area, in px */
export const TOUCH_SIZE = 44

/** In px of the window */
export interface Area {
  left: number
  top: number
  right: number
  bottom: number
}

export interface TouchArea {
  name: string
  /** What is drawn */
  box: Area
  /** What a finger hits, on the lines through the middle of the control */
  area: Area
  width: number
  height: number
  /** The px in the bar beside the area that no control has */
  room: { x: number; y: number }
}

export interface TouchReport {
  areas: TouchArea[]
  /** Under 44px in a direction where the bar has room for more */
  small: string[]
  /** An area past the middle between two controls, while the other is small */
  overlaps: string[]
  /** Something else is at the middle of the control, or another on its corner */
  covered: string[]
}

/**
 * Finds the real touch areas of the controls in a bar, with
 * `elementFromPoint`: what `overflow: hidden` cuts off and what a neighbour
 * lies over does not count. The bar has to be in view and at rest.
 *
 * A finger hits one control at each point, so areas that overlap show as one
 * that goes past the middle between the two, or over what is drawn of the other.
 */
export function measureTouchAreas(bar: Locator): Promise<TouchReport> {
  return bar.evaluate(async (bar: Element, size: number) => {
    // A pixel is lost where a control does not begin on a whole one
    const least = size - 1
    // The thumb of a slider is a part of what slides it
    const slider = '[data-slot="slider-control"]'
    const selector = [
      slider,
      'button',
      'a[href]',
      'input:not([type="hidden"])',
      'select',
      'textarea',
      '[role="button"]',
      '[role="combobox"]',
      '[role="switch"]',
      '[role="checkbox"]',
      '[role="tab"]',
    ].join()

    const controlOf = (element: Element | null | undefined) => {
      const control =
        element?.closest(slider) ??
        element?.closest(selector) ??
        element?.closest('label')?.control ??
        // A press beside the text of a field goes to the field
        element?.closest('[data-slot="input-group"]')?.querySelector('input')
      return control?.closest(slider) ?? control ?? undefined
    }
    const isShown = (element: Element) => {
      const { width, height } = element.getBoundingClientRect()
      return (
        width > 1 &&
        height > 1 &&
        element.checkVisibility({ visibilityProperty: true }) &&
        !element.closest('[inert]') &&
        getComputedStyle(element).pointerEvents !== 'none'
      )
    }
    const nameOf = (element: Element) => {
      const input = element.querySelector('input')
      const label =
        element.getAttribute('aria-label') ??
        input?.getAttribute('aria-label') ??
        element.getAttribute('placeholder') ??
        element.textContent.trim().replace(/\s+/g, ' ')
      return label || element.tagName.toLowerCase()
    }

    const middleOf = (control: Element) => {
      const { left, top, width, height } = control.getBoundingClientRect()
      // Whole pixels, as the browser rounds the point that it looks at
      return [Math.floor(left + width / 2), Math.floor(top + height / 2)]
    }

    // Not what is scrolled out of view: its middle is not on the screen
    const inBar = await new Promise<Element[]>((resolve) => {
      const controls = [...bar.querySelectorAll(selector)].filter(
        (element) => controlOf(element) === element && isShown(element),
      )
      if (controls.length === 0) return resolve([])
      const observer = new IntersectionObserver((entries) => {
        observer.disconnect()
        const isInView = ({
          intersectionRect: seen,
          target,
        }: IntersectionObserverEntry) => {
          const [x, y] = middleOf(target)
          return (
            x > seen.left && x < seen.right && y > seen.top && y < seen.bottom
          )
        }
        resolve(entries.filter(isInView).map(({ target }) => target))
      })
      for (const control of controls) observer.observe(control)
    })
    const at = (x: number, y: number) =>
      controlOf(document.elementFromPoint(x, y))

    /** From the middle in one direction, as long as `isPart` */
    const walk = (
      [x, y]: number[],
      [dx, dy]: number[],
      isPart: (x: number, y: number) => boolean,
    ) => {
      let steps = 0
      while (isPart(x + (steps + 1) * dx, y + (steps + 1) * dy)) steps++
      return steps
    }
    const areaOf = (control: Element) => {
      const middle = middleOf(control)
      if (at(middle[0], middle[1]) !== control) return undefined
      const isPart = (x: number, y: number) => at(x, y) === control
      return {
        left: middle[0] - walk(middle, [-1, 0], isPart),
        right: middle[0] + walk(middle, [1, 0], isPart) + 1,
        top: middle[1] - walk(middle, [0, -1], isPart),
        bottom: middle[1] + walk(middle, [0, 1], isPart) + 1,
      }
    }

    /** The controls on the corners of what is drawn, not of the areas */
    const cornersOf = (control: Element) => {
      const { left, top, right, bottom } = control.getBoundingClientRect()
      return [left + 4, right - 4].flatMap((x) =>
        [top + 4, bottom - 4].map((y) => at(x, y)),
      )
    }

    const edge = bar.getBoundingClientRect()
    const isFree = (x: number, y: number) =>
      x >= edge.left &&
      x + 1 <= edge.right &&
      y >= edge.top &&
      y + 1 <= edge.bottom &&
      document.elementFromPoint(x, y) !== null &&
      !at(x, y)

    const covered: string[] = []
    const small: string[] = []
    const areas = inBar.flatMap((control) => {
      const name = nameOf(control)
      const area = areaOf(control)
      if (!area) {
        covered.push(name)
        return []
      }
      const other = cornersOf(control).find((it) => it && it !== control)
      if (other) covered.push(`${name}: ${nameOf(other)} on a corner`)
      const [x, y] = middleOf(control)
      const room = {
        x:
          walk([area.left, y], [-1, 0], isFree) +
          walk([area.right - 1, y], [1, 0], isFree),
        y:
          walk([x, area.top], [0, -1], isFree) +
          walk([x, area.bottom - 1], [0, 1], isFree),
      }
      const width = area.right - area.left
      const height = area.bottom - area.top
      if (width < least && room.x > 1) {
        small.push(`${name}: ${width}px wide, with ${room.x}px beside it`)
      }
      if (height < least && room.y > 1) {
        small.push(`${name}: ${height}px high, with ${room.y}px beside it`)
      }
      const { left, top, right, bottom } = control.getBoundingClientRect()
      const box = { left, top, right, bottom }
      return [{ name, box, area, width, height, room }]
    })

    const overlaps: string[] = []
    const directions = [
      { step: [-1, 0], from: 'left', to: 'right' },
      { step: [1, 0], from: 'right', to: 'left' },
      { step: [0, -1], from: 'top', to: 'bottom' },
      { step: [0, 1], from: 'bottom', to: 'top' },
    ] as const
    for (const control of inBar) {
      const area = areaOf(control)
      if (!area) continue
      const middle = middleOf(control)
      const box = control.getBoundingClientRect()
      for (const { step, from, to } of directions) {
        const [dx, dy] = step
        const sign = dx + dy
        // The first pixel past the area
        const past = sign < 0 ? area[from] - 1 : area[from]
        const [x, y] = dx ? [past, middle[1]] : [middle[0], past]
        const other = at(x, y)
        const otherArea = other && areaOf(other)
        if (!other || !otherArea) continue
        const otherSize = dx
          ? otherArea.right - otherArea.left
          : otherArea.bottom - otherArea.top
        if (otherSize >= least) continue
        const between = (box[from] + other.getBoundingClientRect()[to]) / 2
        const excess = Math.round(sign * (area[from] - between))
        if (excess > 1) {
          overlaps.push(
            `${nameOf(control)}: ${excess}px too far to ${nameOf(other)}`,
          )
        }
      }
    }
    return { areas, small, overlaps, covered }
  }, TOUCH_SIZE)
}
