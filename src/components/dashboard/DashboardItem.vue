<template>
  <!-- The toolbar of the display shows the name as a heading; a display
       without a toolbar has the name as its label only -->
  <section
    ref="region"
    class="tw:relative tw:flex tw:min-h-0 tw:min-w-0 tw:flex-1 tw:flex-col"
    :aria-labelledby="panel.hasHeading.value ? headingId : undefined"
    :aria-label="panel.hasHeading.value ? undefined : panelName"
    data-testid="dashboard-panel"
  >
    <component
      v-if="componentItem"
      class="tw:overflow-auto tw:flex-1"
      :is="componentItem.component"
      v-bind="componentItem.componentProps"
      :topologyNode="componentItem.topologyNode"
      :settings="componentSettings"
      @navigate="onNavigate"
      @dashboardAction="emit('dashboardAction', $event)"
    />
    <!-- A display that does not show the buttons of the panel itself has
         them in a corner -->
    <DashboardPanelActions
      v-if="hasCornerActions"
      class="dashboard-panel-corner"
      size="sm"
      corner
      :class="{ 'dashboard-panel-corner--bottom': item.component === 'charts' }"
    />
    <UnsavedWorkQuestion ref="unsavedWorkQuestion" />
  </section>
</template>

<script setup lang="ts">
import type {
  TopologyNode,
  WebOCDashboardItem,
} from '@deltares/fews-pi-requests'
import {
  type ComponentType,
  componentTypeToIconMap,
  componentTypeToTitleMap,
} from '@/lib/topology/component'
import {
  componentTypeToComponentMap,
  getComponentPropsForNode,
  type PropsForComponentType,
} from '@/lib/topology/dashboard'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { configManager } from '@/services/application-config'
import { useComponentSettings } from '@/services/useComponentSettings'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { getTopologyNodeIcon } from '@/lib/topology/nodes'
import {
  type Component,
  computed,
  onMounted,
  ref,
  shallowRef,
  toRaw,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize, useMutationObserver } from '@vueuse/core'
import type { RouteParamsGeneric } from 'vue-router'
import type {
  DashboardActionEventBus,
  DashboardActionParams,
} from '@/lib/topology/dashboardActions'
import type { SsdActionResult } from '@deltares/fews-ssd-requests'
import type { NavigateRoute } from '@/lib/router'
import { provideChartHandlers } from '@/services/useChartHandlers'
import {
  type PanelDescription,
  provideDashboardPanel,
} from '@/services/useDashboardPanel'
import DashboardPanelActions from './DashboardPanelActions.vue'
import {
  type FullDisplayPanel,
  hasFullDisplay,
  shownFromProps,
} from '@/lib/dashboard/fullDisplay'
import { provideUnsavedWorkOwner } from '@/services/useUnsavedWork'
import UnsavedWorkQuestion from '@/components/reports/UnsavedWorkQuestion.vue'
import { isEqual } from 'lodash-es'

interface ComponentItem {
  title: string
  icon: string
  component: Component
  componentProps: PropsForComponentType<ComponentType> | undefined
  componentName: string
  topologyNode: TopologyNode | undefined
}

interface Props {
  item: WebOCDashboardItem
  siblings: WebOCDashboardItem[]
  actionEventBus: DashboardActionEventBus
  settings?: ComponentSettings
  /** Unique in the dashboard */
  panelId: string
}

const props = defineProps<Props>()

// Charts, including map popups, synchronize only within this dashboard item.
provideChartHandlers()
provideUnsavedWorkOwner(() => props.item)

interface Emits {
  dashboardAction: [result: SsdActionResult]
  navigate: [to: NavigateRoute]
}
const emit = defineEmits<Emits>()

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const topologyNodesStore = useTopologyNodesStore()
const routeParams = ref<RouteParamsGeneric>({})

const { t, te } = useI18n()
const headingId = useId()
const region = useTemplateRef<HTMLElement>('region')
const { width: panelWidth } = useElementSize(region)

const panelTypeTitle = computed(() => {
  const key = `dashboard.panelType.${props.item.component}`
  return te(key) ? t(key) : componentTypeToTitleMap[props.item.component]
})
// What names the panel, see namePanels
const description = computed<PanelDescription>(() => {
  const nodeId = props.item.topologyNodeId
  return {
    nodeName: topologyNodesStore.getNodeById(nodeId)?.name,
    typeName: panelTypeTitle.value,
    parentName: nodeId
      ? topologyNodesStore.getParentNodeById(nodeId)?.name
      : undefined,
  }
})

/** Their height follows from what they say */
const reportTypes = new Set<string>(['report', 'dynamic-report-display'])

const panel = provideDashboardPanel({
  panelId: () => props.panelId,
  description,
  headingId,
  width: panelWidth,
  content: () => ({
    kind: reportTypes.has(props.item.component) ? 'text' : 'half',
  }),
  fullDisplay: () => fullDisplayPanel.value,
})
const panelName = panel.name

const actionParams = ref<DashboardActionParams>({})
watch(
  () => props.actionEventBus.trigger,
  () => {
    const { actionId, ...params } = props.actionEventBus.payload
    const isValidAction = !actionId || props.item.actionIds?.includes(actionId)
    if (isValidAction) {
      if (params.charts?.displayId || params.charts?.chartsLocationId) {
        delete routeParams.value.plotId
      }
      actionParams.value = {
        ...actionParams.value,
        ...params,
      }
    }
  },
)

const componentItem = shallowRef<ComponentItem>()
watch(
  [() => props.item, actionParams, routeParams],
  async () => {
    componentItem.value = await convertItemToComponentItem(
      props.item,
      routeParams.value,
      actionParams.value,
    )
  },
  { immediate: true },
)

// What the full display of the node can take over from the panel
const fullDisplayPanel = computed<FullDisplayPanel | undefined>(() => {
  const item = componentItem.value
  if (!item) return undefined
  const component = props.item.component
  if (!hasFullDisplay(component, item.topologyNode)) return undefined
  const shown = shownFromProps(item.componentProps)
  return { component, node: item.topologyNode, shown }
})

const { componentSettings, isReady: isSettingsReady } = useComponentSettings(
  baseUrl,
  () => [props.item.componentSettingsId],
  () => props.settings,
)

// The display is loaded when it has put its first element in the panel
const isDisplayLoaded = ref(false)
function checkDisplayLoaded() {
  isDisplayLoaded.value = [...(region.value?.children ?? [])].some(
    (child) => !child.classList.contains('dashboard-panel-corner'),
  )
}
useMutationObserver(region, checkDisplayLoaded, { childList: true })
onMounted(checkDisplayLoaded)

// Not before the display and its settings are there: a toolbar that is still
// to come would make the buttons flash
const hasCornerActions = computed(
  () =>
    isDisplayLoaded.value && isSettingsReady.value && !panel.hasActions.value,
)

async function convertItemToComponentItem(
  item: WebOCDashboardItem,
  routeParams: RouteParamsGeneric,
  actionParams: DashboardActionParams,
): Promise<ComponentItem> {
  const componentName = item.component
  const topologyNode = topologyNodesStore.getNodeById(item.topologyNodeId)
  const component = componentTypeToComponentMap[componentName]
  const componentProps = await getComponentPropsForNode(
    componentName,
    topologyNode,
    routeParams,
    actionParams,
  )
  const title = topologyNode?.name ?? componentTypeToTitleMap[componentName]
  const icon =
    (topologyNode && getTopologyNodeIcon(topologyNode)) ??
    componentTypeToIconMap[componentName]
  return {
    title,
    icon,
    component,
    componentProps,
    componentName,
    topologyNode,
  }
}

function onNavigate(to: NavigateRoute) {
  switch (to.name) {
    case 'SpatialDisplayWithLocation': {
      const hasChartSibling = props.siblings.some(
        (item) => item.component === 'charts',
      )
      const locationIds = to.params?.locationIds

      if (hasChartSibling && locationIds) {
        delete to.params?.locationIds
        dashboardNavigateTo(to, () => emitChartLocationAction(locationIds))
      } else {
        dashboardNavigateTo(to)
      }
      break
    }
    case 'SpatialDisplay':
    case 'SpatialDisplayWithCoordinates':
    case 'TimeSeriesDisplay':
    case 'SSDTimeSeriesDisplay':
    case 'SchematicStatusDisplay':
      dashboardNavigateTo(to)
      break
    case 'TopologyDisplay':
      emit('navigate', to)
      break
    default:
      console.warn(`Unknown route name: ${String(to.name)}`)
  }
}

const unsavedWorkQuestion = useTemplateRef('unsavedWorkQuestion')

function dashboardNavigateTo(to: NavigateRoute, onNavigated?: () => void) {
  const layerName = to.params?.layerName ?? routeParams.value.layerName
  const params = { layerName, ...to.params }

  // Another layer does not change what is open in this panel. Anything else,
  // such as closing the time series window, can remove a report with edits.
  const isOnlyLayerChanged = isEqual(
    { ...params, layerName: undefined },
    { ...toRaw(routeParams.value), layerName: undefined },
  )
  unsavedWorkQuestion.value?.ask(isOnlyLayerChanged ? [] : [props.item], () => {
    routeParams.value = params
    onNavigated?.()
  })
}

function emitChartLocationAction(locationIds: string[] | string) {
  const locationId = Array.isArray(locationIds)
    ? locationIds[0]
    : locationIds.split(',')[0]
  if (locationId) {
    emit('dashboardAction', {
      type: 'WEBOC_DASHBOARD',
      charts: {
        chartsLocationId: locationId,
        // FIXME: Remove this once fixed in the schema
        displayId: locationId,
      },
    })
  }
}
</script>

<style scoped>
/* Over the display, always visible: on a surface of its own */
.dashboard-panel-corner {
  position: absolute;
  inset-block-start: 4px;
  inset-inline-end: 4px;
  z-index: 2;
  border: var(--ui-border-width) solid var(--ui-border);
  border-radius: var(--ui-radius);
  background: var(--ui-surface);
}

/* The top corner of a chart has the buttons of the chart */
.dashboard-panel-corner--bottom {
  inset-block-start: auto;
  inset-block-end: 4px;
}
</style>
