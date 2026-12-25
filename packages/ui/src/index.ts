/**
 * The public API of @deltares/fews-web-oc-ui. Every export is listed here by
 * name: what is not in this file is internal and can change at any time. The
 * components are those of the WebOC, in src/components/ui; the WebOC build
 * resolves the package to this file as well.
 *
 * Left out: the JSON Forms renderers (ui/jsonforms), the app layout
 * (ui/layout) and the navigation drawer (ui/drawer).
 */

// The language, texts, time zone and icons of the app
export {
  configureUi,
  type UiConfig,
  type UiMessageKey,
  type UiMessageParams,
  type UiMessages,
} from '@/components/ui/config'
export type { UiRouteLocation } from '@/components/ui/router'

// Buttons
export { default as UiButton } from '@/components/ui/button/UiButton.vue'
export { default as UiButtonGroup } from '@/components/ui/button/UiButtonGroup.vue'
export { default as UiIconButton } from '@/components/ui/button/UiIconButton.vue'
export { default as UiToggle } from '@/components/ui/button/UiToggle.vue'
export { default as UiToggleGroup } from '@/components/ui/button/UiToggleGroup.vue'
export type {
  UiButtonSize,
  UiButtonVariant,
  UiToggleVariant,
} from '@/components/ui/button/variants'
export type { ToggleValue as UiToggleValue } from '@/components/ui/button/toggle'
export {
  UiSegmentedControl,
  type UiSegmentedItem,
} from '@/components/ui/segmented'

// Icons, labels and status
export { default as UiIcon } from '@/components/ui/icon/UiIcon.vue'
export type { UiIconColor, UiIconSize } from '@/components/ui/icon/icon'
export { default as UiLabel } from '@/components/ui/label/UiLabel.vue'
export { default as UiBadge } from '@/components/ui/badge/UiBadge.vue'
export { default as UiCountBadge } from '@/components/ui/badge/UiCountBadge.vue'
export { default as UiChip } from '@/components/ui/chip/UiChip.vue'
export { default as UiChipGroup } from '@/components/ui/chip/UiChipGroup.vue'
export type { UiChipVariant, UiTokenColor } from '@/components/ui/chip/chip'
export { default as UiAlert } from '@/components/ui/alert/UiAlert.vue'
export type {
  UiAlertType,
  UiAlertVariant,
} from '@/components/ui/alert/UiAlert.vue'
export { default as UiProgressCircular } from '@/components/ui/progress/UiProgressCircular.vue'
export { default as UiProgressLinear } from '@/components/ui/progress/UiProgressLinear.vue'
export type { UiProgressColor } from '@/components/ui/progress/progress'
export { default as UiSkeleton } from '@/components/ui/skeleton/UiSkeleton.vue'
export type { UiSkeletonType } from '@/components/ui/skeleton/UiSkeleton.vue'
export { UiToastRegion, toast, type UiToaster } from '@/components/ui/toast'

// Form fields
export {
  UiCheckbox,
  UiColorPicker,
  UiField,
  UiFileInput,
  UiForm,
  UiNumberField,
  UiSlider,
  UiSwitch,
  UiTextarea,
  UiTextField,
  type UiFieldDensity,
  type UiFormValidationResult,
  type UiSliderOrientation,
  type ValidateOn as UiValidateOn,
  type ValidationRule as UiValidationRule,
} from '@/components/ui/field'
export {
  UiAutocomplete,
  UiFilterSelect,
  UiSelect,
  type UiFilterSelectItem,
  type UiSelectItem,
  type UiSelectValue,
} from '@/components/ui/select'

// Dates and times; the conversions use the display time zone
export {
  fromIsoDate,
  fromIsoDateTime,
  fromIsoTime,
  toIsoDate,
  toIsoDateTime,
  toIsoTime,
  UiCalendar,
  UiDateInput,
  UiDatePicker,
  UiDateTimePicker,
  UiDateTimeRangePicker,
  UiPeriodPicker,
  UiTimeInput,
  type DateTimeGranularity as UiDateTimeGranularity,
  type UiDatePickerPreset,
  type UiDateTimeRangePreset,
  type UiPeriodUnit,
} from '@/components/ui/date-time'

// Surfaces and structure
export {
  UiCard,
  UiCardActions,
  UiCardSubtitle,
  UiCardText,
  UiCardTitle,
  UiSheet,
  type UiCardVariant,
  type UiSheetColor,
} from '@/components/ui/card'
export { default as UiDivider } from '@/components/ui/divider/UiDivider.vue'
export { UiExpansionPanel, UiExpansionPanels } from '@/components/ui/expansion'
export {
  UiTab,
  UiTabPanel,
  UiTabs,
  UiWindow,
  UiWindowItem,
  type UiTabItem,
  type UiTabsAlign,
} from '@/components/ui/tabs'
export { default as UiThemeProvider } from '@/components/ui/theme/UiThemeProvider.vue'
export {
  UiToolbar,
  UiToolbarButton,
  UiToolbarItems,
  UiToolbarSeparator,
  type UiToolbarColor,
} from '@/components/ui/toolbar'

// Overlays
export {
  UiDialog,
  UiDialogClose,
  type UiDialogFullscreen,
} from '@/components/ui/dialog'
export {
  UiMenu,
  UiMenuContent,
  UiMenuItem,
  UiMenuSeparator,
  UiMenuSub,
  UiMenuSubContent,
  UiMenuSubTrigger,
  UiMenuTrigger,
  UiNestedMenu,
  type UiMenuNode,
} from '@/components/ui/menu'
export { UiPopover, UiPopoverClose } from '@/components/ui/popover'
export { UiTooltip } from '@/components/ui/tooltip'

// Lists, trees and tables
export {
  UiList,
  UiListbox,
  UiListboxGroup,
  UiListboxGroupLabel,
  UiListboxItem,
  UiListboxSeparator,
  UiListGroup,
  UiListItem,
  UiListSubheader,
  type UiListboxEntry,
  type UiListboxOption,
  type UiSelection,
} from '@/components/ui/list'
export {
  UiTree,
  type UiTreeItem,
  type UiTreeItemState,
} from '@/components/ui/tree'
export { UiTimeline, UiTimelineItem } from '@/components/ui/timeline'
export { UiVirtualList } from '@/components/ui/virtual'
export {
  UiScrollMarks,
  type UiScrollMarksList,
  type UiScrollSection,
} from '@/components/ui/scroll-marks'
export { default as UiTable } from '@/components/ui/table/UiTable.vue'
export { sortableTableFeatures } from '@/components/ui/table/features'
export type {
  UiTableColumnMeta,
  UiTableHandle,
} from '@/components/ui/table/types'
// What UiTable needs of TanStack Table, so it comes from the same copy
export {
  createColumnHelper,
  rowSelectionFeature,
  tableFeatures,
  useTable,
} from '@tanstack/vue-table'
export type { ColumnDef, Row, SortingState } from '@tanstack/vue-table'
