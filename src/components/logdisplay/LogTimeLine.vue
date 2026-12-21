<template>
  <UiTimeline class="tw:ps-4 tw:pe-2">
    <UiTimelineItem v-for="log in logs" :key="log.id">
      <template #marker>
        <UiIcon
          :name="levelToIcon(log.level)"
          size="1.25em"
          :color="levelToColor(log.level)"
        />
      </template>
      <div class="tw:flex tw:flex-col log_item__content">
        <div class="tw:text-sm">{{ log.text }}</div>
        <div class="tw:flex tw:items-center tw:gap-1">
          <span class="tw:text-sm tw:text-(--ui-muted)">{{
            toHumanReadableDateTime(log.entryTime)
          }}</span>
          <UiPopover v-if="log.topologyNodeId || systemDisseminations.length">
            <template #activator="{ props: activatorProps }">
              <UiIconButton
                v-bind="activatorProps"
                size="sm"
                icon="mdi-dots-horizontal"
                label="Log actions"
              />
            </template>
            <UiList>
              <UiListItem
                v-if="log.topologyNodeId"
                :to="logToRoute(log)"
                title="Go to node"
                prepend-icon="mdi-link-variant"
              />
              <LogDisseminations
                :log="log"
                :disseminations="systemDisseminations"
                :disseminationStatus="props.disseminationStatus"
                @disseminate-log="
                  (log, dis) => emit('disseminateLog', log, dis)
                "
              />
            </UiList>
          </UiPopover>
        </div>
      </div>
    </UiTimelineItem>
  </UiTimeline>
</template>

<script setup lang="ts">
import UiTimelineItem from '@/components/ui/timeline/UiTimelineItem.vue'
import UiTimeline from '@/components/ui/timeline/UiTimeline.vue'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import UiListItem from '@/components/ui/list/UiListItem.vue'
import UiList from '@/components/ui/list/UiList.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import type {
  ForecasterNoteGroup,
  LogDisplayDisseminationAction,
} from '@deltares/fews-pi-requests'
import {
  levelToColor,
  levelToIcon,
  logToRoute,
  type LogActionEmit,
  type LogDisseminationStatus,
  type LogMessage,
} from '@/lib/log'
import type { TaskRun } from '@/lib/taskruns'
import { toHumanReadableDateTime } from '@/lib/date'
import { computed } from 'vue'
import LogDisseminations from '@/components/logdisplay/LogDisseminations.vue'

interface Props {
  userName: string
  noteGroup?: ForecasterNoteGroup
  logs: LogMessage[]
  taskRuns: TaskRun[]
  disseminations: LogDisplayDisseminationAction[]
  disseminationStatus: Record<string, LogDisseminationStatus>
}

const props = defineProps<Props>()

const emit = defineEmits<LogActionEmit>()

const systemDisseminations = computed(() =>
  props.disseminations.filter((d) => d.systemLog),
)
</script>
