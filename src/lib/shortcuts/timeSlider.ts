/** A panel of a dashboard, see `DashboardItem` */
const DASHBOARD_PANEL = '[data-testid="dashboard-panel"]'

function isShown(element: HTMLElement): boolean {
  // Not in jsdom, and `checkVisibilityCSS` is the older name of the option
  return (
    element.checkVisibility?.({
      visibilityProperty: true,
      checkVisibilityCSS: true,
    } as CheckVisibilityOptions) ?? true
  )
}

const only = <T>(items: T[]): T | undefined =>
  items.length === 1 ? items[0] : undefined

/**
 * The time slider that the keys are for, of all that are on the page: the one
 * of the display that has the focus, otherwise the shared one or the only one.
 * Undefined when that is not clear, so that no other display than the one that
 * is meant changes its time.
 *
 * The display of a slider is the element around it. A slider in a dashboard
 * panel is of that panel only; one outside the panels is shared by them.
 */
export function chooseTimeSlider<T extends { element: HTMLElement }>(
  sliders: T[],
  focused: Element | null,
): T | undefined {
  const shown = sliders.filter(({ element }) => isShown(element))
  const shared = shown.filter(
    ({ element }) => !element.closest(DASHBOARD_PANEL),
  )

  const panel = focused?.closest(DASHBOARD_PANEL)
  if (panel) {
    const own = shown.filter(({ element }) => panel.contains(element))
    // Never the slider of another panel
    return own.length ? only(own) : only(shared)
  }

  const around = shared.filter(({ element }) =>
    element.parentElement?.contains(focused),
  )
  if (around.length) return only(around)
  return shared.length ? only(shared) : only(shown)
}
