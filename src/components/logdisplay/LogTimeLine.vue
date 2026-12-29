<template>
  <UiTimeline class="tw:ps-4 tw:pe-2">
    <UiTimelineItem v-for="log in logs" :key="log.id">
      <template #marker>
        <UiIcon
          :name="levelToIcon(log.level)"
          size="1.25em"
          :color="levelToColor(log.level)"
          :label="t(levelToTitleKey(log.level))"
        />
      </template>
      <div class="tw:flex tw:flex-col log_item__content">
        <div class="tw:text-sm">{{ log.text }}</div>
        <div class="tw:flex tw:items-center tw:gap-1">
          <span class="tw:text-sm tw:text-(--ui-muted)">{{
            toHumanReadableDateTime(log.entryTime)
          }}</span>
          <LogActionsMenu
            v-if="log.topologyNodeId || systemDisseminations.length"
            :log="log"
            size="sm"
            :disseminations="systemDisseminations"
            :dissemination-status="disseminationStatus"
            @disseminate-log="(log, dis) => emit('disseminateLog', log, dis)"
          />
        </div>
      </div>
    </UiTimelineItem>
  </UiTimeline>
</template>

<script setup lang="ts">
import UiTimelineItem from '@/components/ui/timeline/UiTimelineItem.vue'
import UiTimeline from '@/components/ui/timeline/UiTimeline.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import type {
  ForecasterNoteGroup,
  LogDisplayDisseminationAction,
} from '@deltares/fews-pi-requests'
import {
  levelToColor,
  levelToIcon,
  levelToTitleKey,
  type LogActionEmit,
  type LogDisseminationStatus,
  type LogMessage,
} from '@/lib/log'
import type { TaskRun } from '@/lib/taskruns'
import { toHumanReadableDateTime } from '@/lib/date'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import LogActionsMenu from '@/components/logdisplay/LogActionsMenu.vue'

interface Props {
  userName: string
  noteGroup?: ForecasterNoteGroup
  logs: LogMessage[]
  taskRuns: TaskRun[]
  disseminations: LogDisplayDisseminationAction[]
  disseminationStatus: Record<string, LogDisseminationStatus>
}

const props = defineProps<Props>()
const { t } = useI18n()

const emit = defineEmits<LogActionEmit>()

const systemDisseminations = computed(() =>
  props.disseminations.filter((d) => d.systemLog),
)
</script>
