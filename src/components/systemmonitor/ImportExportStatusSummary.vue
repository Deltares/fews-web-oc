<template>
  <UiCard
    variant="outlined"
    class="tw:cursor-pointer"
    @click="onExpansionPanelToggle"
  >
    <Collapsible v-model:open="expanded">
      <!-- Row 1: Date + Source + Error count (summary) -->
      <div class="tw:flex tw:w-full tw:justify-between tw:items-start">
        <UiListItem class="tw:px-2 date-time-item">
          <small v-if="expanded"> Last successful time </small>
          <UiChip
            :color="item.lastSuccessfulTimeBackgroundColor"
            :variant="isDark ? 'tonal' : 'filled'"
          >
            {{
              item.lastSuccessfulTime
                ? toHumanReadableDateTime(item.lastSuccessfulTime)
                : '-'
            }}
          </UiChip>
        </UiListItem>
        <UiListItem class="tw:grow tw:self-start tw:ps-2">
          <small>
            Source
            <UiChip class="tw:ms-1" variant="tonal">
              {{ item.statusType }}
            </UiChip>
          </small>
          <span
            class="tw:text-sm tw:truncate"
            :class="[
              item.filesFailedCount > 0 && !expanded
                ? 'datafeed-label'
                : 'datafeed-label long',
            ]"
          >
            {{ item.dataFeed }}
          </span>
          <template v-slot:append>
            <transition name="fade-slide">
              <UiChip
                v-show="!expanded && item.filesFailedCount > 0"
                :color="item.filesFailedCount ? 'error' : 'neutral'"
                size="sm"
                :variant="isDark ? 'tonal' : 'filled'"
              >
                {{ item.filesFailedCount }}
              </UiChip>
            </transition>
          </template>
        </UiListItem>
        <CollapsibleTrigger>
          <template #render="{ props: triggerProps }">
            <UiIconButton
              v-bind="triggerProps"
              class="tw:self-center tw:shrink-0 tw:me-1"
              :icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'"
              :label="feedLabel"
              @click.stop
            />
          </template>
        </CollapsibleTrigger>
      </div>
      <CollapsiblePanel>
        <UiListItem v-if="hasText(item.taskRunId)">
          <small>Task run ID</small>
          <div class="tw:flex tw:items-center tw:gap-2">
            <span class="tw:text-sm">{{ item.taskRunId }}</span>
            <UiTooltip
              :text="
                showLogsNotFoundTooltip
                  ? 'Logs not found'
                  : 'Open logs for task run'
              "
              side="top"
              :open="showLogsNotFoundTooltip || hovered"
              @update:open="hovered = $event"
            >
              <template #activator="{ props }">
                <UiIconButton
                  icon="mdi-message-text-clock"
                  v-if="canOpenLogsPanel"
                  v-bind="props"
                  class="log-launch-button"
                  variant="text"
                  label="Open logs for task run"
                  @click.stop="onTaskRunIdClick(item.taskRunId)"
                />
              </template>
            </UiTooltip>
          </div>
        </UiListItem>
        <UiListItem v-if="hasText(item.workflowId)">
          <small>Workflow ID</small>
          <span class="tw:text-sm">{{ item.workflowId }}</span>
        </UiListItem>
        <UiListItem v-if="hasText(item.workflowName)">
          <small>Workflow name</small>
          <span class="tw:text-sm">{{ item.workflowName }}</span>
        </UiListItem>
        <UiListItem>
          <small>Directory</small>
          <span class="tw:text-sm">{{ item.directory }}</span>
        </UiListItem>
        <UiListItem v-if="feedMeta.visible">
          <small>{{ feedMeta.label }}</small>
          <div class="tw:flex tw:items-center tw:gap-1">
            <span class="tw:text-sm">{{ feedMeta.value }}</span>
            <UiTooltip
              v-if="feedMeta.showTooltip"
              side="top"
              :text="item.dataFeedDescription"
            >
              <template #activator="{ props }">
                <UiIcon
                  v-bind="props"
                  size="16"
                  name="mdi-information-outline"
                  color="primary"
                  @click.stop
                />
              </template>
            </UiTooltip>
          </div>
        </UiListItem>
        <UiListItem>
          <small>Last Successful File</small>
          <span class="tw:text-sm">{{ item.lastSuccessfulFile }}</span>
        </UiListItem>
        <UiListItem v-if="hasText(item.status)">
          <small>Status</small>
          <span class="tw:text-sm">{{ item.status }}</span>
        </UiListItem>
        <div class="tw:flex tw:w-full tw:justify-between tw:items-start">
          <UiListItem class="tw:grow">
            <small>Files successful</small>
            <template v-slot:append>
              <transition name="fade-slide">
                <UiChip
                  v-if="expanded"
                  color="neutral"
                  :variant="isDark ? 'tonal' : 'filled'"
                >
                  {{ item.filesSuccessfulCount }}
                </UiChip>
              </transition>
            </template>
          </UiListItem>
          <UiListItem class="tw:grow">
            <small>Files failed</small>
            <template v-slot:append>
              <transition name="fade-slide">
                <UiChip
                  v-if="expanded"
                  :color="item.filesFailedCount ? 'error' : 'neutral'"
                  :variant="isDark ? 'tonal' : 'filled'"
                >
                  {{ item.filesFailedCount }}
                </UiChip>
              </transition>
            </template>
          </UiListItem>
        </div>
      </CollapsiblePanel>
    </Collapsible>
  </UiCard>
</template>
<script setup lang="ts">
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import UiListItem from '@/components/ui/list/UiListItem.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiCard from '@/components/ui/card/UiCard.vue'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@ui-sdk/vue/collapsible'
import { computed, onUnmounted, ref } from 'vue'
import type { ImportExportStatusItem } from './statusTypes'
import { toHumanReadableDateTime } from '@/lib/date'
import { canOpenTaskRunLogs } from '@/lib/log/utils'
import { useDark } from '@/services/useDark'
import { useConfigStore } from '@/stores/config'
import { useLogDisplay } from '@/services/useLogDisplay'
import type { SidePanelRequest } from '@/lib/sidepanel'

interface Props {
  item: ImportExportStatusItem
}
const { item } = defineProps<Props>()

interface Emits {
  openSidePanel: [request: SidePanelRequest]
}
const emit = defineEmits<Emits>()

const expanded = defineModel<boolean>('expanded', {
  required: false,
  default: false,
})

const isDark = useDark()
const configStore = useConfigStore()
const logDisplayId = computed(
  () => configStore.general.sidePanel?.logDisplay?.logDisplayId,
)
const { logDisplay } = useLogDisplay(logDisplayId)
const hovered = ref(false)
const showLogsNotFoundTooltip = ref<boolean>(false)
let hideTooltipTimer: ReturnType<typeof setTimeout> | null = null

const canOpenLogsPanel = computed<boolean>(() => {
  const logDisplayConfig = configStore.general.sidePanel?.logDisplay
  return Boolean(
    logDisplayConfig?.enabled &&
    logDisplayConfig.logDisplayId &&
    canOpenTaskRunLogs(logDisplay.value),
  )
})

onUnmounted(() => {
  if (hideTooltipTimer) {
    clearTimeout(hideTooltipTimer)
  }
})

function onExpansionPanelToggle() {
  // Only expand when no text is selected
  if (globalThis.getSelection()?.toString() === '') {
    expanded.value = !expanded.value
  }
}

const feedLabel = computed(() => item.dataFeedName?.trim() || item.dataFeed)

function hasText(value?: string): boolean {
  return Boolean(value && value.trim() !== '')
}

const feedMeta = computed(() => {
  const hasName = hasText(item.dataFeedName)
  const hasDescription = hasText(item.dataFeedDescription)
  const hasFeed = hasText(item.dataFeed)
  const useFallback = !hasName && hasDescription && hasFeed

  if (hasName) {
    return {
      visible: true,
      label: 'Data feed name',
      value: item.dataFeedName,
      showTooltip: hasDescription,
    }
  }

  if (useFallback) {
    return {
      visible: true,
      label: 'Data feed',
      value: item.dataFeed,
      showTooltip: true,
    }
  }

  return {
    visible: false,
    label: 'Data feed name',
    value: '',
    showTooltip: false,
  }
})

function onTaskRunIdClick(taskRunId?: string): void {
  const normalizedTaskRunId = taskRunId?.trim()
  if (!normalizedTaskRunId) return

  if (!canOpenLogsPanel.value) {
    showLogsNotFoundTooltip.value = !showLogsNotFoundTooltip.value

    if (hideTooltipTimer) {
      clearTimeout(hideTooltipTimer)
      hideTooltipTimer = null
    }

    if (showLogsNotFoundTooltip.value) {
      hideTooltipTimer = setTimeout(() => {
        showLogsNotFoundTooltip.value = false
      }, 2000)
    }

    return
  }

  showLogsNotFoundTooltip.value = false
  emit('openSidePanel', {
    type: 'logDisplay',
    props: { taskRunId: normalizedTaskRunId },
  })
}
</script>

<style scoped>
.date-time-item {
  min-width: 155px;
}

.datafeed-label {
  display: inline-block;
  width: 200px;
  transition: width 0.1s ease;
  transition-delay: 0s;
}

.datafeed-label.long {
  width: 240px;
  transition-delay: 0.3s;
}

.log-launch-button {
  min-width: 1.05rem;
  width: 1.05rem;
  height: 1.05rem;
}

/* Smooth slide + fade for chip transitions */
.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.fade-slide-leave-active {
  transition-delay: 0s;
}

.fade-slide-enter-active {
  transition-delay: 0.1s;
}

.fade-slide-enter-from,
.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(136px);
}
</style>
