<template>
  <div class="tw:flex tw:size-full tw:flex-col tw:overflow-y-hidden">
    <WhatIfRuns
      v-if="!hideRuns"
      class="tw:w-full tw:max-w-200 tw:shrink-0"
      @emptied="form?.focus()"
    />
    <form
      ref="form"
      tabindex="-1"
      class="tw:outline-none tw:flex tw:w-full tw:max-w-200 tw:flex-col tw:overflow-y-auto tw:gap-4 tw:p-4"
      @submit.prevent
    >
      <div v-if="whatIfTemplates.length === 1">
        {{ whatIfTemplates[0].name }}
      </div>
      <div v-else class="tw:shrink-0">
        <UiSelect
          :label="t('whatIfForm.selectTemplate')"
          :model-value="selectedWhatIfTemplate?.id ?? null"
          :items="
            whatIfTemplates.map((item) => ({
              value: item.id,
              label: item.name,
            }))
          "
          @update:model-value="
            selectedWhatIfTemplate = whatIfTemplates.find(
              (item) => item.id === $event,
            )
          "
        />
        <UiProgressLinear
          v-if="availableWhatIfTemplatesStore.isLoading"
          :label="t('whatIfForm.loadingTemplates')"
        />
      </div>
      <WhatIfScenarioSelect
        v-if="!hideScenarioSelect"
        v-model="selectedWhatIfScenario"
        :whatIfTemplateId="selectedWhatIfTemplate?.id"
        :temporaryWhatIfScenarioName
      />
      <template v-if="doShowConfiguration">
        <UiCard tag="section" variant="outlined" class="tw:shrink-0 tw:p-4">
          <div class="tw:mb-2">
            {{ configurationTitle ?? t('whatIfForm.configuration') }}
          </div>
          <div v-if="isBoundingBoxInForm" class="tw:flex tw:items-end tw:gap-2">
            <UiTextField
              class="tw:grow tw:min-w-0"
              :model-value="boundingBoxString"
              readonly
              :label="t('download.boundingBox')"
            />
            <UiIconButton
              icon="mdi-selection-drag"
              variant="tonal"
              :label="t('whatIfForm.drawBoundingBox')"
              :active="workflowsStore.isDrawingBoundingBox"
              :aria-pressed="workflowsStore.isDrawingBoundingBox"
              @click="
                workflowsStore.isDrawingBoundingBox =
                  !workflowsStore.isDrawingBoundingBox
              "
            />
          </div>
          <div v-if="isCoordinateInForm" class="tw:flex tw:items-end tw:gap-2">
            <UiTextField
              class="tw:grow tw:min-w-0"
              :model-value="coordinateString"
              readonly
              :label="t('whatIfForm.coordinate')"
            />
            <UiIconButton
              icon="mdi-map-marker-radius"
              variant="tonal"
              :label="t('whatIfForm.selectCoordinate')"
              :active="workflowsStore.isSelectingCoordinate"
              :aria-pressed="workflowsStore.isSelectingCoordinate"
              @click="
                workflowsStore.isSelectingCoordinate =
                  !workflowsStore.isSelectingCoordinate
              "
            />
          </div>
          <json-forms
            :schema="jsonSchema"
            :uischema="uiSchema"
            :data="selectedProperties"
            :renderers="uiRenderers"
            :ajv="ajv"
            validation-mode="NoValidation"
            :config="uiJsonFormsConfig"
            @change="onPropertiesChange"
            :additional-errors="additionalErrors"
          />
        </UiCard>
        <WhatIfTimeZeroSelect
          v-model="timeZero"
          :workflowId="selectedWorkflow?.id"
          :hidden="hideTimeZeroSelect || hideT0Property"
        />
        <div v-if="!hideDescription">
          <UiTextarea
            v-model="description"
            :label="t('whatIfForm.runDescription')"
            :rows="2"
            :hint="t('whatIfRuns.descriptionHint')"
          />
        </div>
      </template>
      <div class="tw:flex tw:flex-col tw:gap-1">
        <ExpectedWorkflowRuntime :workflow="selectedWorkflow" />
        <AvailableWorkflowServers :workflow="selectedWorkflow" />
      </div>
    </form>
    <div
      class="tw:relative tw:my-2 tw:mx-4 tw:flex tw:shrink-0 tw:flex-wrap tw:items-center tw:gap-x-3 tw:gap-y-1"
      @keydown.capture="ignoreHeldKey"
    >
      <UiButton
        variant="filled"
        class="tw:grow"
        :disabled="!canSubmit || isSent"
        :focusable-when-disabled="isSent"
        @click="submit"
        :loading="isPosting"
      >
        {{ t('whatIfForm.submit') }}
      </UiButton>
      <!-- Always there, so a screen reader tells what comes in it -->
      <output
        class="tw:text-sm tw:text-muted"
        :class="{ 'tw:absolute': !isSent }"
      >
        <template v-if="isSent">{{ t('whatIfRuns.sent') }}{{ ' ' }}</template>
        <UiButton
          v-if="isSent"
          size="sm"
          variant="tonal"
          :disabled="!canSubmit || isSending"
          focusable-when-disabled
          @click="runAgain"
        >
          {{ t('whatIfRuns.runAgain') }}
        </UiButton>
      </output>
    </div>
  </div>
</template>
<script setup lang="ts">
import UiCard from '@/components/ui/card/UiCard.vue'
import UiTextarea from '@/components/ui/field/UiTextarea.vue'
import UiTextField from '@/components/ui/field/UiTextField.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiProgressLinear from '@/components/ui/progress/UiProgressLinear.vue'
import UiSelect from '@/components/ui/select/UiSelect.vue'
import WhatIfRuns from './WhatIfRuns.vue'
import WhatIfScenarioSelect from './WhatIfScenarioSelect.vue'
import WhatIfTimeZeroSelect from './WhatIfTimeZeroSelect.vue'

import { computed, provide, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ErrorObject } from 'ajv'

import { JsonForms } from '@jsonforms/vue'
import {
  createJsonFormsAjv,
  uiJsonFormsConfig,
  uiRenderers,
} from '@/components/ui/jsonforms'
import ExpectedWorkflowRuntime from './ExpectedWorkflowRuntime.vue'
import AvailableWorkflowServers from './AvailableWorkflowServers.vue'
import type {
  PostWhatIfScenarioFilter,
  RunTaskFilter,
  WhatIfScenarioDescriptor,
  WhatIfTemplate,
} from '@deltares/fews-pi-requests'
import {
  convertPropertiesToFewsPi,
  getErrorsForProperties,
  getJsonDataFromProperties,
  ScenarioData,
} from '@/lib/whatif'
import { postWhatIfScenario } from '@/lib/whatif/fetch'
import type { WorkflowItem } from '@/lib/workflows'
import { refreshTaskRuns } from '@/services/useTasksRuns'
import { useAvailableWhatIfTemplatesStore } from '@/stores/availableWhatIfTemplates'
import { useAlertsStore } from '@/stores/alerts'
import { useWorkflowsStore, WorkflowType } from '@/stores/workflows'
import { useWorkflowBoundingBox } from '@/services/useWorkflowBoundingBox'
import { useWhatIfTemplateSchemas } from '@/services/useWhatIfTemplateSchemas'
import { useWhatIfRunsStore } from '@/stores/whatIfRuns'
import { toHumanReadableTime } from '@/lib/date'
import { systemTimeAuthority } from '@/services/system-time'

interface Props {
  workflows: WorkflowItem[]
  configurationTitle?: string
  hideScenarioSelect?: boolean
  hideTimeZeroSelect?: boolean
  hideDescription?: boolean
  /** For a display that shows its runs in another way */
  hideRuns?: boolean
}
const props = withDefaults(defineProps<Props>(), {
  configurationTitle: undefined,
})

interface Emits {
  postTask: [taskId: string | undefined]
}
const emit = defineEmits<Emits>()

const availableWhatIfTemplatesStore = useAvailableWhatIfTemplatesStore()
const alertStore = useAlertsStore()
const workflowsStore = useWorkflowsStore()
const whatIfRuns = useWhatIfRunsStore()
const { t } = useI18n()

const selectedWhatIfTemplate = ref<WhatIfTemplate>()
const selectedWhatIfScenario = ref<WhatIfScenarioDescriptor>()
const selectedProperties = ref<ScenarioData>({})

watch(selectedWhatIfTemplate, () => (selectedWhatIfScenario.value = undefined))

const additionalErrors = ref<ErrorObject[]>([])
const ajv = createJsonFormsAjv()

const isPosting = ref<boolean>(false)
const form = useTemplateRef('form')

const temporaryWhatIfScenarioName = 'Temporary'

const timeZero = ref<string>()

// Reference time for computing relative periods.
const referenceTime = computed<Date>(() => {
  const parsed = new Date(timeZero.value ?? Number.NaN)
  return Number.isNaN(parsed.getTime()) ? systemTimeAuthority.now() : parsed
})
provide('whatIfReferenceTime', referenceTime)

const description = ref<string>()

const selectedWorkflow = computed<WorkflowItem | undefined>(() => {
  const selectedWhatIfTemplateId = selectedWhatIfTemplate.value?.id
  return selectedWhatIfTemplateId === undefined
    ? undefined
    : props.workflows.find(
        (wf) => wf.whatIfTemplateId === selectedWhatIfTemplateId,
      )
})

const whatIfTemplates = computed(() =>
  props.workflows
    .map((wf) => wf.whatIfTemplateId)
    .map(availableWhatIfTemplatesStore.byId)
    .filter((wt) => wt !== undefined),
)
watch(
  whatIfTemplates,
  (templates) => {
    selectedWhatIfTemplate.value = templates[0]
  },
  { immediate: true },
)

const { jsonSchema, uiSchema } = useWhatIfTemplateSchemas(
  selectedWhatIfTemplate,
)
// NOTE: we update the default properties when the JSON schema is updated, but
//       obtain these default values from the what-if-template and (optionally)
//       scenario. That may seem surprising.
//       The properties set by the JSON-forms component depend on the JSON
//       schema. The JSON schema is an async reference, which gets updated when
//       the selected what-if template ID updates, so it will arrive later than
//       the what-if template update. If we update the properties before the
//       schema updates, values from the previously selected JSON schema will be
//       inserted by JSON-forms. Hence, we wait for the schema to be up to date,
//       and only then update the default properties.
watch(jsonSchema, () => {
  selectedProperties.value = getJsonDataFromProperties(
    selectedWhatIfTemplate.value?.properties ?? [],
    selectedWhatIfScenario.value?.properties ?? [],
  )
})

const hideT0Property = computed(() => {
  return (
    selectedWhatIfTemplate.value?.properties?.some(
      (p) =>
        p.id === 'hideT0' && p.type === 'boolean' && p.defaultValue === true,
    ) ?? false
  )
})

const {
  getProcessDataFilter,
  boundingBoxString,
  coordinateString,
  isBoundingBoxInForm,
  isCoordinateInForm,
} = useWorkflowBoundingBox(selectedProperties)

const doShowConfiguration = computed<boolean>(
  () => selectedWorkflow.value !== undefined,
)

const hasAllRequiredProperties = computed<boolean>(() => {
  if (!jsonSchema.value) return false

  const requiredProperties = jsonSchema.value.required ?? []
  return requiredProperties.every(
    (property) => property in selectedProperties.value,
  )
})

const canSubmit = computed<boolean>(() => {
  const hasSelectedWorkflow = selectedWorkflow.value !== undefined
  const hasAllProperties = hasAllRequiredProperties.value
  const hasNoErrors = additionalErrors.value.length === 0
  // Empty after a failed request or an invalid date.
  const validTimeZero = !!timeZero.value
  return hasSelectedWorkflow && hasAllProperties && hasNoErrors && validTimeZero
})

function onPropertiesChange(event: { data: ScenarioData }): void {
  const updatedProperties = event.data
  if (!updatedProperties) return
  selectedProperties.value = updatedProperties
}

watch(
  [selectedProperties, referenceTime],
  ([newProperties, newReferenceTime]) => {
    additionalErrors.value = getErrorsForProperties(
      newProperties,
      jsonSchema.value,
      newReferenceTime,
    )
  },
)

const isProcessDataTask = computed<boolean>(
  () =>
    selectedWhatIfTemplate.value?.properties?.some(
      (p) =>
        p.id === 'GET_PROCESS_DATA' &&
        p.type === 'string' &&
        p.defaultValue === 'true',
    ) ?? false,
)

/**
 * What is computed. The description is not part of it: the same values with
 * another description give the same result.
 */
const sentValues = computed(() =>
  JSON.stringify([
    selectedWorkflow.value?.id,
    selectedWhatIfTemplate.value?.id,
    timeZero.value,
    Object.entries(selectedProperties.value).toSorted(([a], [b]) =>
      a.localeCompare(b),
    ),
  ]),
)
/** Also when a form that was closed since is still sending the same */
const isSending = computed(
  () =>
    isPosting.value ||
    (!isProcessDataTask.value && whatIfRuns.isSending(sentValues.value)),
)
const isSent = computed(
  () =>
    !isProcessDataTask.value &&
    (whatIfRuns.isSent(sentValues.value) ||
      (isSending.value && !isPosting.value)),
)

const PAUSE_MS = 1000
/** Of the last press, or of the last answer when that came later */
let lastEvent = -Infinity
watch(
  isSending,
  () => (lastEvent = performance.now()),
  // Before the answer changes the buttons
  { flush: 'sync' },
)

/**
 * Whether a press is meant for what is on the button now, and not one of a
 * double click or an impatient one just after the answer.
 */
function isIntended(): boolean {
  const pause = performance.now() - lastEvent
  lastEvent = performance.now()
  return pause >= PAUSE_MS
}

/** A key that is held down is one press, however many runs it could start */
function ignoreHeldKey(event: KeyboardEvent): void {
  if (!event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return
  event.preventDefault()
  event.stopPropagation()
}

function runAgain(): Promise<void> | undefined {
  if (isIntended()) return postScenario()
}

function submit(): Promise<void> | undefined {
  if (isIntended() && !isSent.value) return postScenario()
}

async function postScenario() {
  if (isPosting.value) return
  if (!selectedWorkflow.value) {
    showErrorMessage(t('whatIfForm.noWorkflow'))
    return
  }
  if (!selectedWhatIfTemplate.value) {
    showErrorMessage(t('whatIfForm.noTemplate'))
    return
  }

  let request: CapturedRequest
  try {
    request = captureRequest(
      selectedWorkflow.value,
      selectedWhatIfTemplate.value,
    )
  } catch (error) {
    showError(error)
    return
  }

  const { isDownload, values } = request
  isPosting.value = true
  if (!isDownload) whatIfRuns.startSending(values)
  try {
    const scenarioId = await submitWhatIfScenario(request.scenarioFilter)
    if (scenarioId === null) return
    if (isDownload) await download(request)
    else await startRun(request, scenarioId)
  } catch (error) {
    showError(error)
  } finally {
    isPosting.value = false
    whatIfRuns.endSending(values)
  }
}

/**
 * Everything that is sent, at the moment of the press. The form can change
 * while the requests wait for an answer, so they read nothing from it.
 */
function captureRequest(workflow: WorkflowItem, template: WhatIfTemplate) {
  const isDownload = isProcessDataTask.value
  const { startTime, endTime } = workflowsStore
  const scenarioFilter: PostWhatIfScenarioFilter = {
    whatIfTemplateId: template.id,
    name: temporaryWhatIfScenarioName,
    properties: convertPropertiesToFewsPi(
      selectedProperties.value,
      template.properties,
    ),
  }
  const runTaskFilter: Omit<RunTaskFilter, 'scenarioId'> = {
    workflowId: workflow.id,
    timeZero: timeZero.value,
    description: description.value,
    userId: '',
  }
  return {
    isDownload,
    values: sentValues.value,
    scenarioFilter,
    runTaskFilter,
    processDataFilter: isDownload
      ? getProcessDataFilter(workflow.id)
      : undefined,
    downloadOptions: {
      fileName: selectedProperties.value['FILE_NAME'] as string,
      period: { startTime, endTime },
    },
    run: {
      name: getRunName(template),
      workflowId: workflow.id,
      timeZeroTimestamp: Date.parse(timeZero.value ?? ''),
      isHidden: props.hideRuns,
    },
  }
}
type CapturedRequest = ReturnType<typeof captureRequest>

async function download({
  processDataFilter,
  downloadOptions,
}: CapturedRequest): Promise<void> {
  if (!processDataFilter) return
  await workflowsStore.startWorkflow(
    WorkflowType.ProcessData,
    processDataFilter,
    downloadOptions,
  )
  emit('postTask', undefined)
  showSuccessMessage(t('whatIfForm.downloadCompleted'))
}

async function startRun(
  { runTaskFilter, run, values }: CapturedRequest,
  scenarioId: string,
): Promise<void> {
  // The result is a taskId (note: not a taskRunId!)
  let taskId: string | undefined
  try {
    taskId = await workflowsStore.startWorkflow(WorkflowType.RunTask, {
      ...runTaskFilter,
      scenarioId,
    })
  } catch (error) {
    if (isRefused(error)) throw error
    console.error(error)
    showErrorMessage(t('whatIfRuns.lostAnswer', { name: run.name }))
    return
  }
  emit('postTask', taskId)
  whatIfRuns.setSent(values, taskId)
  if (taskId) whatIfRuns.add({ ...run, taskId })
  showStartMessage(t('whatIfForm.submitted'))
  setTimeout(() => refreshTaskRuns(), 1500)
}

/**
 * Whether the server clearly did not do it. Without an answer, or after an
 * error of the server or a proxy, it can have been done.
 */
function isRefused(error: unknown): boolean {
  // The request library passes the response as the cause
  const cause = error instanceof Error ? error.cause : undefined
  if (!(cause instanceof Response)) return false
  const isTimeout = cause.status === 408
  return cause.status >= 400 && cause.status < 500 && !isTimeout
}

async function submitWhatIfScenario(
  filter: PostWhatIfScenarioFilter,
): Promise<string | null> {
  const scenarioResult = await postWhatIfScenario(filter)
  if (scenarioResult.status === 'error') {
    showErrorMessage(scenarioResult.error)
    return null
  }
  return scenarioResult.data.id
}

/** The description, or else the name of the template and the time */
function getRunName(template: WhatIfTemplate): string {
  const now = toHumanReadableTime(systemTimeAuthority.now())
  return description.value?.trim() || `${template.name} ${now}`
}

function showMessage(message: string, type: 'error' | 'success'): void {
  alertStore.addAlert({ type, message })
}

function showError(error: unknown): void {
  if (typeof error === 'string') showErrorMessage(error)
  else if (error instanceof Error) showErrorMessage(error.message)
}

function showErrorMessage(message: string) {
  showMessage(message, 'error')
}

function showStartMessage(message: string) {
  showMessage(message, 'success')
}

function showSuccessMessage(message: string) {
  showMessage(message, 'success')
}
</script>
