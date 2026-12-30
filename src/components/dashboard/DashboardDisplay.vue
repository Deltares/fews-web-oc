<template>
  <div
    v-if="hasLoadedCss || hasFailedCss"
    class="display-container tw:p-1 tw:gap-1"
  >
    <UiAlert
      v-if="hasFailedCss"
      class="tw:flex-none tw:items-center!"
      type="warning"
      variant="tonal"
      :text="t('dashboard.layoutNotLoaded')"
    >
      <template #actions>
        <UiButton
          variant="outlined"
          size="sm"
          :loading="isRetrying"
          @click="retry"
          >{{ t('dashboard.tryAgain') }}</UiButton
        >
      </template>
    </UiAlert>
    <!-- An enlarged panel fills this area; the grid may scroll inside it -->
    <div class="dashboard-area">
      <div
        ref="container"
        class="dashboard-container tw:flex-1 tw:gap-1"
        :class="{ 'dashboard-container--stacked': hasFailedCss }"
      >
        <DashboardGroup
          v-for="(group, index) in groups"
          :key="index"
          :group="group"
          :group-index="index"
          :settings="props.settings"
          @navigate="emit('navigate', $event)"
        />
      </div>
    </div>
    <UiCard
      v-if="sliderEnabled && combinedDates.length > 0"
      class="tw:flex-none tw:overflow-visible! tw:rounded-none!"
      variant="flat"
    >
      <DateTimeSlider
        v-model:selectedDate="selectedDate"
        v-model:doFollowNow="doFollowNow"
        v-model:requestedDate="requestedDate"
        v-model:busy="isTimeBusy"
        v-model:held="isTimeHeld"
        :dates="combinedDates"
        @playAbandoned="dropPlayedTime"
      />
    </UiCard>
  </div>
  <div
    v-else
    class="dashboard-loading tw:flex tw:h-full tw:items-center tw:justify-center"
  >
    <UiProgressCircular size="lg" :label="t('common.loading')" />
  </div>
</template>

<script setup lang="ts">
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiCard from '@/components/ui/card/UiCard.vue'
import UiProgressCircular from '@/components/ui/progress/UiProgressCircular.vue'
import { type WebOCDashboard } from '@deltares/fews-pi-requests'
import { computed, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEventListener } from '@vueuse/core'
import { getResourcesStaticUrl } from '@/lib/fews-config'
import DateTimeSlider from '@/components/general/DateTimeSlider.vue'
import { createDateRegistry } from '@deltares/fews-web-oc-composables'
import { provideSelectedDate } from '@/services/useSelectedDate'
import { provideDashboardMap } from '@/services/useDashboardMap'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { useDynamicCss } from '@/services/useDynamicCss'
import { provideDashboardPanels } from '@/services/useDashboardPanel'
import { isEscapeUsedElsewhere } from '@/lib/dashboard/escape'
import { hasPanelsOnOneAnother } from '@/lib/dashboard/layout'
import DashboardGroup from './DashboardGroup.vue'
import type { NavigateRoute } from '@/lib/router'
import { chosenTime, useDisplayTime } from '@/services/useDisplayTime'
import type { FullDisplayRequest } from '@/lib/dashboard/fullDisplay'

interface Props {
  dashboard: WebOCDashboard
  settings?: ComponentSettings
}

const props = defineProps<Props>()
const { t } = useI18n()

interface Emits {
  navigate: [to: NavigateRoute]
  fullDisplay: [request: FullDisplayRequest]
}
const emit = defineEmits<Emits>()

// The dashboard starts at the time of the URL, see useDisplayTime
const {
  selectedDate,
  doFollowNow,
  requestedDate,
  isBusy: isTimeBusy,
  isHeld: isTimeHeld,
  dropPlayedTime,
} = useDisplayTime(true)
const { combinedDates } = setupDates()
const sliderEnabled = true

// Provide date data only when the date slider is enabled
function setupDates() {
  // TODO: Enable the slider based on the dashboard backend
  if (!sliderEnabled) {
    return {
      combinedDates: [],
    }
  }

  provideSelectedDate(selectedDate, isTimeBusy, doFollowNow)
  return createDateRegistry()
}

provideDashboardMap(() => props.dashboard)

const groups = computed(() => props.dashboard.groups)
const cssUrl = computed(() =>
  getResourcesStaticUrl(props.dashboard.cssTemplate),
)
// The style sheet has the grid; without it the panels are stacked
const { hasLoadedCss, hasFailedCss, isRetrying, isUnread, reject, retry } =
  useDynamicCss(cssUrl)

// A style sheet of which the rules can't be read is judged by what it did,
// once the panels are there
const container = useTemplateRef('container')
watch(
  isUnread,
  (unread) => {
    if (unread && container.value && hasPanelsOnOneAnother(container.value)) {
      reject()
    }
  },
  { flush: 'post' },
)

// The full display takes over the time of the dashboard
const { enlargedPanelId, restore } = provideDashboardPanels((panel) =>
  // Only a time that the user chose goes along
  emit('fullDisplay', { panel, time: chosenTime.value }),
)

// Another dashboard starts with all its panels
watch(() => props.dashboard.id, restore)

// Escape restores the panels, unless something else on the page uses the key
useEventListener(document, 'keydown', (event: KeyboardEvent) => {
  if (enlargedPanelId.value === undefined) return
  if (isEscapeUsedElsewhere(event)) return
  restore()
})
</script>

<style scoped>
.dashboard-area {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.dashboard-container {
  display: grid;
  width: 100%;
  height: 100%;
  min-height: 0;
}

/* Without the grid of the style sheet: the panels under each other, in the
   order of the configuration */
.dashboard-container--stacked {
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

.dashboard-container--stacked > :deep(.dashboard-panel) {
  flex: 0 0 clamp(16rem, 80%, 24rem);
}

/* Not for a style sheet that is there at once: it would only flash */
.dashboard-loading {
  animation: dashboard-loading-appear 0s 200ms backwards;
}

@keyframes dashboard-loading-appear {
  from {
    visibility: hidden;
  }
}

.display-container {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
</style>
