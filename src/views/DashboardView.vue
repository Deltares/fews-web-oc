<template>
  <DashboardDisplay
    v-if="dashboard"
    :dashboard="dashboard"
    @navigate="emit('navigate', $event)"
    @full-display="openFullDisplay"
  />
  <UiAlert v-else-if="dashboardId && isReady">{{
    t('dashboard.notAvailable')
  }}</UiAlert>
</template>

<script setup lang="ts">
import UiAlert from '@/components/ui/alert/UiAlert.vue'

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import DashboardDisplay from '@/components/dashboard/DashboardDisplay.vue'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import { useDashboard } from '@/services/useDashboard'
import { configManager } from '@/services/application-config'
import type { NavigateRoute } from '@/lib/router'
import { useOpenFullDisplay } from '@/services/useFullDisplay'

const { t } = useI18n()

interface Props {
  topologyNode?: TopologyNode
}

const props = defineProps<Props>()

interface Emits {
  navigate: [to: NavigateRoute]
}
const emit = defineEmits<Emits>()

const dashboardId = computed(() => props.topologyNode?.dashboardPanels?.[0]?.id)

const openFullDisplay = useOpenFullDisplay()

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const { dashboard, isReady } = useDashboard(baseUrl, dashboardId)
</script>
