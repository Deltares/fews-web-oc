<template>
  <UiCard
    variant="outlined"
    class="tw:cursor-pointer"
    @click="onExpansionPanelToggle"
  >
    <Collapsible v-model:open="expanded">
      <div class="tw:flex tw:items-center tw:gap-2 tw:ps-2">
        <UiTooltip :text="statusLabel">
          <template #activator="{ props: trigger }">
            <span
              v-bind="trigger"
              class="status-icon tw:flex-none"
              :class="{ 'status-icon--dark': isDark }"
              :style="{
                '--status-color': item.lastSuccessfulTimeBackgroundColor,
              }"
            >
              <UiIcon
                :name="statusIcon.icon"
                size="20px"
                :label="statusLabel"
              />
            </span>
          </template>
        </UiTooltip>
        <span
          class="tw:flex-none tw:text-xs tw:text-muted tw:tabular-nums"
          :title="`${t('importExportStatus.lastSuccessfulTime')}: ${lastSuccessfulTime}`"
        >
          {{ shortLastSuccessfulTime }}
        </span>
        <span
          class="tw:min-w-0 tw:flex-1 tw:truncate tw:text-sm"
          :title="item.dataFeed"
        >
          {{ item.dataFeed }}
        </span>
        <UiChip
          v-if="item.filesFailedCount > 0"
          color="error"
          :variant="isDark ? 'tonal' : 'filled'"
          :title="t('importExportStatus.filesFailed')"
        >
          {{ item.filesFailedCount }}
        </UiChip>
        <span class="tw:shrink-0 tw:text-xs tw:text-muted">
          {{ t(`importExportStatus.${item.statusType}`) }}
        </span>
        <CollapsibleTrigger>
          <template #render="{ props: triggerProps }">
            <UiIconButton
              v-bind="triggerProps"
              class="tw:shrink-0"
              :icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'"
              :label="feedLabel"
              @click.stop
            />
          </template>
        </CollapsibleTrigger>
      </div>
      <CollapsiblePanel>
        <UiListItem>
          <small>{{ t('importExportStatus.lastSuccessfulTime') }}</small>
          <span class="tw:text-sm">{{ lastSuccessfulTime }}</span>
        </UiListItem>
        <UiListItem v-if="hasText(item.taskRunId)">
          <small>{{ t('importExportStatus.taskRunId') }}</small>
          <div class="tw:flex tw:items-center tw:gap-2">
            <span class="tw:text-sm">{{ item.taskRunId }}</span>
            <UiTooltip
              :text="
                showLogsNotFoundTooltip
                  ? t('importExportStatus.logsNotFound')
                  : t('importExportStatus.openLogs')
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
                  :label="t('importExportStatus.openLogs')"
                  @click.stop="onTaskRunIdClick(item.taskRunId)"
                />
              </template>
            </UiTooltip>
          </div>
        </UiListItem>
        <UiListItem v-if="hasText(item.workflowId)">
          <small>{{ t('importExportStatus.workflowId') }}</small>
          <span class="tw:text-sm">{{ item.workflowId }}</span>
        </UiListItem>
        <UiListItem v-if="hasText(item.workflowName)">
          <small>{{ t('importExportStatus.workflowName') }}</small>
          <span class="tw:text-sm">{{ item.workflowName }}</span>
        </UiListItem>
        <UiListItem>
          <small>{{ t('importExportStatus.directory') }}</small>
          <span class="tw:text-sm tw:wrap-anywhere">{{ item.directory }}</span>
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
          <small>{{ t('importExportStatus.lastSuccessfulFile') }}</small>
          <span class="tw:text-sm tw:wrap-anywhere">{{
            item.lastSuccessfulFile
          }}</span>
        </UiListItem>
        <UiListItem v-if="hasText(item.status)">
          <small>{{ t('importExportStatus.status') }}</small>
          <span class="tw:text-sm">{{ item.status }}</span>
        </UiListItem>
        <div class="tw:flex tw:w-full tw:justify-between tw:items-start">
          <UiListItem class="tw:grow">
            <small>{{ t('importExportStatus.filesSuccessful') }}</small>
            <template v-slot:append>
              <UiChip>
                {{ item.filesSuccessfulCount }}
              </UiChip>
            </template>
          </UiListItem>
          <UiListItem class="tw:grow">
            <small>{{ t('importExportStatus.filesFailed') }}</small>
            <template v-slot:append>
              <UiChip
                :color="item.filesFailedCount ? 'error' : 'neutral'"
                :variant="isDark || !item.filesFailedCount ? 'tonal' : 'filled'"
              >
                {{ item.filesFailedCount }}
              </UiChip>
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
import { useI18n } from 'vue-i18n'
import type { ImportExportStatusItem } from './statusTypes'
import { getStatusIcon } from './statusIcon'
import { toHumanReadableDateTime, toShortHumanReadableDate } from '@/lib/date'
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

const { t } = useI18n()
const isDark = useDark()
const statusIcon = computed(() => getStatusIcon(item))
const statusLabel = computed(() =>
  t(`importExportStatus.result.${statusIcon.value.result}`),
)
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

const lastSuccessfulTime = computed(() =>
  item.lastSuccessfulTime
    ? toHumanReadableDateTime(item.lastSuccessfulTime)
    : '-',
)

const shortLastSuccessfulTime = computed(() =>
  item.lastSuccessfulTime
    ? toShortHumanReadableDate(item.lastSuccessfulTime)
    : '-',
)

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
      label: t('importExportStatus.dataFeedName'),
      value: item.dataFeedName,
      showTooltip: hasDescription,
    }
  }

  if (useFallback) {
    return {
      visible: true,
      label: t('importExportStatus.dataFeed'),
      value: item.dataFeed,
      showTooltip: true,
    }
  }

  return {
    visible: false,
    label: t('importExportStatus.dataFeedName'),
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
.status-icon {
  color: var(--status-color);
}

/*
 * The backend colors are meant as backgrounds and often very light. Keep the
 * hue, but limit the lightness for contrast with the card and raise the chroma
 * so that the hue stays recognizable.
 */
@supports (color: oklch(from red l c h)) {
  .status-icon {
    color: oklch(from var(--status-color) min(l, 0.55) min(c * 3, 0.2) h);
  }

  .status-icon--dark {
    color: oklch(from var(--status-color) max(l, 0.7) min(c * 3, 0.2) h);
  }
}

.log-launch-button {
  min-width: 1.05rem;
  width: 1.05rem;
  height: 1.05rem;
}
</style>
