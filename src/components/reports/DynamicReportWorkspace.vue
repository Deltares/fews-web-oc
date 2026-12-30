<template>
  <div class="tw:flex tw:flex-col tw:h-full tw:w-full">
    <Teleport :to="toolbarTarget ?? 'body'" :disabled="!toolbarTarget">
      <!-- A report with edits always has its toolbar, which says so -->
      <UiToolbar
        v-if="
          hasEdits ||
          isBehind ||
          (showToolbar &&
            (report.html || $slots['toolbar-start'] || toolbarTarget))
        "
        ref="toolbar"
        class="tw:flex-wrap"
      >
        <PanelRowPart
          v-if="report.html"
          part="edit"
          :entries="[
            {
              id: 'edit',
              name: editLabel,
              icon: isEditing ? 'mdi-check' : 'mdi-pencil',
              disabled: !isEditing && !isUsable,
              action: toggleEditing,
            },
          ]"
          :stays="isEditing"
        >
          <UiButton
            ref="editButton"
            :variant="isEditing || !isInDashboard ? 'filled' : 'text'"
            :disabled="!isEditing && !isUsable"
            @click="toggleEditing"
          >
            {{ editLabel }}
          </UiButton>
        </PanelRowPart>
        <template v-if="hasEdits || isBehind">
          <PanelRowPart
            v-if="hasEdits"
            part="edit"
            :entries="[
              {
                id: 'discard',
                name: t('dynamicReport.discardChanges'),
                icon: 'mdi-undo',
                action: () => (isDiscardDialogOpen = true),
              },
            ]"
          >
            <UiButton @click="isDiscardDialogOpen = true">
              {{ t('dynamicReport.discardChanges') }}
            </UiButton>
          </PanelRowPart>
          <span
            v-if="!isStateBelow"
            class="tw:inline-flex tw:min-w-0 tw:items-center tw:gap-1 tw:rounded-control tw:bg-(--ui-active) tw:px-2 tw:py-1"
            :class="{ 'tw:order-last tw:basis-full': isNarrow }"
            data-testid="report-edit-state"
          >
            <UiIcon name="mdi-pencil" size="sm" />
            <span class="tw:min-w-0">{{ editState }}</span>
          </span>
          <UiIconButton
            v-if="isBehind && isNoticeClosed"
            ref="noticeButton"
            icon="mdi-clock-alert-outline"
            :label="t('dynamicReport.showDisplayMoved')"
            @click="isNoticeClosed = false"
          />
        </template>
        <!-- showsReportTime: the toolbar says for which time the report is -->
        <slot name="toolbar-start" :shows-report-time="hasEdits || isBehind" />
        <PanelRowPart
          v-if="report.html"
          part="info"
          :entries="[
            {
              id: 'info',
              name: t('dynamicReport.unsavedReport'),
              icon: 'mdi-information-outline',
            },
          ]"
        >
          <UiTooltip :text="t('dynamicReport.unsavedReport')" toggleable
            ><template #activator="{ props: tooltipProps }"
              ><UiIconButton
                v-bind="tooltipProps"
                icon="mdi-information-outline"
                :tooltip="false"
                :label="t('dynamicReport.unsavedReport')" /></template
          ></UiTooltip>
        </PanelRowPart>
        <div v-if="panel" class="tw:ms-auto" aria-hidden="true" />
        <div
          :class="
            panel
              ? 'tw:contents'
              : 'tw:ms-auto tw:flex tw:flex-wrap tw:items-center'
          "
        >
          <PanelRowPart
            v-if="isEditing"
            part="view"
            :entries="[
              {
                id: 'screenshot',
                name: t('dynamicReport.addScreenshot'),
                icon: 'mdi-camera',
                action: () => (showScreenshotDialog = true),
              },
            ]"
          >
            <UiIconButton
              v-if="isNarrow"
              :data-control="screenshotControl"
              icon="mdi-camera"
              :label="t('dynamicReport.addScreenshot')"
              @click="showScreenshotDialog = true"
            />
            <UiButton
              v-else
              :data-control="screenshotControl"
              prepend-icon="mdi-camera"
              @click="showScreenshotDialog = true"
            >
              {{ t('dynamicReport.addScreenshot') }}
            </UiButton>
          </PanelRowPart>
          <OriginalPaperButton
            v-if="isDimmable && report.html"
            :compact="toolbarWidth < WIDE_WIDTH_PX"
          />
          <PanelRowPart
            v-if="showExport && report.html"
            part="export"
            :entries="[
              {
                id: 'html',
                name: t('dynamicReport.saveHtml'),
                icon: 'mdi-file-code-outline',
                disabled: !isUsable,
                action: saveAsHtml,
              },
              {
                id: 'pdf',
                name: t('dynamicReport.savePdf'),
                icon: 'mdi-printer',
                disabled: !isUsable,
                action: () => void saveAsPdf(),
              },
            ]"
          >
            <UiMenu>
              <MenuTrigger :disabled="!isUsable">
                <template #render="{ props: triggerProps }">
                  <UiIconButton
                    v-bind="triggerProps"
                    icon="mdi-dots-horizontal"
                    :label="t('dynamicReport.export')"
                  />
                </template>
              </MenuTrigger>
              <UiMenuContent>
                <UiMenuItem @select="saveAsHtml">
                  <UiIcon name="mdi-file-code-outline" />
                  {{ t('dynamicReport.saveHtml') }}
                </UiMenuItem>
                <!-- No promise: the menu would stay open until the page is ready -->
                <UiMenuItem @select="() => void saveAsPdf()">
                  <UiIcon name="mdi-printer" />
                  {{ t('dynamicReport.savePdf') }}
                </UiMenuItem>
              </UiMenuContent>
            </UiMenu>
          </PanelRowPart>
          <slot name="toolbar-end" />
          <UiIconButton
            v-if="toolbarTarget"
            icon="mdi-close"
            :label="t('dynamicReport.closeExport')"
            @click="emit('close-export')"
          />
        </div>
      </UiToolbar>
    </Teleport>
    <!-- In a narrow dashboard panel, whose toolbar has one row -->
    <div
      v-if="isStateBelow && (hasEdits || isBehind)"
      class="tw:flex tw:items-center tw:gap-1 tw:bg-(--ui-active) tw:px-2 tw:py-1"
      data-testid="report-edit-state"
    >
      <UiIcon name="mdi-pencil" size="sm" />
      <span class="tw:min-w-0">{{ editState }}</span>
    </div>
    <ReportNotice
      :show="isBehind && !isNoticeClosed"
      icon="mdi-clock-alert-outline"
      :text="displayMovedText"
    >
      <template #actions>
        <UiButton variant="outlined" @click="keepEdits">
          {{ t(hasEdits ? 'dynamicReport.keepEdits' : 'common.close') }}
        </UiButton>
        <UiButton @click="discardEdits">
          {{
            t(
              hasEdits
                ? 'dynamicReport.discardAndUpdate'
                : 'dynamicReport.updateReport',
            )
          }}
        </UiButton>
      </template>
    </ReportNotice>
    <ReportNotice
      :show="!!report.html && isStyleMissing"
      icon="mdi-alert-outline"
      :text="t('dynamicReport.styleSheetFailed')"
    />
    <div
      v-if="report.html"
      class="dynamic-report-editor-area tw:flex tw:flex-col tw:flex-1"
    >
      <div
        v-if="isEditing && reportContent?.editor"
        ref="formattingToolbar"
        class="dynamic-report-formatting-toolbar tw:bg-(--ui-surface) tw:shadow-(--ui-shadow-raised) tw:rounded tw:p-1"
      >
        <BaseMenu :editor="reportContent.editor" />
      </div>
      <DynamicReportContent
        ref="reportContent"
        :key="contentKey"
        :html="shownHtml"
        :style-html="report.html"
        :initial-editor-html="editedBody"
        :editable="isEditing"
        :node-css="timeSeriesValueInputCss"
        class="tw:flex-1 tw:min-h-0"
        :style="isEditing ? { paddingTop: `${formattingSpace}px` } : undefined"
        @update="setBody"
        @dimmable="isDimmable = $event"
        @styles-loaded="(failedCount) => (isStyleMissing = failedCount > 0)"
      >
        <template #node="{ node }">
          <TimeSeriesValueInput
            :node="node"
            @change="setValue"
            @enter="setValueFocused(true)"
            @leave="setValueFocused(false)"
          />
        </template>
      </DynamicReportContent>
    </div>
    <UiAlert v-if="screenshotError" type="error">{{ screenshotError }}</UiAlert>
    <UiAlert v-if="printError" type="error">{{ printError }}</UiAlert>
    <slot v-if="!report.html" name="empty" />
    <NodeScreenshotDialog
      v-if="isEditing"
      v-model="showScreenshotDialog"
      :settings="settings"
      :initial-node-id="initialNodeId"
      :report-time="report.time"
      @capture="onScreenshot"
    />
    <UnsavedChangesGuard
      ref="guard"
      :when="hasEdits"
      guard-leave
      @confirm="isLeaveDialogOpen = true"
    />
    <ConfirmModal
      v-model="isLeaveDialogOpen"
      :title="t('common.unsavedChanges')"
      :message="t('common.unsavedChangesExitWarning')"
      @confirm="leave"
      @cancel="guard?.cancelNavigation()"
    />
    <ConfirmModal
      v-model="isDiscardDialogOpen"
      :title="t('dynamicReport.discardTitle')"
      :message="t('dynamicReport.discardWarning')"
      :confirm-text="t('dynamicReport.discardChanges')"
      @confirm="discardEdits"
    />
  </div>
</template>

<script setup lang="ts">
import PanelRowPart from '@/components/dashboard/PanelRowPart.vue'
import OriginalPaperButton from '@/components/general/OriginalPaperButton.vue'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { UiMenu, UiMenuContent, UiMenuItem } from '@/components/ui/menu'
import { MenuTrigger } from '@ui-sdk/vue/menu'
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { useElementSize } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import type { ComponentSettings } from '@/lib/topology/componentSettings'
import { formatDisplayDate } from '@/lib/date/formatDisplayDate'
import { getDynamicReportFileName } from '@/lib/download/downloadDynamicReport'
import { clickDownloadBlob } from '@/lib/download/downloadFiles'
import { printDynamicReport } from '@/lib/dynamic-report/print'
import { useDashboardPanel } from '@/services/useDashboardPanel'
import { providePanelRow } from '@/services/usePanelRow'
import { useSelectedDate } from '@/services/useSelectedDate'
import { discardUnsavedWork, useUnsavedWork } from '@/services/useUnsavedWork'
import ConfirmModal from './ConfirmModal.vue'
import DynamicReportContent from './DynamicReportContent.vue'
import ReportNotice from './ReportNotice.vue'
import UnsavedChangesGuard from './UnsavedChangesGuard.vue'
import BaseMenu from './tiptap/BaseMenu.vue'
import TimeSeriesValueInput from './dynamic/TimeSeriesValueInput.vue'
import NodeScreenshotDialog from './dynamic/NodeScreenshotDialog.vue'
import timeSeriesValueInputCss from './dynamic/timeSeriesValueInput.css?inline'
import { useReportEdits, type ReportVersion } from './dynamic/useReportEdits'

interface Props {
  html: string
  displayId?: string
  locationId?: string
  /** Shown to the user instead of the id */
  locationName?: string
  time?: string
  initialNodeId?: string
  settings: ComponentSettings
  /** The report is loaded for this time and location */
  canEdit: boolean
  showExport?: boolean
  showToolbar?: boolean
  toolbarTarget?: HTMLElement
}

// Below this width of the toolbar, the screenshot button is only an icon
const NARROW_WIDTH_PX = 560
// From this width there is also room for the text of the paper button
const WIDE_WIDTH_PX = 900

const props = withDefaults(defineProps<Props>(), { showToolbar: true })
const emit = defineEmits<{ 'close-export': [] }>()
const { t } = useI18n()

const {
  report,
  shownHtml,
  contentKey,
  editedBody,
  isEditing,
  hasEdits,
  isBehind,
  isNoticeClosed,
  setBody,
  setValue,
  startEditing,
  stopEditing,
  setValueFocused,
  discard,
  getHtml,
} = useReportEdits(
  () => ({
    html: props.html,
    displayId: props.displayId,
    locationId: props.locationId,
    locationName: props.locationName,
    time: props.time,
  }),
  () => props.canEdit,
)
useUnsavedWork(() => hasEdits.value, discard)
// A report with edits can be used while the display loads another one
const isUsable = computed(() => props.canEdit || hasEdits.value)

const showScreenshotDialog = ref(false)
const screenshotError = ref('')
const printError = ref('')
const isStyleMissing = ref(false)
const isDimmable = ref(false)
const isDiscardDialogOpen = ref(false)
const isLeaveDialogOpen = ref(false)

const reportContent = useTemplateRef('reportContent')
const guard = useTemplateRef('guard')
const editButton = useTemplateRef('editButton')
const noticeButton = useTemplateRef('noticeButton')

const toolbar = useTemplateRef('toolbar')
const panel = useDashboardPanel()
providePanelRow(toolbar)
const { width: toolbarWidth } = useElementSize(toolbar)
const isNarrow = computed(
  () => toolbarWidth.value > 0 && toolbarWidth.value < NARROW_WIDTH_PX,
)
const isStateBelow = computed(() => !!panel && isNarrow.value)
const editLabel = computed(() =>
  t(
    isEditing.value
      ? 'dynamicReport.applyEditsReport'
      : 'dynamicReport.editReport',
  ),
)
function toggleEditing() {
  if (isEditing.value) stopEditing()
  else startEditing()
}
// The screenshot button has another form in a narrow toolbar. Its other form
// gets the focus, which would be lost when the button goes away.
const screenshotControl = `${useId()}-screenshot`
watch(isNarrow, async () => {
  const control =
    document.activeElement?.closest<HTMLElement>('[data-control]')?.dataset
      .control
  if (control !== screenshotControl) return
  await nextTick()
  document.querySelector<HTMLElement>(`[data-control="${control}"]`)?.focus()
})
// The formatting toolbar floats above the report. In a narrow panel it has
// more rows.
const { height: formattingHeight } = useElementSize(
  useTemplateRef('formattingToolbar'),
  undefined,
  { box: 'border-box' },
)
const formattingSpace = computed(() =>
  Math.max(64, formattingHeight.value + 24),
)
// A dashboard provides the date to its panels, they have no slider
const { dateTimeSliderEnabled } = useSelectedDate(undefined)
const isInDashboard = computed(() => !dateTimeSliderEnabled.value)

watch(report, () => {
  screenshotError.value = ''
  printError.value = ''
})

watch(isEditing, () => {
  showScreenshotDialog.value = false
})

watch(
  () => props.showToolbar,
  (visible) => {
    if (!visible && isEditing.value) stopEditing()
  },
)

// ---- Texts about a report with edits ----
const isOtherLocation = computed(
  () => props.locationId !== report.value.locationId,
)

function describe({ locationId, locationName, time }: Partial<ReportVersion>) {
  const location = isOtherLocation.value
    ? (locationName ?? locationId)
    : undefined
  const date = time ? formatDisplayDate(time, 'dateTimeZone') : undefined
  return [location, date].filter(Boolean).join(', ')
}

const editState = computed(() => {
  const description = describe(report.value)
  if (!hasEdits.value) {
    return t('dynamicReport.reportFor', {
      report: description || t('dynamicReport.noTime'),
    })
  }
  return description
    ? t('dynamicReport.editedFor', { report: description })
    : t('dynamicReport.edited')
})

const displayMovedText = computed(() =>
  t(
    hasEdits.value
      ? 'dynamicReport.displayMoved'
      : 'dynamicReport.displayMovedUnedited',
    {
      display: describe(props) || t('dynamicReport.noTime'),
      report: describe(report.value) || t('dynamicReport.noTime'),
    },
  ),
)

async function keepEdits() {
  isNoticeClosed.value = true
  await nextTick()
  // The pressed button is gone, continue where the user was
  if (reportContent.value?.editor) {
    reportContent.value.editor.commands.focus()
  } else {
    focusElement(noticeButton.value)
  }
}

async function discardEdits() {
  discard()
  await nextTick()
  focusElement(editButton.value)
}

function focusElement(component: { $el: unknown } | null) {
  if (component?.$el instanceof HTMLElement) component.$el.focus()
}

async function leave() {
  // Other reports on the page, as in a dashboard, do not ask again
  discardUnsavedWork()
  // A redirect asks the guard again, which should know there are no edits
  await nextTick()
  guard.value?.allowNavigation()
}

async function onScreenshot(image: Blob, label: string, caption?: string) {
  const currentReport = report.value
  screenshotError.value = ''
  try {
    if (!reportContent.value) throw new Error('The report editor is not ready')
    await reportContent.value.insertScreenshot(image, label, caption)
  } catch (cause) {
    console.error('Failed to insert screenshot into dynamic report', cause)
    if (currentReport === report.value) {
      screenshotError.value = t('dynamicReport.screenshotInsertFailed')
    }
  }
}

function saveAsHtml() {
  const fileName = `${getDynamicReportFileName(report.value)}.html`
  clickDownloadBlob(new Blob([getHtml()], { type: 'text/html' }), fileName)
}

async function saveAsPdf() {
  const currentReport = report.value
  printError.value = ''
  try {
    const result = await printDynamicReport(
      getHtml(),
      getDynamicReportFileName(currentReport),
    )
    if (result.isStyleMissing && currentReport === report.value) {
      isStyleMissing.value = true
    }
  } catch (cause) {
    console.error('Failed to print dynamic report', cause)
    if (currentReport === report.value) {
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
</style>
