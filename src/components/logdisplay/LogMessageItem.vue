<template>
  <div>
    <v-card
      :class="[
        isLogMessageByCurrentUser(props.log, props.userName)
          ? 'current-user-message'
          : 'other-message',
        'log-message-card',
        `log-message-card--${acknowledgedLogToColor(log).toLowerCase()}`,
      ]"
      border
      flat
      variant="flat"
      :style="{
        '--log-card-bg': logToUserColor(log, userName, 0.2),
      }"
      density="compact"
      width="95%"
    >
      <template #title>
        <div class="d-flex align-center ga-2">
          <span class="text-label-large text-medium-emphasis">
            {{ logToUser(log, userName) }}
          </span>
          <span class="text-label-large text-medium-emphasis">
            {{ toHumanReadableTime(log.entryTime) }}
          </span>
          <v-menu
            location="bottom"
            :close-on-content-click="false"
            v-if="!isEditing"
          >
            <template #activator="{ props }">
              <v-btn density="compact" icon size="small" v-bind="props">
                <UiIcon name="mdi-dots-horizontal" size="1em" />
              </v-btn>
            </template>
            <v-list density="compact">
              <v-list-item
                v-if="log.topologyNodeId"
                :to="logToRoute(log)"
                prepend-icon="mdi-link-variant"
                title="Go to node"
              />
              <v-list-item
                v-if="!isEditing && !isAcknowledged"
                prepend-icon="mdi-check"
                title="Acknowledge message"
                @click="emit('acknowledgeLog', log)"
              />
              <v-list-item
                v-if="!isEditing && isAcknowledged"
                prepend-icon="mdi-undo"
                title="Remove acknowledgement"
                @click="emit('unacknowledgeLog', log)"
              />
              <v-list-item
                v-if="canEdit && !isEditing"
                prepend-icon="mdi-pencil"
                title="Edit message"
                @click="toggleEditing"
              />
              <v-list-item
                v-if="!isEditing && canEdit"
                prepend-icon="mdi-delete"
                title="Delete message"
                @click="emit('deleteLog', log)"
              />
              <LogDisseminations
                :log="log"
                :disseminations="logToActions(log, disseminations)"
                :disseminationStatus="props.disseminationStatus"
                @disseminate-log="
                  (log, dis) => emit('disseminateLog', log, dis)
                "
              />
            </v-list>
          </v-menu>
          <template v-if="isAcknowledged">
            <v-tooltip location="top">
              <template #activator="{ props }">
                <v-btn
                  density="compact"
                  icon
                  size="small"
                  v-if="!isEditing && isAcknowledged"
                  title="Remove acknowledgement"
                  @click="emit('unacknowledgeLog', log)"
                  v-bind="props"
                >
                  <UiIcon name="mdi-check" size="1em" />
                </v-btn>
              </template>
              <span>Remove acknowledgement</span>
            </v-tooltip>
          </template>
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
      <v-card-text v-else>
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
        <v-spacer />
        <slot name="actions"></slot>
      </v-card-text>
      <template #append>
        <UiIcon
          v-if="log.level !== 'INFO' && !isEditing"
          :name="logToIcon(log)"
          size="1.25em"
          :color="logToColor(log)"
          :style="isAcknowledged ? { opacity: 0.38 } : undefined"
        />
      </template>
    </v-card>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { toHumanReadableTime } from '@/lib/date'
import { ref, computed } from 'vue'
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
    rgba(var(--v-theme-surface), 1),
    rgba(var(--v-theme-surface), 0.6),
    rgba(var(--v-theme-surface), 0.5)
  );
}

.log-message-card--warning {
  border-color: rgb(var(--v-theme-warning));
}

.log-message-card--error {
  border-color: rgb(var(--v-theme-error));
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
