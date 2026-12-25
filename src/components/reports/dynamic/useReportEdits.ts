import { computed, ref, shallowRef, watch } from 'vue'
import { type DynamicReportEdit, getEditKey } from '@/lib/dynamic-report/nodes'
import { buildEditedReport, getReportValues } from '@/lib/dynamic-report/edits'
import { dateChangesByHand } from '@/services/useSelectedDate/dateChangesByHand'
import { getEditorHtml } from './editorHtml'

/** What the report is about, and its content */
export interface ReportVersion {
  html: string
  displayId?: string
  locationId?: string
  locationName?: string
  time?: string
}

function isForSameTarget(a: ReportVersion, b: ReportVersion): boolean {
  return (
    a.displayId === b.displayId &&
    a.locationId === b.locationId &&
    a.time === b.time
  )
}

/**
 * The edits of a report. A report with edits stays as it is, for its own time
 * and location, when the display moves on; the newer report is kept aside.
 *
 * @param display The time and location of the display, with the last report
 * @param isLoaded Whether that report is the one for this time and location
 */
export function useReportEdits(
  display: () => ReportVersion,
  isLoaded: () => boolean,
) {
  // The last report that arrived
  const latest = shallowRef(display())
  // The report that is shown and edited
  const report = shallowRef(latest.value)

  const isEditing = ref(false)
  // The content of the editor, only if it differs from the report
  const editedBody = ref<string>()
  // Values typed in the inputs of the report outside the editor
  const values = ref(new Map<string, DynamicReportEdit>())
  const hasEdits = computed(
    () => editedBody.value !== undefined || values.value.size > 0,
  )
  // Text was typed since the editor opened, also if it is undone by now. The
  // editor then stays, so it can still be redone.
  const isTouched = ref(false)
  const isValueFocused = ref(false)
  /** The report stays, also when there is a newer one */
  const isHeld = computed(
    () => hasEdits.value || isTouched.value || isValueFocused.value,
  )
  // Changes when the content has to be shown anew, without what was typed
  const contentKey = ref(0)

  // The editor writes HTML in its own way, so compare its output with its
  // output for the report without edits
  const unchangedBody = computed(() => getEditorHtml(report.value.html))
  const currentValues = computed(() =>
    getReportValues(editedBody.value ?? report.value.html),
  )

  /** The report with its edits, as it is shown */
  const shownHtml = computed(() =>
    isEditing.value
      ? report.value.html
      : buildEditedReport(report.value.html, editedBody.value),
  )

  // ---- Changes of the display ----
  const isNoticeClosed = ref(false)
  /**
   * The report stays while the display is at another time or location. Without
   * edits this counts from when the newer report has arrived.
   */
  const isBehind = computed(
    () =>
      !isForSameTarget(display(), report.value) &&
      (hasEdits.value || latest.value !== report.value),
  )
  let lastDateChangeByHand = dateChangesByHand.value

  function show(version: ReportVersion) {
    report.value = version
    isNoticeClosed.value = false
    isTouched.value = false
    isValueFocused.value = false
    if (!version.html) isEditing.value = false
  }

  watch(display, (current, previous) => {
    const isPlaceChanged =
      current.displayId !== previous.displayId ||
      current.locationId !== previous.locationId
    const isTimeChanged = current.time !== previous.time
    if (isTimeChanged || isPlaceChanged) {
      const isByHand =
        isPlaceChanged || dateChangesByHand.value !== lastDateChangeByHand
      lastDateChangeByHand = dateChangesByHand.value
      // Do not ask again at each step of an animation or of the current time
      if (isByHand) isNoticeClosed.value = false
    }
  })

  // While a report is loading, the display still has the previous one
  watch([display, isLoaded], ([current, loaded]) => {
    if (!loaded && current.html) return
    latest.value = current
    // Undone text is not a reason to keep the report of another display
    const isOtherDisplay = current.displayId !== report.value.displayId
    if (!isHeld.value || (isOtherDisplay && !hasEdits.value)) show(current)
  })

  // ---- Edits ----
  function setBody(html: string) {
    editedBody.value = html === unchangedBody.value ? undefined : html
    if (editedBody.value !== undefined) isTouched.value = true
  }

  function setValue(edit: DynamicReportEdit) {
    const key = getEditKey(edit)
    if (currentValues.value.get(key) === edit.value.trim()) {
      values.value.delete(key)
    } else {
      values.value.set(key, edit)
    }
  }

  function startEditing() {
    if (values.value.size > 0) {
      const html = getHtml()
      values.value.clear()
      setBody(getEditorHtml(html))
    }
    isValueFocused.value = false
    isEditing.value = true
  }

  function stopEditing() {
    isEditing.value = false
    isTouched.value = false
    showLatest()
  }

  /**
   * Whether the user is in a value field. The report stays in the meantime: a
   * value can be equal to the one of the report for a moment while typing.
   */
  function setValueFocused(isFocused: boolean) {
    isValueFocused.value = isFocused
    if (!isFocused) showLatest()
  }

  function showLatest() {
    if (!isHeld.value && latest.value !== report.value) show(latest.value)
  }

  /** Remove the edits and show the last report */
  function discard() {
    editedBody.value = undefined
    values.value.clear()
    isEditing.value = false
    contentKey.value++
    show(latest.value)
  }

  /** The report with all its edits, for export */
  function getHtml(): string {
    return buildEditedReport(report.value.html, editedBody.value, values.value)
  }

  return {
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
  }
}
