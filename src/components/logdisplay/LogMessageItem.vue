<template>
  <div>
    <UiCard
      :class="[
        isLogMessageByCurrentUser(props.log, props.userName)
          ? 'current-user-message'
          : 'other-message',
        'log-message-card',
        `log-message-card--${acknowledgedLogToColor(log).toLowerCase()}`,
      ]"
      variant="outlined"
      :style="{
        '--log-card-bg': logToUserColor(log, userName, 0.2),
      }"
      class="tw:w-[95%]"
    >
      <template #title>
        <div class="tw:flex tw:items-center tw:gap-2">
          <span class="tw:text-sm tw:text-(--ui-muted)">
            {{ logToUser(log, userName, t) }}
          </span>
          <span class="tw:text-sm tw:text-(--ui-muted)">
            {{ toHumanReadableTime(log.entryTime) }}
          </span>
          <LogActionsMenu
            v-if="!isEditing"
            :log="log"
            size="sm"
            :disseminations="logToActions(log, disseminations)"
            :dissemination-status="disseminationStatus"
            @disseminate-log="(log, dis) => emit('disseminateLog', log, dis)"
          >
            <UiMenuItem
              v-if="!isAcknowledged"
              @select="emit('acknowledgeLog', log)"
            >
              <UiIcon name="mdi-check" />{{
                t('logDisplay.acknowledgeMessage')
              }}
            </UiMenuItem>
            <UiMenuItem v-else @select="emit('unacknowledgeLog', log)">
              <UiIcon name="mdi-undo" />{{
                t('logDisplay.removeAcknowledgement')
              }}
            </UiMenuItem>
            <template v-if="canEdit">
              <UiMenuItem @select="toggleEditing">
                <UiIcon name="mdi-pencil" />{{ t('logDisplay.editMessage') }}
              </UiMenuItem>
              <UiMenuItem @select="isDeleteDialogOpen = true">
                <UiIcon name="mdi-delete" />{{ t('logDisplay.deleteMessage') }}
              </UiMenuItem>
            </template>
          </LogActionsMenu>
          <UiIconButton
            v-if="!isEditing && isAcknowledged"
            size="sm"
            :label="t('logDisplay.removeAcknowledgement')"
            icon="mdi-check"
            @click="emit('unacknowledgeLog', log)"
          />
        </div>
      </template>
      <NewLogMessage
        v-if="isEditing"
        mode="edit"
        :inline="true"
        :note-group="noteGroup"
        :initial-text="log.text"
        :initial-log-level="editedLogLevel"
        :save-button-label="t('logDisplay.saveChanges')"
        @save="saveEdit"
        @discard="toggleEditing"
      />
      <UiCardText v-else>
        <span class="message-text">
          <template v-for="(segment, index) in messageSegments" :key="index">
            <RouterLink
              v-if="segment.type === 'route'"
              :to="segment.to"
              class="message-route-link"
            >
              {{ segment.label }}
            </RouterLink>
            <template v-else>{{ segment.text }}</template>
          </template>
        </span>
        <UiSpacer />
        <slot name="actions"></slot>
      </UiCardText>
      <template #append>
        <UiIcon
          v-if="log.level !== 'INFO' && !isEditing"
          :name="logToIcon(log)"
          size="1.25em"
          :color="logToColor(log)"
          :label="levelToTitle(logToLevel(log), t)"
          :style="isAcknowledged ? { opacity: 0.75 } : undefined"
        />
      </template>
    </UiCard>
    <DeleteDialog
      v-model:open="isDeleteDialogOpen"
      :title="t('logDisplay.deleteMessage')"
      @confirm="emit('deleteLog', log)"
    >
      {{ t('logDisplay.deleteConfirmation') }}
      <p class="message-text tw:mb-0 tw:line-clamp-3 tw:text-(--ui-muted)">
        {{ log.text }}
      </p>
    </DeleteDialog>
  </div>
</template>

<script setup lang="ts">
import { UiMenuItem } from '@/components/ui/menu'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiCardText from '@/components/ui/card/UiCardText.vue'
import UiCard from '@/components/ui/card/UiCard.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import DeleteDialog from '@/components/general/DeleteDialog.vue'
import { toHumanReadableTime } from '@/lib/date'
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  isLogMessageByCurrentUser,
  levelToTitle,
  logToIcon,
  logToLevel,
  logToUser,
  logToUserColor,
  logToColor,
  logToActions,
  parseLogTextSegments,
  type LogMessage,
  type LogActionEmit,
  type ManualLogLevel,
  type LogDisseminationStatus,
} from '@/lib/log'
import type {
  ForecasterNoteGroup,
  LogDisplayDisseminationAction,
} from '@deltares/fews-pi-requests'
import LogActionsMenu from '@/components/logdisplay/LogActionsMenu.vue'
import NewLogMessage from '@/components/logdisplay/NewLogMessage.vue'

interface Props {
  noteGroup: ForecasterNoteGroup
  log: LogMessage
  userName: string
  disseminations: LogDisplayDisseminationAction[]
  disseminationStatus: Record<string, LogDisseminationStatus>
}

const props = defineProps<Props>()
const emit = defineEmits<LogActionEmit>()

const { t } = useI18n()

const isDeleteDialogOpen = ref(false)

const isEditing = ref(false)
const editedLogLevel = ref<ManualLogLevel>('INFO')

const isAcknowledged = computed(() => props.log.eventAcknowledged)
const messageSegments = computed(() => parseLogTextSegments(props.log.text))

const canEdit = computed(() => {
  // Allow editing only for manual logs created by the current user
  return (
    props.log.type === 'manual' &&
    isLogMessageByCurrentUser(props.log, props.userName)
  )
})

function toggleEditing() {
  if (canEdit.value) {
    if (isEditing.value) {
      isEditing.value = false
    } else {
      editedLogLevel.value =
        props.log.level == 'ERROR' ? 'CRITICAL' : props.log.level
      isEditing.value = true
    }
  }
}

function saveEdit(payload: { text: string; logLevel: ManualLogLevel }) {
  if (canEdit.value) {
    const updatedLog = {
      ...props.log,
      text: payload.text,
      level: payload.logLevel === 'CRITICAL' ? 'ERROR' : payload.logLevel,
    }
    emit('editLog', updatedLog as LogMessage)
    isEditing.value = false
  }
}

function acknowledgedLogToColor(log: LogMessage) {
  if (log.eventAcknowledged) {
    return 'INFO'
  }
  return logToColor(log)
}
</script>

<style scoped>
.log-message-card {
  transition: border-color 0.15s ease;
  background-color: var(--log-card-bg);
  background-image: linear-gradient(
    color-mix(in srgb, var(--ui-surface) 100%, transparent),
    color-mix(in srgb, var(--ui-surface) 60%, transparent),
    color-mix(in srgb, var(--ui-surface) 50%, transparent)
  );
}

.log-message-card--warning {
  border-color: var(--ui-warning);
}

.log-message-card--error {
  border-color: var(--ui-error);
}

.message-text {
  white-space: pre-wrap;
  word-wrap: break-word;
  overflow-wrap: break-word;
  max-width: 100%;
}

.current-user-message {
  margin-left: auto;
}

.other-message {
  margin-right: auto;
}
</style>
