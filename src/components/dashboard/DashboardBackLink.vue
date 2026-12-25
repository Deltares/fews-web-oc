<template>
  <UiTooltip v-if="to" :text="label" type="label">
    <template #activator="{ props: tooltipProps }">
      <RouterLink
        v-bind="tooltipProps"
        :to="to"
        :class="buttonClasses('text')"
        class="dashboard-back-link tw:no-underline"
        :aria-label="label"
        data-testid="dashboard-back-link"
      >
        <UiIcon name="mdi-arrow-left" class="tw:shrink-0" />
        <span class="tw:truncate">{{ dashboardName }}</span>
      </RouterLink>
    </template>
  </UiTooltip>
</template>

<script setup lang="ts">
/**
 * The way back from a full display to the dashboard it was opened from, at
 * the time chosen in the full display. It is there as long as the URL names
 * the dashboard, see `@/lib/dashboard/fullDisplay`.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import { buttonClasses } from '@/components/ui/button/variants'
import {
  dashboardFromQuery,
  dashboardReturnRoute,
} from '@/lib/dashboard/fullDisplay'
import { nodeHasDashboard } from '@/lib/topology/nodes'
import { useCurrentDisplayTime } from '@/services/useDisplayTime'
import { useTopologyNodesStore } from '@/stores/topologyNodes'

interface Props {
  topologyId?: string
}
const props = defineProps<Props>()

const { t } = useI18n()
const route = useRoute()
const topologyNodesStore = useTopologyNodesStore()
const time = useCurrentDisplayTime()

// Only a dashboard that exists has a way back
const dashboardName = computed(() => {
  const nodeId = dashboardFromQuery(route.query).at(-1)
  if (nodeId === undefined) return undefined
  const node = topologyNodesStore.getNodeById(nodeId)
  return node && nodeHasDashboard(node) ? node.name : undefined
})

const to = computed(() =>
  dashboardName.value === undefined
    ? undefined
    : dashboardReturnRoute(route.query, props.topologyId, time.value),
)

const label = computed(() =>
  t('dashboard.backTo', { name: dashboardName.value ?? '' }),
)
</script>

<style scoped>
/* A long name is shortened; the tabs of the node beside it keep their room */
.dashboard-back-link {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 16rem;
}
</style>
