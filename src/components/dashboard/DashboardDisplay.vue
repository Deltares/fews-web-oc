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
    <div ref="area" class="dashboard-area">
      <div
        ref="container"
        class="dashboard-container tw:flex-1 tw:gap-1"
        :style="isColumn ? columnStyle : undefined"
        :data-column="isColumn || undefined"
      >
        <DashboardGroup
          v-for="(group, index) in groups"
          :key="index"
          :group="group"
          :group-index="index"
          :column-heights="isColumn ? columnHeights : undefined"
          :settings="props.settings"
          @navigate="emit('navigate', $event)"
        />
      </div>
      <!-- The grid of the style sheet with empty panels, only to measure. It
           looks the same to its rules: the area, the grid and the panels. Of
           their content only the least height, for rows by their content -->
      <div
        v-if="isMeasured"
        class="dashboard-area dashboard-probe"
        :class="{ 'dashboard-probe--without-slider': !hasSlider }"
        aria-hidden="true"
        inert
      >
        <div ref="probe" class="dashboard-container tw:flex-1 tw:gap-1">
          <UiCard
            v-for="{ id, gridArea, contentHeight } in places"
            :key="id"
            :style="{ gridArea }"
            class="dashboard-panel tw:flex tw:flex-col"
            variant="outlined"
          >
            <div
              v-if="isHeightMeasured && contentHeight"
              class="tw:shrink-0"
              :style="{ height: contentHeight }"
            />
          </UiCard>
        </div>
      </div>
    </div>
    <UiCard
      v-if="hasSlider"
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
import { computed, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEventListener } from '@vueuse/core'
import { getResourcesStaticUrl } from '@/lib/fews-config'
import DateTimeSlider from '@/components/general/DateTimeSlider.vue'
import { createDateRegistry } from '@deltares/fews-web-oc-composables'
import { provideSelectedDate } from '@/services/useSelectedDate'
import { provideDashboardMap } from '@/services/useDashboardMap'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { useDynamicCss } from '@/services/useDynamicCss'
import { useDashboardColumn } from '@/services/useDashboardColumn'
import {
  getPanelId,
  provideDashboardPanels,
} from '@/services/useDashboardPanel'
import { columnStyle, REPORT_IN_GRID_PX } from '@/lib/dashboard/column'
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
const hasSlider = computed(
  () => sliderEnabled && combinedDates.value.length > 0,
)

// Provide date data only when the date slider is enabled
function setupDates() {
  // TODO: Enable the slider based on the dashboard backend
  if (!sliderEnabled) {
    return {
      combinedDates: ref<Date[]>([]),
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
const container = useTemplateRef<HTMLElement>('container')
watch(
  isUnread,
  (unread) => {
    if (unread && container.value && hasPanelsOnOneAnother(container.value)) {
      reject()
    }
  },
  { flush: 'post' },
)

const isColumn = ref(false)
// The full display takes over the time of the dashboard
const { enlargedPanelId, contents, restore } = provideDashboardPanels(
  // Only a time that the user chose goes along
  (panel) => emit('fullDisplay', { panel, time: chosenTime.value }),
  isColumn,
)

// On a phone the grid of an organisation can make its panels too narrow, or
// too low when it is on its side
const pictureTypes = new Set<string>([
  'charts',
  'map',
  'schematic-status-display',
  'embed-url',
])
/** The least height of what a panel shows, as far as it is known */
const contentHeights = new Map<string | undefined, string>([
  ['charts', 'var(--ui-toolbar-height)'],
  ['map', 'var(--ui-toolbar-height)'],
  ['report', `calc(var(--ui-toolbar-height) + ${REPORT_IN_GRID_PX}px)`],
  [
    'dynamic-report-display',
    `calc(var(--ui-toolbar-height) + ${REPORT_IN_GRID_PX}px)`,
  ],
])
const places = computed(() =>
  (groups.value ?? []).flatMap((group, groupIndex) =>
    (group.elements ?? []).map((element, index) => ({
      id: getPanelId(groupIndex, index),
      gridArea: element.gridTemplateArea,
      hasPicture: (element.items ?? []).some(({ component }) =>
        pictureTypes.has(component),
      ),
      contentHeight: contentHeights.get(element.items?.[0]?.component),
    })),
  ),
)
const {
  isColumn: hasColumn,
  isMeasured,
  isHeightMeasured,
  heights,
} = useDashboardColumn({
  dashboardId: () => props.dashboard.id,
  panels: places,
  pictures: () => places.value.map(({ hasPicture }) => hasPicture),
  area: useTemplateRef<HTMLElement>('area'),
  container,
  probe: useTemplateRef<HTMLElement>('probe'),
  hasGrid: hasLoadedCss,
  hasFailed: hasFailedCss,
  contents: () =>
    places.value.map(({ id }) => contents.get(id) ?? { kind: 'half' }),
})
watch(hasColumn, (value) => (isColumn.value = value), {
  immediate: true,
  flush: 'sync',
})
const columnHeights = computed(
  () =>
    new Map(places.value.map(({ id }, index) => [id, heights.value[index]])),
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

.dashboard-probe {
  position: absolute;
  inset: 0;
  z-index: -1;
  visibility: hidden;
  contain: strict;
}

/* The dates of the time slider come later than the grid, or not at all. The
   layout must not change by that, so the grid always counts with the slider:
   the height of DateTimeSlider and the gap above it */
.dashboard-probe--without-slider {
  inset-block-end: calc(
    var(--ui-control-height) + 34px + max(6px, env(safe-area-inset-bottom, 0px))
  );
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
