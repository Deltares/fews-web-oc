<template>
  <UiCard
    variant="outlined"
    class="tw:w-full"
    :class="[
      'new-log-card',
      { 'new-log-card--inline': props.inline },
      `new-log-card--${levelToColor(newLogLevel)}`,
    ]"
    @mouseup="handleClick"
    @focusin="handleFocusIn"
  >
    <UiCardActions
      v-if="showExpandedUi"
      class="tw:pt-0"
      :class="{ 'new-log-card__actions': isTouch }"
    >
      <UiSelect
        v-if="props.noteGroup || props.mode === 'edit'"
        v-model="logLevel"
        :items="logLevelItems"
        :aria-label="t('logDisplay.note.level')"
        :density="isTouch ? undefined : 'compact'"
        class="tw:[--ui-select-width:10rem]"
        :class="{ 'new-log-card__level': isTouch }"
      />
      <UiTooltip :text="routeButtonTooltip">
        <template #activator="{ props: tooltipProps }">
          <UiButton
            v-bind="tooltipProps"
            :aria-label="routeButtonTooltip"
            size="bar"
            class="new-log-card__button"
            :disabled="isPosting"
            @click="toggleCurrentRoute"
          >
            <UiIcon :name="routeButtonIcon" size="1.25em" />
          </UiButton>
        </template>
      </UiTooltip>
      <UiSpacer class="new-log-card__space" />
      <UiIconButton
        icon="mdi-close"
        size="bar"
        class="new-log-card__button"
        :disabled="isPosting"
        @click="discard"
        :label="t('common.close')"
      />
    </UiCardActions>
    <div
      class="tw:flex"
      :class="showExpandedUi ? 'tw:flex-col' : 'tw:flex-row'"
    >
      <UiTextarea
        v-model="text"
        :placeholder="
          props.mode === 'edit'
            ? t('logDisplay.note.edit')
            : (props.noteGroup?.note.messageTemplate?.message ??
              t('logDisplay.note.enter'))
        "
        :rows="1"
        :maxlength="maxLines * maxChars"
        :errors="isError ? [errorMessage] : []"
        auto-resize
        :style="{ 'max-height': Math.max(maxLines, 5) + 'lh' }"
        class="message-textarea"
        :class="showExpandedUi ? 'expanded' : 'collapsed'"
        @update:model-value="validateInput"
      />
      <UiAlert
        v-if="postErrorMessage"
        type="error"
        :title="postErrorMessage"
        class="tw:mt-1 tw:mb-1"
      />
      <div class="new-log-card__send tw:flex tw:items-center tw:mx-2">
        <span v-if="showExpandedUi" class="tw:text-(--ui-muted) tw:text-xs">
          {{
            t('logDisplay.note.length', {
              lines: lineCount,
              maxLines,
              characters: charCount,
              maxCharacters: maxChars,
            })
          }}
        </span>
        <UiSpacer />
        <UiButton
          variant="filled"
          size="bar"
          :disabled="!text.trim() || isError || isPosting"
          :loading="isPosting"
          @click="saveMessage"
        >
          {{ saveButtonLabel }}
        </UiButton>
      </div>
    </div>
  </UiCard>
</template>

<script setup lang="ts">
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import UiTextarea from '@/components/ui/field/UiTextarea.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import { UiSelect, type UiSelectValue } from '@/components/ui/select'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiCardActions from '@/components/ui/card/UiCardActions.vue'
import UiCard from '@/components/ui/card/UiCard.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import {
  createRouteToken,
  levelToColor,
  levelToIcon,
  levelToTitle,
  manualLogLevels,
  type ManualLogLevel,
} from '@/lib/log'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { configManager } from '@/services/application-config'
import { useDensity } from '@/services/useDensity'
import {
  ForecasterNoteRequest,
  LogDisplayLogs,
  PiWebserviceProvider,
  type ForecasterNoteGroup,
} from '@deltares/fews-pi-requests'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

type LogEditorMode = 'create' | 'edit'

type SavePayload = {
  text: string
  logLevel: ManualLogLevel
}

interface Props {
  noteGroup?: ForecasterNoteGroup
  mode?: LogEditorMode
  initialText?: string
  initialLogLevel?: ManualLogLevel
  saveButtonLabel?: string
  inline?: boolean
}
const props = withDefaults(defineProps<Props>(), {
  mode: 'create',
  initialText: '',
  initialLogLevel: 'INFO',
  inline: false,
})
const emit = defineEmits<{
  newNote: []
  save: [payload: SavePayload]
  discard: []
}>()

const maxLines = computed(() => props.noteGroup?.note.maxNumberOfLines ?? 0)
const maxChars = computed(
  () => props.noteGroup?.note.maxNumberOfCharactersInLine ?? 0,
)

const text = ref(props.initialText)
const newLogLevel = ref<ManualLogLevel>(props.initialLogLevel)

const { t } = useI18n()
const { isTouch } = useDensity()
const logLevelItems = computed(() =>
  manualLogLevels.map((level) => ({
    value: level,
    label: levelToTitle(level, t),
    icon: levelToIcon(level),
  })),
)
// The select allows no empty value: keep the current one instead
const logLevel = computed({
  get: () => newLogLevel.value,
  set: (value: UiSelectValue) => {
    if (typeof value === 'string') newLogLevel.value = value as ManualLogLevel
  },
})

const hasPostFailed = ref(false)
const postErrorMessage = computed(() =>
  hasPostFailed.value ? t('logDisplay.note.saveFailed') : undefined,
)
const isPosting = ref(false)
const isUiExpanded = ref(false)
const route = useRoute()
const currentRouteToken = computed(() => createRouteToken(route.fullPath))
const hasCurrentRouteToken = computed(() =>
  text.value.includes(currentRouteToken.value),
)
const routeButtonTooltip = computed(() =>
  hasCurrentRouteToken.value
    ? t('logDisplay.note.removeRoute')
    : t('logDisplay.note.insertRoute'),
)
const routeButtonIcon = computed(() =>
  hasCurrentRouteToken.value ? 'mdi-link-off' : 'mdi-link',
)

const lineCount = computed(() => text.value.split('\n').length)
const charCount = computed(() =>
  Math.max(...text.value.split('\n').map((l) => l.length), 0),
)

const isError = computed(
  () =>
    !!props.noteGroup &&
    (lineCount.value > maxLines.value || charCount.value > maxChars.value),
)
const errorMessage = computed(() => {
  if (!props.noteGroup) return ''
  if (lineCount.value > maxLines.value)
    return t('logDisplay.note.maxLines', maxLines.value)
  if (charCount.value > maxChars.value)
    return t('logDisplay.note.maxCharacters', { count: maxChars.value })
  return ''
})

function validateInput() {
  if (!props.noteGroup) return
  let lines = text.value.split('\n')
  if (lines.length > maxLines.value) lines = lines.slice(0, maxLines.value)
  lines = lines.map((line) => line.slice(0, maxChars.value))
  text.value = lines.join('\n')
}

function expandUi() {
  isUiExpanded.value = true
}

function toggleCurrentRoute() {
  const routeToken = currentRouteToken.value

  if (hasCurrentRouteToken.value) {
    text.value = text.value
      .split(routeToken)
      .join('')
      .replace(/ {2,}/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trimEnd()
    validateInput()
    return
  }

  const separator =
    text.value.length > 0 &&
    !text.value.endsWith(' ') &&
    !text.value.endsWith('\n')
      ? ' '
      : ''
  text.value = `${text.value}${separator}${routeToken}`
  validateInput()
}

function handleClick(event: MouseEvent) {
  expandUi()
}

function handleFocusIn(event: FocusEvent) {
  expandUi()
}

async function saveMessage() {
  if (props.mode === 'edit') {
    emit('save', {
      text: text.value,
      logLevel: newLogLevel.value as ManualLogLevel,
    })
    return
  }

  if (!props.noteGroup) return
  hasPostFailed.value = false
  isPosting.value = true
  const response = await postNewLogMessage(
    props.noteGroup.id,
    text.value,
    newLogLevel.value === 'CRITICAL' ? 'ERROR' : newLogLevel.value,
  )
  isPosting.value = false
  if (response.success) {
    text.value = ''
    newLogLevel.value = 'INFO'
    isUiExpanded.value = false
    emit('newNote')
  } else {
    hasPostFailed.value = true
  }
}

function discard() {
  text.value = props.mode === 'edit' ? props.initialText : ''
  newLogLevel.value = props.initialLogLevel
  hasPostFailed.value = false
  isUiExpanded.value = false
  const activeEl = document.activeElement
  if (activeEl instanceof HTMLElement) {
    activeEl.blur()
  }
  emit('discard')
}

const showExpandedUi = computed(
  () =>
    props.mode === 'edit' ||
    isUiExpanded.value ||
    !!text.value.trim() ||
    isPosting.value ||
    !!postErrorMessage.value,
)

const saveButtonLabel = computed(
  () => props.saveButtonLabel ?? t('logDisplay.note.send'),
)

async function postNewLogMessage(
  noteGroupId: string,
  logMessage: string,
  logLevel: LogDisplayLogs['level'],
) {
  const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  const provider = new PiWebserviceProvider(baseUrl, {
    transformRequestFn: createTransformRequestFn(),
  })
  const note: ForecasterNoteRequest = { noteGroupId, logMessage, logLevel }
  try {
    await provider.postForecasterNote(note)
    return { success: true }
  } catch (e) {
    console.error(`Failed to save new log message: ${e}`)
    return { success: false }
  }
}
</script>

<style scoped>
.new-log-card {
  container-type: inline-size;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
  -webkit-tap-highlight-color: transparent;
}

.new-log-card:not(.new-log-card--inline).new-log-card--info:focus-within {
  border-color: var(--ui-info);
  box-shadow: 0 0 0 1px var(--ui-info);
}

.new-log-card:not(.new-log-card--inline).new-log-card--warning:focus-within {
  border-color: var(--ui-warning);
  box-shadow: 0 0 0 1px var(--ui-warning);
}

.new-log-card:not(.new-log-card--inline).new-log-card--error:focus-within {
  border-color: var(--ui-error);
  box-shadow: 0 0 0 1px var(--ui-error);
}

/* Controls of 44px take no more room than small ones */
.new-log-card__button {
  margin: calc(
    (var(--ui-control-height-sm) - var(--ui-control-height-bar)) / 2
  );
}

.new-log-card__level {
  min-width: 0;
  margin-block: calc(
    (var(--ui-control-height-sm) - var(--ui-control-height-bar)) / 2
  );
}

/* One line, also in a narrow card, which cuts off what is above its first
   line: the level gets narrower */
.new-log-card__actions {
  flex-wrap: nowrap;
}

@container (width < 18rem) {
  .new-log-card__level :deep([data-slot='select-trigger']) {
    --ui-control-px: 0.5rem;
    --ui-control-gap: 0.25rem;
    --ui-font-size: 0.875rem;
  }

  /* The areas of the buttons beside it then just meet */
  .new-log-card__actions .new-log-card__space {
    margin-inline-start: calc(var(--ui-control-gap) / -2);
  }
}

/* The longest level is still whole in a panel of 240px */
@container (width < 15.25rem) {
  .new-log-card__level :deep([data-slot='select-trigger']) {
    --ui-control-px: 0.25rem;
    --ui-control-gap: 0.125rem;
    --ui-icon-size-sm: 1rem;
  }
}

/* A button of 44px takes the place of the margin: the row stays as high */
.new-log-card__send {
  margin-block: min(0.5rem, calc((3rem - var(--ui-control-height-bar)) / 2));
}

.message-textarea {
  flex: 1;
  overflow: auto;
}
</style>
