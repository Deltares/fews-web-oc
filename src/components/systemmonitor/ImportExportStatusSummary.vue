<template>
  <UiCard
    variant="outlined"
    class="tw:cursor-pointer"
    @click="onExpansionPanelToggle"
  >
    <Collapsible v-model:open="expanded">
      <div class="tw:flex tw:items-center tw:gap-2 tw:ps-2">
        <!-- Always takes its space, so the dates line up. The count is in the
        details of an open card. -->
        <span
          ref="collapsedCount"
          class="count-slot"
          :class="{ 'tw:invisible': expanded }"
        >
          <UiChip
            v-if="item.filesFailedCount > 0"
            class="count-chip"
            color="error"
            :variant="isDark ? 'tonal' : 'filled'"
            :title="t('importExportStatus.filesFailed')"
          >
            {{ item.filesFailedCount }}
          </UiChip>
        </span>
        <span
          class="tw:flex-none tw:text-xs tw:tabular-nums"
          :class="ageColor ? 'status-age' : 'tw:text-muted'"
          :style="{ '--age-color': ageColor }"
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
        <span class="tw:shrink-0 tw:text-xs tw:text-muted">
          {{
            t(
              item.suspended
                ? 'importExportStatus.suspended'
                : `importExportStatus.${item.statusType}`,
            )
          }}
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
        <div class="details">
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
                    :tooltip="false"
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
            <span class="tw:text-sm tw:wrap-anywhere">{{
              item.directory
            }}</span>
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
        </div>
        <div
          class="tw:flex tw:flex-wrap tw:items-center tw:gap-x-4 tw:gap-y-1 tw:px-2 tw:pt-1 tw:pb-2"
        >
          <div class="tw:flex tw:items-center tw:gap-2">
            <span ref="expandedCount" class="count-slot">
              <UiChip
                class="count-chip"
                :color="item.filesFailedCount ? 'error' : 'neutral'"
                :variant="isDark || !item.filesFailedCount ? 'tonal' : 'filled'"
              >
                {{ item.filesFailedCount }}
              </UiChip>
            </span>
            <small>{{ t('importExportStatus.filesFailed') }}</small>
          </div>
          <div class="tw:flex tw:items-center tw:gap-2">
            <UiChip class="count-chip">
              {{ item.filesSuccessfulCount }}
            </UiChip>
            <small>{{ t('importExportStatus.filesSuccessful') }}</small>
          </div>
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
import {
  computed,
  nextTick,
  onUnmounted,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import type { ImportExportStatusItem } from './statusTypes'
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
const collapsedCount = useTemplateRef('collapsedCount')
const expandedCount = useTemplateRef('expandedCount')

// Move the failed count down to its place in the details when the card opens.
// Not when the row of a virtual list gets another, already open, item.
watch(
  [expanded, () => item.dataFeed],
  async ([isExpanded, dataFeed], [, previousDataFeed]) => {
    if (!isExpanded || dataFeed !== previousDataFeed) return
    if (!item.filesFailedCount) return
    if (globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }

    await nextTick()
    const from = collapsedCount.value?.getBoundingClientRect()
    const to = expandedCount.value?.getBoundingClientRect()
    if (!from || !to) return
    expandedCount.value?.animate(
      [
        { transform: `translateY(${from.top - to.top}px)` },
        { transform: 'none' },
      ],
      { duration: 250, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
    )
  },
)

// How long ago the last success was, as configured in the backend. An old
// success says nothing about the last run.
const ageColor = computed(() =>
  item.lastSuccessfulTime ? item.lastSuccessfulTimeBackgroundColor : undefined,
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
.count-slot {
  /* Fits a count of three digits */
  position: relative;
  z-index: 1;
  display: flex;
  flex: none;
  justify-content: flex-end;
  min-width: calc(var(--ui-chip-height) + 0.75rem);
}

.count-chip {
  justify-content: center;
  min-width: var(--ui-chip-height);
  padding-inline: 0.375rem;
  font-variant-numeric: tabular-nums;
}

.details {
  /* Line up with the date: the count, its margin and gap, less the padding of
     the list items */
  padding-inline-start: calc(
    var(--ui-chip-height) + 1.75rem - var(--ui-control-px)
  );
}

.status-age {
  padding: 1px 4px;
  border-radius: var(--ui-radius-control);
  background-color: var(--age-color);
  color: #000;
}

@supports (color: oklch(from red l c h)) {
  /* Black text on a light backend color, white on a dark one */
  .status-age {
    color: oklch(from var(--age-color) clamp(0, (0.57 - l) * 1000, 1) 0 h);
  }
}

.log-launch-button {
  min-width: 1.05rem;
  width: 1.05rem;
  height: 1.05rem;
}
</style>
