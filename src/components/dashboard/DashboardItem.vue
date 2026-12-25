<template>
  <!-- The toolbar of the display shows the name as a heading; a display
       without a toolbar has the name as its label only -->
  <section
    ref="region"
    class="tw:flex tw:min-h-0 tw:min-w-0 tw:flex-1 tw:flex-col"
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
  ref,
  shallowRef,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'
import type { RouteParamsGeneric } from 'vue-router'
import type {
  DashboardActionEventBus,
  DashboardActionParams,
} from '@/lib/topology/dashboardActions'
import type { SsdActionResult } from '@deltares/fews-ssd-requests'
import type { NavigateRoute } from '@/lib/router'
import { provideChartHandlers } from '@/services/useChartHandlers'
import {
  provideDashboardPanel,
  useDashboardPanels,
} from '@/services/useDashboardPanel'
import {
  type FullDisplayPanel,
  hasFullDisplay,
  shownFromProps,
} from '@/lib/dashboard/fullDisplay'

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
  /** Unique in the dashboard; a panel without it cannot be enlarged */
  panelId?: string
}

const props = defineProps<Props>()

// Charts, including map popups, synchronize only within this dashboard item.
provideChartHandlers()

interface Emits {
  dashboardAction: [result: SsdActionResult]
  navigate: [to: NavigateRoute]
}
const emit = defineEmits<Emits>()

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const topologyNodesStore = useTopologyNodesStore()
const routeParams = ref<RouteParamsGeneric>({})

const { t, te } = useI18n()
const panels = useDashboardPanels()
const headingId = useId()
const region = useTemplateRef<HTMLElement>('region')
const { width: panelWidth } = useElementSize(region)

const panelTypeTitle = computed(() => {
  const key = `dashboard.panelType.${props.item.component}`
  return te(key) ? t(key) : componentTypeToTitleMap[props.item.component]
})
// The node names the panel. Panels that show the same node also say what
// they show of it, so each panel has a name of its own.
const panelName = computed(() => {
  const nodeId = props.item.topologyNodeId
  const nodeName = topologyNodesStore.getNodeById(nodeId)?.name
  if (!nodeName) return panelTypeTitle.value
  return panels?.isSharedNode(nodeId)
    ? `${nodeName} · ${panelTypeTitle.value}`
    : nodeName
})

const panel = provideDashboardPanel({
  panelId: () => props.panelId,
  name: panelName,
  headingId,
  width: panelWidth,
  fullDisplay: () => fullDisplayPanel.value,
})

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

const { componentSettings } = useComponentSettings(
  baseUrl,
  () => [props.item.componentSettingsId],
  () => props.settings,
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
        emitChartLocationAction(locationIds)
        delete to.params?.locationIds
      }

      dashboardNavigateTo(to)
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

function dashboardNavigateTo(to: NavigateRoute) {
  const layerName = to.params?.layerName ?? routeParams.value.layerName

  routeParams.value = {
    layerName,
    ...to.params,
  }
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
