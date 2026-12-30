import {
  computed,
  inject,
  onScopeDispose,
  provide,
  reactive,
  ref,
  shallowReactive,
  shallowRef,
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
  type Ref,
  toValue,
  watch,
  watchEffect,
} from 'vue'
import type { ColumnContent } from '@/lib/dashboard/column'
import type { FullDisplayPanel } from '@/lib/dashboard/fullDisplay'

/** What a panel shows, as far as it names the panel */
export interface PanelDescription {
  /** The name of the node; a panel without a node is named by its type */
  nodeName?: string
  /** What the panel shows of the node, such as "Map" */
  typeName: string
  /** The name of the parent of the node */
  parentName?: string
}

/** What the panels of one dashboard share */
export interface DashboardPanels {
  /** The panel that fills the dashboard area, if any */
  enlargedPanelId: Readonly<Ref<string | undefined>>
  toggleEnlarged: (panelId: string) => void
  /** Says what a panel shows; without a description the panel is gone */
  describe: (panelId: string, description?: PanelDescription) => void
  /** The name of a panel, see `namePanels` */
  nameOf: (panelId: string) => string
  /** The panels are in one column, as on a phone */
  isColumn: Readonly<Ref<boolean>>
  /** Says what a panel has for its height in the column */
  setContent: (panelId: string, content?: ColumnContent) => void
  /** Opens the full display of a panel; absent when the dashboard cannot */
  openFullDisplay?: (panel: FullDisplayPanel) => void
}

/** What a display in a dashboard panel knows about its panel */
export interface DashboardPanel {
  /** The name of the panel, unique in the dashboard */
  name: ComputedRef<string>
  /** The id of the heading that names the panel, when a toolbar shows one */
  headingId: string
  /** Whether a toolbar shows the heading; without one the panel has a label */
  hasHeading: ComputedRef<boolean>
  /** A toolbar that shows the heading registers it; call the result to undo */
  registerHeading: () => () => void
  /** Whether the display shows the buttons of the panel itself */
  hasActions: ComputedRef<boolean>
  /** A display that shows the buttons registers them; call the result to undo */
  registerActions: () => () => void
  /** The width of the panel in px */
  width: Readonly<Ref<number>>
  /** The panel fills the dashboard area */
  enlarged: ComputedRef<boolean>
  /** Another panel fills the dashboard area and covers this one */
  hidden: ComputedRef<boolean>
  /** The panels are in one column, also while this one is enlarged */
  isDashboardColumn: ComputedRef<boolean>
  /** The panel is in a column that scrolls, so not while it is enlarged */
  inColumn: ComputedRef<boolean>
  /**
   * A display says what it needs in the column, once it is known; call the
   * result to undo
   */
  registerContent: (content: () => ColumnContent | undefined) => () => void
  toggleEnlarged: () => void
  /** Whether the node of the panel has a full display for what it shows */
  canOpenFullDisplay: ComputedRef<boolean>
  openFullDisplay: () => void
  /**
   * A display says what the user chose in it, for the URL query of its full
   * display; nothing when the user did not choose
   */
  setFullDisplayQuery: (query?: Record<string, string>) => void
}

const DASHBOARD_PANELS_KEY: InjectionKey<DashboardPanels> =
  Symbol('dashboardPanels')
const DASHBOARD_PANEL_KEY: InjectionKey<DashboardPanel> =
  Symbol('dashboardPanel')

/** By the place of a panel in the configuration */
export const getPanelId = (groupIndex: number, index: number) =>
  `${groupIndex}-${index}`

const normalize = (name: string) => name.trim().toLocaleLowerCase()

/** Whether two names read the same: case and outer spaces do not count. */
export function isSameName(
  first: string | null | undefined,
  second: string | null | undefined,
): boolean {
  if (!first || !second) return false
  return normalize(first) === normalize(second)
}

function duplicates(names: string[]): Set<string> {
  const seen = new Set<string>()
  const found = new Set<string>()
  for (const name of names.map(normalize)) {
    if (seen.has(name)) found.add(name)
    seen.add(name)
  }
  return found
}

function withType({ nodeName, typeName }: PanelDescription): string {
  return nodeName ? `${nodeName} · ${typeName}` : typeName
}

function withParent(panel: PanelDescription): string {
  return panel.parentName && panel.nodeName
    ? `${panel.parentName} · ${withType(panel)}`
    : withType(panel)
}

/**
 * A name for each panel that no other panel of the dashboard has. A panel is
 * named after its node. Panels with the same name also say what they show of
 * the node ("Rivers · Map"), then of which parent the node is
 * ("North · Rivers · Map"), and are numbered when that is the same too.
 */
export function namePanels(panels: PanelDescription[]): string[] {
  let names = panels.map((panel) => panel.nodeName || panel.typeName)
  for (const longer of [withType, withParent]) {
    const same = duplicates(names)
    names = names.map((name, index) =>
      same.has(normalize(name)) ? longer(panels[index]) : name,
    )
  }
  const same = duplicates(names)
  const counts = new Map<string, number>()
  return names.map((name) => {
    const key = normalize(name)
    if (!same.has(key)) return name
    const count = (counts.get(key) ?? 0) + 1
    counts.set(key, count)
    return `${name} ${count}`
  })
}

function createDashboardPanels(
  openFullDisplay?: (panel: FullDisplayPanel) => void,
  isColumn: Readonly<Ref<boolean>> = ref(false),
) {
  const enlargedPanelId = ref<string>()
  const contents = shallowReactive(new Map<string, ColumnContent>())
  const descriptions = reactive(new Map<string, PanelDescription>())
  // In the order of the panels in the dashboard, so the numbers are stable
  const names = computed(() => {
    const entries = [...descriptions].sort(([first], [second]) =>
      first.localeCompare(second, undefined, { numeric: true }),
    )
    const panelNames = namePanels(entries.map(([, description]) => description))
    return new Map(entries.map(([id], index) => [id, panelNames[index]]))
  })

  const panels: DashboardPanels = {
    enlargedPanelId,
    toggleEnlarged: (panelId) => {
      enlargedPanelId.value =
        enlargedPanelId.value === panelId ? undefined : panelId
    },
    describe: (panelId, description) => {
      if (description) descriptions.set(panelId, description)
      else descriptions.delete(panelId)
    },
    nameOf: (panelId) => names.value.get(panelId) ?? '',
    isColumn,
    setContent: (panelId, content) => {
      const former = contents.get(panelId)
      if (
        content?.kind === former?.kind &&
        content?.height === former?.height &&
        content?.rest === former?.rest &&
        content?.aroundPlot === former?.aroundPlot
      ) {
        return
      }
      if (content) contents.set(panelId, content)
      else contents.delete(panelId)
    },
    openFullDisplay,
  }

  function restore() {
    enlargedPanelId.value = undefined
  }

  return { panels, enlargedPanelId, contents, restore }
}

/**
 * The state the panels of a dashboard share: which panel is enlarged, and
 * what the panels show, so that each gets a name of its own.
 */
export function provideDashboardPanels(
  openFullDisplay?: (panel: FullDisplayPanel) => void,
  isColumn?: Readonly<Ref<boolean>>,
) {
  const { panels, enlargedPanelId, contents, restore } = createDashboardPanels(
    openFullDisplay,
    isColumn,
  )
  provide(DASHBOARD_PANELS_KEY, panels)
  return { enlargedPanelId, contents, restore }
}

export function useDashboardPanels(): DashboardPanels | null {
  return inject(DASHBOARD_PANELS_KEY, null)
}

interface PanelOptions {
  /** Unique in the dashboard */
  panelId: MaybeRefOrGetter<string>
  description: MaybeRefOrGetter<PanelDescription>
  headingId: string
  width: Readonly<Ref<number>>
  /** For its height in the column, as long as the display says nothing */
  content?: MaybeRefOrGetter<ColumnContent>
  /** What the panel shows, when its node has a full display for it */
  fullDisplay?: MaybeRefOrGetter<FullDisplayPanel | undefined>
}

/** Makes the component a dashboard panel for the displays below it. */
export function provideDashboardPanel(options: PanelOptions): DashboardPanel {
  // A panel on its own is a dashboard of one panel
  const panels = useDashboardPanels() ?? createDashboardPanels().panels
  const headings = ref(0)
  const actions = ref(0)
  // Counts what is registered; the result undoes it, once
  const register = (count: Ref<number>) => () => {
    count.value += 1
    let registered = true
    return () => {
      if (registered) count.value -= 1
      registered = false
    }
  }
  const fullDisplayQuery = shallowRef<Record<string, string>>()
  const panelId = computed(() => toValue(options.panelId))
  const enlargedId = computed(() => panels.enlargedPanelId.value)

  // Also runs when the panel is gone
  watchEffect((onCleanup) => {
    const id = panelId.value
    panels.describe(id, toValue(options.description))
    onCleanup(() => panels.describe(id))
  })

  const contents = shallowReactive(new Set<() => ColumnContent | undefined>())
  // Of a display with several views only the shown one has a content
  const content = computed(
    () =>
      [...contents].map((get) => get()).find(Boolean) ??
      toValue(options.content),
  )
  watch(
    [panelId, content],
    ([id, value], [formerId]) => {
      if (formerId !== undefined && formerId !== id) panels.setContent(formerId)
      panels.setContent(id, value)
    },
    { immediate: true },
  )
  onScopeDispose(() => panels.setContent(panelId.value))

  const panel: DashboardPanel = {
    name: computed(() => panels.nameOf(panelId.value)),
    headingId: options.headingId,
    hasHeading: computed(() => headings.value > 0),
    registerHeading: register(headings),
    hasActions: computed(() => actions.value > 0),
    registerActions: register(actions),
    width: options.width,
    enlarged: computed(() => enlargedId.value === panelId.value),
    hidden: computed(
      () =>
        enlargedId.value !== undefined && enlargedId.value !== panelId.value,
    ),
    isDashboardColumn: computed(() => panels.isColumn.value),
    inColumn: computed(
      () => panels.isColumn.value && enlargedId.value !== panelId.value,
    ),
    registerContent: (content) => {
      contents.add(content)
      return () => contents.delete(content)
    },
    toggleEnlarged: () => panels.toggleEnlarged(panelId.value),
    canOpenFullDisplay: computed(
      () =>
        panels.openFullDisplay !== undefined &&
        toValue(options.fullDisplay) !== undefined,
    ),
    openFullDisplay: () => {
      const fullDisplay = toValue(options.fullDisplay)
      if (!fullDisplay) return
      const query = fullDisplayQuery.value
      panels.openFullDisplay?.(query ? { ...fullDisplay, query } : fullDisplay)
    },
    setFullDisplayQuery: (query) => {
      fullDisplayQuery.value = query
    },
  }
  provide(DASHBOARD_PANEL_KEY, panel)
  return panel
}

/** The dashboard panel the display is shown in, or null outside a dashboard. */
export function useDashboardPanel(): DashboardPanel | null {
  return inject(DASHBOARD_PANEL_KEY, null)
}
