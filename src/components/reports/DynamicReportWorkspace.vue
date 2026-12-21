<template>
  <div class="tw:flex tw:flex-col tw:h-full tw:w-full">
    <Teleport :to="toolbarTarget ?? 'body'" :disabled="!toolbarTarget">
      <UiToolbar
        v-if="showToolbar && (html || $slots['toolbar-start'] || toolbarTarget)"
      >
        <UiButton
          v-if="html"
          variant="filled"
          :disabled="!canEdit"
          @click="editing ? (editing = false) : startEditing()"
        >
          {{
            t(
              editing
                ? 'dynamicReport.applyEditsReport'
                : 'dynamicReport.editReport',
            )
          }}
        </UiButton>
        <slot name="toolbar-start" />
        <UiTooltip
          v-if="html"
          :text="t('dynamicReport.unsavedReport')"
          toggleable
          ><template #activator="{ props: tooltipProps }"
            ><UiIconButton
              v-bind="tooltipProps"
              icon="mdi-information-outline"
              :tooltip="false"
              :label="t('dynamicReport.unsavedReport')" /></template
        ></UiTooltip>
        <div class="tw:flex-1" />
        <template v-if="editing">
          <UiButton
            prepend-icon="mdi-camera"
            @click="showScreenshotDialog = true"
          >
            {{ t('dynamicReport.addScreenshot') }}
          </UiButton>
        </template>
        <template v-if="showExport && html">
          <UiButton
            :disabled="!canEdit"
            prepend-icon="mdi-file-code-outline"
            @click="saveAsHtml"
          >
            {{ t('dynamicReport.saveHtml') }}
          </UiButton>
          <UiButton
            :disabled="!canEdit"
            prepend-icon="mdi-printer"
            @click="saveAsPdf"
          >
            {{ t('dynamicReport.savePdf') }}
          </UiButton>
        </template>
        <slot name="toolbar-end" />
        <UiIconButton
          v-if="toolbarTarget"
          icon="mdi-close"
          :label="t('dynamicReport.closeExport')"
          @click="emit('close-export')"
        />
      </UiToolbar>
    </Teleport>
    <div
      v-if="html"
      class="dynamic-report-editor-area tw:flex tw:flex-col tw:flex-1"
    >
      <div
        v-if="editing && reportContent?.editor"
        class="dynamic-report-formatting-toolbar tw:bg-(--ui-surface) tw:shadow-(--ui-shadow-raised) tw:rounded tw:p-1"
      >
        <BaseMenu :editor="reportContent.editor" />
      </div>
      <DynamicReportContent
        v-if="html"
        ref="reportContent"
        :html="displayHtml"
        :style-html="html"
        :initial-editor-html="editedHtml || undefined"
        :editable="editing"
        :node-css="timeSeriesValueInputCss"
        class="tw:flex-1"
        :class="{ 'dynamic-report-with-formatting': editing }"
        @update="onDocumentUpdate"
      >
        <template #node="{ node }">
          <TimeSeriesValueInput :node="node" @change="onEdit" />
        </template>
      </DynamicReportContent>
    </div>
    <UiAlert v-if="screenshotError" type="error">{{ screenshotError }}</UiAlert>
    <UiAlert v-if="printError" type="error">{{ printError }}</UiAlert>
    <slot v-if="!html" name="empty" />
    <NodeScreenshotDialog
      v-if="editing"
      v-model="showScreenshotDialog"
      :settings="settings"
      :initial-node-id="initialNodeId"
      @capture="onScreenshot"
    />
  </div>
</template>

<script setup lang="ts">
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { type DynamicReportEdit, getEditKey } from '@/lib/dynamic-report/nodes'
import { sanitizeDynamicReport } from '@/lib/dynamic-report/sanitize'
import { getDynamicReportFileName } from '@/lib/download/downloadDynamicReport'
import { clickDownloadBlob } from '@/lib/download/downloadFiles'
import { printDynamicReport } from '@/lib/dynamic-report/print'
import DynamicReportContent from './DynamicReportContent.vue'
import BaseMenu from './tiptap/BaseMenu.vue'
import TimeSeriesValueInput from './dynamic/TimeSeriesValueInput.vue'
import NodeScreenshotDialog from './dynamic/NodeScreenshotDialog.vue'
import timeSeriesValueInputCss from './dynamic/timeSeriesValueInput.css?inline'

interface Props {
  html: string
  displayId?: string
  locationId?: string
  time?: string
  initialNodeId?: string
  settings: ComponentSettings
  canEdit: boolean
  showExport?: boolean
  showToolbar?: boolean
  toolbarTarget?: HTMLElement
}

const props = withDefaults(defineProps<Props>(), { showToolbar: true })
const emit = defineEmits<{ 'close-export': [] }>()
const { t } = useI18n()
const edits = ref(new Map<string, DynamicReportEdit>())
const editing = ref(false)
const editedHtml = ref('')
const showScreenshotDialog = ref(false)
const screenshotError = ref('')
const printError = ref('')
const reportContent = ref<InstanceType<typeof DynamicReportContent>>()

watch(
  () => props.showToolbar,
  (visible) => {
    if (!visible) {
      editing.value = false
      showScreenshotDialog.value = false
    }
  },
)

function buildReportHtml(): string {
  if (!editedHtml.value) return props.html
  const document = new DOMParser().parseFromString(props.html, 'text/html')
  const sanitizedHtml = sanitizeDynamicReport(editedHtml.value)
  if (sanitizedHtml) {
    document.body.replaceChildren(sanitizedHtml.fragment)
  }
  return document.documentElement.outerHTML
}

const displayHtml = computed(() =>
  !props.showToolbar || editing.value ? props.html : buildReportHtml(),
)

let reportVersion = 0
watch(
  [
    () => props.html,
    () => props.displayId,
    () => props.locationId,
    () => props.time,
  ],
  () => {
    reportVersion++
    edits.value.clear()
    editedHtml.value = ''
    editing.value = false
    showScreenshotDialog.value = false
    screenshotError.value = ''
    printError.value = ''
  },
  { flush: 'sync' },
)

function startEditing() {
  const content = document.createElement('div')
  const sanitizedHtml = sanitizeDynamicReport(editedHtml.value)
  if (sanitizedHtml) {
    content.appendChild(sanitizedHtml.fragment)
  }
  content
    .querySelectorAll<HTMLElement>('[data-input-type]')
    .forEach((element) => {
      const { timeSeriesIndex, time } = element.dataset
      if (!timeSeriesIndex || !time) return
      const edit = edits.value.get(getEditKey({ timeSeriesIndex, time }))
      if (edit) element.textContent = edit.value
    })
  editedHtml.value = content.innerHTML
  editing.value = true
}

function onDocumentUpdate(html: string) {
  if (!editing.value) return
  editedHtml.value = html
  edits.value.clear()
  const content = document.createElement('div')
  const sanitizedHtml = sanitizeDynamicReport(editedHtml.value)
  if (sanitizedHtml) {
    content.appendChild(sanitizedHtml.fragment)
  }
  content
    .querySelectorAll<HTMLElement>('[data-input-type]')
    .forEach((element) => {
      const { timeSeriesIndex, time } = element.dataset
      if (!timeSeriesIndex || !time) return
      const edit = {
        timeSeriesIndex,
        time,
        value: element.textContent?.trim() ?? '',
      }
      edits.value.set(getEditKey(edit), edit)
    })
}

async function onScreenshot(image: Blob, label: string, caption?: string) {
  const version = reportVersion
  screenshotError.value = ''
  try {
    if (!reportContent.value) throw new Error('The report editor is not ready')
    await reportContent.value.insertScreenshot(image, label, caption)
  } catch (cause) {
    console.error('Failed to insert screenshot into dynamic report', cause)
    if (version === reportVersion) {
      screenshotError.value = t('dynamicReport.screenshotInsertFailed')
    }
  }
}

function onEdit(edit: DynamicReportEdit) {
  edits.value.set(getEditKey(edit), edit)
}

function saveAsHtml() {
  const fileName = `${getDynamicReportFileName(props)}.html`
  clickDownloadBlob(
    new Blob([buildReportHtml()], { type: 'text/html' }),
    fileName,
  )
}

async function saveAsPdf() {
  const version = reportVersion
  printError.value = ''
  try {
    await printDynamicReport(buildReportHtml(), getDynamicReportFileName(props))
  } catch (cause) {
    console.error('Failed to print dynamic report', cause)
    if (version === reportVersion) {
      printError.value = t('dynamicReport.printFailed')
    }
  }
}
</script>

<style scoped>
.dynamic-report-editor-area {
  position: relative;
  min-height: 0;
}

.dynamic-report-formatting-toolbar {
  position: absolute;
  top: 8px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 1;
  max-width: calc(100% - 16px);
  overflow-x: auto;
  white-space: nowrap;
}

.dynamic-report-root.dynamic-report-with-formatting {
  padding-top: 64px;
}
</style>
