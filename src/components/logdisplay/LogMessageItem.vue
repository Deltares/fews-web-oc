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
            {{ logToUser(log, userName) }}
          </span>
          <span class="tw:text-sm tw:text-(--ui-muted)">
            {{ toHumanReadableTime(log.entryTime) }}
          </span>
          <UiPopover v-if="!isEditing" v-model:open="isMenuOpen">
            <template #activator="{ props }">
              <UiIconButton
                size="sm"
                v-bind="props"
                icon="mdi-dots-horizontal"
                label="Log actions"
              />
            </template>
            <UiList>
              <UiListItem
                v-if="log.topologyNodeId"
                :to="logToRoute(log)"
                prepend-icon="mdi-link-variant"
                title="Go to node"
              />
              <UiListItem
                v-if="!isEditing && !isAcknowledged"
                prepend-icon="mdi-check"
                title="Acknowledge message"
                @click="emit('acknowledgeLog', log)"
              />
              <UiListItem
                v-if="!isEditing && isAcknowledged"
                prepend-icon="mdi-undo"
                title="Remove acknowledgement"
                @click="emit('unacknowledgeLog', log)"
              />
              <UiListItem
                v-if="canEdit && !isEditing"
                prepend-icon="mdi-pencil"
                title="Edit message"
                @click="toggleEditing"
              />
              <UiListItem
                v-if="!isEditing && canEdit"
                prepend-icon="mdi-delete"
                title="Delete message"
                @click="askDelete"
              />
              <LogDisseminations
                :log="log"
                :disseminations="logToActions(log, disseminations)"
                :disseminationStatus="props.disseminationStatus"
                @disseminate-log="
                  (log, dis) => emit('disseminateLog', log, dis)
                "
              />
            </UiList>
          </UiPopover>
          <UiIconButton
            v-if="!isEditing && isAcknowledged"
            size="sm"
            label="Remove acknowledgement"
            tooltip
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
        save-button-label="Save changes"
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
          :style="isAcknowledged ? { opacity: 0.38 } : undefined"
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
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import UiListItem from '@/components/ui/list/UiListItem.vue'
import UiList from '@/components/ui/list/UiList.vue'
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
  logToIcon,
  logToUser,
  logToUserColor,
  logToColor,
  logToRoute,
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
import LogDisseminations from '@/components/logdisplay/LogDisseminations.vue'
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

const isMenuOpen = ref(false)
const isDeleteDialogOpen = ref(false)

function askDelete() {
  isMenuOpen.value = false
  isDeleteDialogOpen.value = true
}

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
