import {
  computed,
  inject,
  provide,
  ref,
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
  type Ref,
  toValue,
} from 'vue'
import type { FullDisplayPanel } from '@/lib/dashboard/fullDisplay'

/** What the panels of one dashboard share */
export interface DashboardPanels {
  /** The panel that fills the dashboard area, if any */
  enlargedPanelId: Readonly<Ref<string | undefined>>
  toggleEnlarged: (panelId: string) => void
  /** Whether more than one panel of the dashboard shows this node */
  isSharedNode: (nodeId: string | undefined) => boolean
  /** Opens the full display of a panel; absent when the dashboard cannot */
  openFullDisplay?: (panel: FullDisplayPanel) => void
}

/** What a display in a dashboard panel knows about its panel */
export interface DashboardPanel {
  /** The name of the panel, unique in the dashboard where possible */
  name: ComputedRef<string>
  /** The id of the heading that names the panel, when a toolbar shows one */
  headingId: string
  /** Whether a toolbar shows the heading; without one the panel has a label */
  hasHeading: ComputedRef<boolean>
  /** A toolbar that shows the heading registers it; call the result to undo */
  registerHeading: () => () => void
  /** The width of the panel in px */
  width: Readonly<Ref<number>>
  /** False when the panel is not part of a dashboard that can enlarge it */
  canEnlarge: boolean
  /** The panel fills the dashboard area */
  enlarged: ComputedRef<boolean>
  /** Another panel fills the dashboard area and covers this one */
  hidden: ComputedRef<boolean>
  toggleEnlarged: () => void
  /** Whether the node of the panel has a full display for what it shows */
  canOpenFullDisplay: ComputedRef<boolean>
  openFullDisplay: () => void
}

const DASHBOARD_PANELS_KEY: InjectionKey<DashboardPanels> =
  Symbol('dashboardPanels')
const DASHBOARD_PANEL_KEY: InjectionKey<DashboardPanel> =
  Symbol('dashboardPanel')

/**
 * The node ids that more than one of the given panels show. `panels` holds,
 * for each panel, the node ids of the items it can show.
 */
export function findSharedNodeIds(
  panels: (string | undefined)[][],
): Set<string> {
  const counts = new Map<string, number>()
  for (const nodeIds of panels) {
    for (const nodeId of new Set(nodeIds)) {
      if (nodeId === undefined) continue
      counts.set(nodeId, (counts.get(nodeId) ?? 0) + 1)
    }
  }
  return new Set(
    [...counts].filter(([, count]) => count > 1).map(([nodeId]) => nodeId),
  )
}

/**
 * The state the panels of a dashboard share: which panel is enlarged, and
 * which nodes are shown by more than one panel.
 */
export function provideDashboardPanels(
  panelNodeIds: MaybeRefOrGetter<(string | undefined)[][]>,
  openFullDisplay?: (panel: FullDisplayPanel) => void,
) {
  const enlargedPanelId = ref<string>()
  const sharedNodeIds = computed(() => findSharedNodeIds(toValue(panelNodeIds)))

  const panels: DashboardPanels = {
    enlargedPanelId,
    toggleEnlarged: (panelId) => {
      enlargedPanelId.value =
        enlargedPanelId.value === panelId ? undefined : panelId
    },
    isSharedNode: (nodeId) =>
      nodeId !== undefined && sharedNodeIds.value.has(nodeId),
    openFullDisplay,
  }
  provide(DASHBOARD_PANELS_KEY, panels)

  function restore() {
    enlargedPanelId.value = undefined
  }

  return { enlargedPanelId, restore }
}

export function useDashboardPanels(): DashboardPanels | null {
  return inject(DASHBOARD_PANELS_KEY, null)
}

interface PanelOptions {
  /** Unique in the dashboard; without it the panel cannot be enlarged */
  panelId: MaybeRefOrGetter<string | undefined>
  name: MaybeRefOrGetter<string>
  headingId: string
  width: Readonly<Ref<number>>
  /** What the panel shows, when its node has a full display for it */
  fullDisplay?: MaybeRefOrGetter<FullDisplayPanel | undefined>
}

/** Makes the component a dashboard panel for the displays below it. */
export function provideDashboardPanel(options: PanelOptions): DashboardPanel {
  const panels = useDashboardPanels()
  const headings = ref(0)
  const panelId = computed(() => toValue(options.panelId))
  const enlargedId = computed(() => panels?.enlargedPanelId.value)

  const panel: DashboardPanel = {
    name: computed(() => toValue(options.name)),
    headingId: options.headingId,
    hasHeading: computed(() => headings.value > 0),
    registerHeading: () => {
      headings.value += 1
      let registered = true
      return () => {
        if (registered) headings.value -= 1
        registered = false
      }
    },
    width: options.width,
    canEnlarge: panels !== null && panelId.value !== undefined,
    enlarged: computed(
      () => panelId.value !== undefined && enlargedId.value === panelId.value,
    ),
    hidden: computed(
      () =>
        enlargedId.value !== undefined && enlargedId.value !== panelId.value,
    ),
    toggleEnlarged: () => {
      if (panelId.value !== undefined) panels?.toggleEnlarged(panelId.value)
    },
    canOpenFullDisplay: computed(
      () =>
        panels?.openFullDisplay !== undefined &&
        toValue(options.fullDisplay) !== undefined,
    ),
    openFullDisplay: () => {
      const fullDisplay = toValue(options.fullDisplay)
      if (fullDisplay) panels?.openFullDisplay?.(fullDisplay)
    },
  }
  provide(DASHBOARD_PANEL_KEY, panel)
  return panel
}

/** The dashboard panel the display is shown in, or null outside a dashboard. */
export function useDashboardPanel(): DashboardPanel | null {
  return inject(DASHBOARD_PANEL_KEY, null)
}
