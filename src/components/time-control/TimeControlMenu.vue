<template>
  <DefineActivator v-slot="{ triggerProps }">
    <UiTooltip
      :disabled="!activatorTooltip.length || isFullscreen"
      type="description"
      side="bottom"
    >
      <template #activator="{ props: tooltipProps }">
        <!-- The last ref wins: the popover needs it for its position -->
        <button
          v-bind="mergeProps(tooltipProps, triggerProps)"
          type="button"
          :class="buttonClasses('text')"
          class="time-control-activator"
          data-name="time-control-activator"
        >
          <span class="tw:sr-only">{{ t('timeControl.title') }}</span>
          <span class="systemtime-status systemtime-status--running">
            <UiIcon :name="period.icon.value" />
            <span
              class="systemtime-status__dot"
              :class="{ 'systemtime-status__dot--pulse': syncPulseActive }"
              :style="runningDotStyle"
            ></span>
          </span>
          <TimeControlStatus :is-other-time-zone="!!otherTimeZoneTooltip" />
          <!-- On phones there is no chevron, the dialog is fullscreen -->
          <UiIcon
            v-if="!isFullscreen"
            :name="isOpen ? 'mdi-chevron-up' : 'mdi-chevron-down'"
            size="sm"
          />
        </button>
      </template>
      <div v-for="line in activatorTooltip" :key="line">{{ line }}</div>
    </UiTooltip>
  </DefineActivator>

  <DefineContent>
    <!-- Touch has no tooltip on the icons of the button -->
    <div
      v-if="clockNotices.length"
      class="tw:grid tw:gap-1 tw:border-0 tw:border-b-(length:--ui-border-width) tw:border-solid tw:border-(--ui-border) tw:px-4 tw:py-2"
      data-name="time-control-notices"
    >
      <div
        v-for="{ icon, text } in clockNotices"
        :key="icon"
        class="tw:flex tw:items-center tw:gap-2"
      >
        <UiIcon :name="icon" color="warning" class="tw:shrink-0" />{{ text }}
      </div>
    </div>
    <PeriodRow
      ref="periodRow"
      :period="period.shownPeriod.value"
      :stacked="!smAndUp"
    />
    <UiDivider />
    <div
      class="tw:flex"
      :class="smAndUp ? 'tw:flex-row' : 'tw:flex-col'"
      data-name="time-control-content"
    >
      <div
        class="tw:min-w-0 tw:flex-1 tw:border-0 tw:border-solid tw:border-(--ui-border)"
        :class="
          smAndUp
            ? 'tw:border-e-(length:--ui-border-width)'
            : 'tw:border-b-(length:--ui-border-width)'
        "
      >
        <interval-selector
          :model-value="shownInterval"
          @select="onSelectInterval"
          :items="intervalItems"
          :selected-description="period.description.value"
          :default-description="period.defaultDescription.value"
          :custom-hint="customHint"
          :usage="period.usage.value"
        />
      </div>
      <div
        class="tw:flex tw:flex-col tw:items-center tw:gap-2 tw:p-3"
        :class="{ 'tw:w-75 tw:shrink-0': smAndUp }"
      >
        <UiSegmentedControl
          v-model="pickerUnitModel"
          :items="pickerUnits"
          :label="t('timeControl.period')"
        />
        <UiPeriodPicker
          :model-value="pickerDays"
          @update:model-value="onPickerUpdate"
          :unit="pickerUnit"
          :anchor="calendarAnchor"
          :now="toIsoDate(store.systemTime)"
          :previous-label="t('timeControl.previousPage')"
          :next-label="t('timeControl.nextPage')"
          :aria-label="t('timeControl.period')"
        />
      </div>
    </div>

    <UiDivider />

    <!-- Date, time and time zone; as high as the search dialog footer, with
         room for the touch targets of the chips -->
    <div
      class="time-control-info tw:flex tw:min-h-8 tw:flex-wrap tw:items-center tw:gap-x-2 tw:px-4 tw:py-[max(0.25rem,calc((var(--ui-target-size)-var(--ui-chip-height))/2))]"
      data-name="time-control-info"
    >
      <span>{{ systemTimeDetails.date }}</span>
      <span class="tw:tabular-nums">{{ systemTimeDetails.time }}</span>
      <!-- Picks the time zone, when it can be set by the user -->
      <UiMenu v-if="timeZoneSetting" v-model:open="isTimeZoneMenuOpen">
        <UiTooltip
          :text="otherTimeZoneTooltip"
          :disabled="!otherTimeZoneTooltip"
          type="description"
        >
          <template #activator="{ props: tooltipProps }">
            <MenuTrigger
              v-bind="tooltipProps"
              :disabled="timeZoneSetting.disabled"
              :class="chipButtonClasses"
              class="tw:pe-1"
              data-name="time-zone-trigger"
            >
              <span class="tw:sr-only">{{ t('timeControl.timeZone') }}:</span>
              {{ systemTimeDetails.timeZone }}
              <span v-if="timeZoneTitle" class="tw:sr-only">
                ({{ timeZoneTitle }})
              </span>
              <UiIcon
                :name="
                  isTimeZoneMenuOpen ? 'mdi-chevron-up' : 'mdi-chevron-down'
                "
                size="sm"
              />
            </MenuTrigger>
          </template>
        </UiTooltip>
        <UiMenuContent class="tw:max-h-80">
          <MenuRadioGroup
            :value="timeZoneValue"
            @value-change="onTimeZoneUpdate"
          >
            <MenuGroupLabel :class="listSubheaderClasses">
              {{ t('timeControl.timeZone') }}
            </MenuGroupLabel>
            <UiMenuRadioItem
              v-for="option in timeZoneOptions"
              :key="option.value"
              :value="option.value"
              :disabled="option.disabled"
              :label="option.title"
              class="tw:py-1"
            >
              <span class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col">
                <span class="tw:truncate">{{ option.title }}</span>
                <span :class="listSubtitleClasses">{{ option.subtitle }}</span>
              </span>
            </UiMenuRadioItem>
          </MenuRadioGroup>
        </UiMenuContent>
      </UiMenu>
      <UiTooltip
        v-else
        :text="otherTimeZoneTooltip"
        :disabled="!otherTimeZoneTooltip"
        toggleable
      >
        <template #activator="{ props: tooltipProps }">
          <span
            v-bind="tooltipProps"
            class="tw:text-(--ui-muted)"
            :tabindex="otherTimeZoneTooltip ? 0 : undefined"
          >
            {{ systemTimeDetails.timeZone }}
          </span>
        </template>
      </UiTooltip>
      <UiSpacer />
      <!-- The time of the last sync; a press shows what it means, also on touch -->
      <UiTooltip toggleable type="description" side="bottom">
        <template #activator="{ props: tooltipProps }">
          <button
            v-bind="tooltipProps"
            type="button"
            :class="chipButtonClasses"
            :style="store.syncError ? chipColorStyle('warning') : undefined"
            class="tw:tabular-nums"
            data-name="sync-status"
          >
            <UiIcon
              :name="store.syncError ? 'mdi-sync-alert' : 'mdi-sync'"
              size="sm"
            />
            <span class="tw:sr-only">{{ t('timeControl.systemTime') }}</span>
            {{ lastSyncedLabel ?? '--:--' }}
          </button>
        </template>
        <div class="tw:max-w-80">
          <div v-if="syncStatus">{{ syncStatus }}</div>
          <div class="tw:mt-1">{{ t('timeControl.syncHint') }}</div>
        </div>
      </UiTooltip>
    </div>
  </DefineContent>

  <!-- A fullscreen dialog on phones, a popover elsewhere -->
  <template v-if="isFullscreen">
    <ReuseActivator
      v-if="!noActivator"
      :trigger-props="{ onClick: () => (isOpen = true) }"
    />
    <UiDialog v-model:open="isOpen" :title="t('timeControl.title')" fullscreen>
      <div class="tw:-mx-4 tw:-my-3">
        <ReuseContent />
      </div>
    </UiDialog>
  </template>
  <UiPopover
    v-else
    v-model:open="isOpen"
    :label="t('timeControl.title')"
    align="end"
    max-width="40rem"
    :initial-focus="getSelectedItem"
  >
    <template #activator="{ props: triggerProps }">
      <ReuseActivator :trigger-props="triggerProps" />
    </template>
    <!-- As wide as the popover inside its borders, or it scrolls sideways -->
    <div
      ref="popoverContent"
      class="tw:-m-3 tw:w-[calc(40rem-2*var(--ui-border-width))] tw:max-w-[calc(100vw-1rem-2*var(--ui-border-width))] tw:max-h-[calc(100dvh-72px)] tw:overflow-y-auto"
    >
      <ReuseContent />
    </div>
  </UiPopover>
</template>

<script setup lang="ts">
import { ref, computed, mergeProps, useTemplateRef, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import { MenuGroupLabel, MenuRadioGroup, MenuTrigger } from '@ui-sdk/vue/menu'
import { UiSegmentedControl } from '@/components/ui/segmented'
import {
  chipClasses,
  chipColorStyle,
  chipInteractiveClasses,
} from '@/components/ui/chip/chip'
import {
  toIsoDate,
  UiPeriodPicker,
  type UiPeriodUnit,
} from '@/components/ui/date-time'
import { UiDialog } from '@/components/ui/dialog'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { UiSpacer } from '@/components/ui/layout'
import {
  listSubheaderClasses,
  listSubtitleClasses,
} from '@/components/ui/list/classes'
import { UiMenu, UiMenuContent, UiMenuRadioItem } from '@/components/ui/menu'
import { UiPopover } from '@/components/ui/popover'
import { UiTooltip } from '@/components/ui/tooltip'
import IntervalSelector from './IntervalSelector.vue'
import PeriodRow from './PeriodRow.vue'
import TimeControlStatus from './TimeControlStatus.vue'
import { useI18n } from 'vue-i18n'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { useBreakpoints } from '@/services/useBreakpoints'
import { buttonClasses } from '@/components/ui/button/variants'
import { useSystemTimeLabel } from '@/services/useSystemTimeLabel'

import { CLOCK_TICK_MS, useSystemTimeStore } from '@/stores/systemTime'
import { useConfigStore } from '@/stores/config'
import {
  type UserSettingsItemOneOf,
  useUserSettingsStore,
} from '@/stores/userSettings'
import { useUserSettingTranslation } from '@/services/useUserSettingTranslation'
import {
  intervalToDateRange,
  periodPresetToIntervalItem,
  type Interval,
} from '@/lib/TimeControl/interval'
import { useSelectedPeriodLabel } from '@/services/useSelectedPeriodLabel'
import { DateTime } from 'luxon'
import { SYSTEM_TIME_ZONE, toDisplayDateTime } from '@/lib/date/timeZone'

const { t, locale } = useI18n()
const { d } = useDisplayDateFormat()

const store = useSystemTimeStore()
const configStore = useConfigStore()
const userSettings = useUserSettingsStore()
const { optionTitle } = useUserSettingTranslation()
const { smAndUp } = useBreakpoints()

const [DefineActivator, ReuseActivator] = createReusableTemplate<{
  triggerProps: Record<string, unknown>
}>()
const [DefineContent, ReuseContent] = createReusableTemplate()

defineProps<{
  /** On phones: no button, the app bar menu opens the dialog */
  noActivator?: boolean
}>()
const isOpen = defineModel<boolean>('open', { default: false })
const isFullscreen = computed(() => !smAndUp.value)

const chipButtonClasses = [
  ...chipClasses('tonal'),
  chipInteractiveClasses,
  'tw:font-[inherit]',
  // The size of the other text in the footer, not the smaller chip text
  'tw:text-(length:--ui-font-size)!',
]

const intervalItems = computed(() => {
  const presets = configStore.general.timeSettings?.viewPeriodPresets
  return presets?.map(periodPresetToIntervalItem) ?? []
})

const period = useSelectedPeriodLabel()

// Custom is not active before it has dates
const shownInterval = computed<Interval>(() =>
  period.isDefault.value ? 'default' : store.selectedInterval,
)
const isChoosingDays = ref(false)
const customHint = computed(() =>
  isChoosingDays.value ? t('timeControl.chooseDays') : undefined,
)
watch([() => store.periodSelectionCount, isOpen], () => {
  isChoosingDays.value = false
})

const periodRow = useTemplateRef('periodRow')
// Before anything else on the page reacts to the press that closes the menu
watch(isOpen, () => periodRow.value?.applyWaitingStep(), { flush: 'sync' })

function onSelectInterval(interval: Interval) {
  if (interval === 'custom' && periodRow.value?.isChanged) {
    // Starts from the dates in the fields, or says what is wrong with them
    periodRow.value.apply()
    return
  }
  if (interval === 'custom' && !period.isCustom.value) {
    // The days in view, or none as long as those are not known
    const { displayPeriod } = period
    const days =
      pickerDays.value ?? (displayPeriod.value && toDays(displayPeriod.value))
    if (days) store.selectDays(days)
    else isChoosingDays.value = true
    return
  }
  store.selectedInterval = interval
  store.notifyPeriodSelected()
}

// The way to the presets with the keyboard is as short as without the fields
const popoverContent = useTemplateRef('popoverContent')
const getSelectedItem = () =>
  popoverContent.value?.querySelector<HTMLElement>(
    '[data-name=interval-selector] [tabindex="0"]',
  ) ?? null

/** The first and last day of a period, as ISO dates */
function toDays([start, end]: [Date, Date]): [string, string] {
  // A period ending at midnight does not include the day it ends on
  return [toIsoDate(start), toIsoDate(new Date(end.getTime() - 1))]
}

// First and last day of the period in the picker, as ISO dates in the
// display time zone, none for the default. The last day is included. The picker
// only reports a complete range, after the second press; see ADR 0001 (#2439).
const pickerDays = computed<[string, string] | null>((previous) => {
  const days = getPickerDays()
  // Not another range at each tick of the clock
  return days?.join() === previous?.join() ? (previous ?? null) : days
})

function getPickerDays(): [string, string] | null {
  if (!store.startTime && !store.endTime) return null
  if (isCustomInterval.value && store.customDays) return store.customDays
  // A side that is not known is open until or from the system time
  const { startTime = store.systemTime, endTime = store.systemTime } =
    period.shownPeriod.value
  return toDays([startTime, endTime])
}
const pickerUnit = ref<UiPeriodUnit>('day')

// The toggle group also emits null and arrays, which are not a unit
const pickerUnitModel = computed<UiPeriodUnit | null>({
  get: () => pickerUnit.value,
  set: (value) => {
    if (value) pickerUnit.value = value
  },
})
const pickerUnits = computed<{ value: UiPeriodUnit; label: string }[]>(() => [
  { value: 'day', label: t('timeControl.days') },
  { value: 'month', label: t('timeControl.months') },
  { value: 'year', label: t('timeControl.years') },
])
const DAY_IN_MS = 24 * 60 * 60 * 1000

// Show presets in the calendar mode that fits the length of their period, as
// presets are defined in units up to weeks, e.g. the last year as 52 weeks
watch(
  () => store.selectedInterval,
  (interval) => {
    if (typeof interval !== 'object') return
    // A preset without a start or end is open until or from the system time
    const [start = store.systemTime, end = store.systemTime] =
      intervalToDateRange(interval, store.systemTime)
    pickerUnit.value = getPickerUnit(start, end)
  },
  { immediate: true },
)

function getPickerUnit(start: Date, end: Date): UiPeriodUnit {
  const days = Math.abs(end.getTime() - start.getTime()) / DAY_IN_MS
  if (days <= 62) return 'day'
  if (days <= 3 * 366) return 'month'
  return 'year'
}

const syncPulseActive = ref(false)
let syncPulseTimeout: ReturnType<typeof setTimeout> | undefined

const isCustomInterval = computed(() => store.selectedInterval === 'custom')
const { isOtherTime, syncWarning } = useSystemTimeLabel()

/** What the marks next to the time mean */
const clockNotices = computed(() => {
  const notices: { icon: string; text: string }[] = []
  if (isOtherTime.value) {
    const text = t('timeControl.fewsTimeHint')
    notices.push({ icon: 'mdi-clock-alert-outline', text })
  }
  if (syncWarning.value) {
    notices.push({ icon: 'mdi-sync-alert', text: syncWarning.value })
  }
  return notices
})

// Explains the dashed time zone, when it is not the browser time zone
const otherTimeZoneTooltip = computed(() => {
  const browser = browserTimeZoneDetails.value
  if (!browser) return undefined
  return `${t('timeControl.browserTimeZone')}: ${browser.name} (${browser.offset})`
})

const systemTimeDetails = computed(() => {
  const dateTime = toDisplayDateTime(store.systemTime).setLocale(locale.value)
  return {
    date: d(store.systemTime, 'weekdayDate'),
    time: d(store.systemTime, 'timeSeconds'),
    timeZone: dateTime.offsetNameShort ?? '',
  }
})

function getTimeZoneDetails(dateTime: DateTime) {
  return {
    name: dateTime.zoneName ?? '',
    longName: dateTime.offsetNameLong ?? '',
    offset: `UTC${dateTime.toFormat('ZZ')}`,
  }
}

const timeZoneDetails = computed(() =>
  getTimeZoneDetails(
    toDisplayDateTime(store.systemTime).setLocale(locale.value),
  ),
)

const timeZoneSetting = computed(() => {
  const setting = userSettings.get('ui.timeZone')
  return setting?.type === 'oneOfMultiple' ? setting : undefined
})

// A query parameter can override the setting with a list, which is ignored
const timeZoneValue = computed(() => {
  const value = timeZoneSetting.value?.value
  return typeof value === 'string' ? value : undefined
})

const timeZoneOptions = computed(() => {
  const setting = timeZoneSetting.value
  if (!setting) return []
  return setting.items.map((item) => {
    const isSystem = item.value === SYSTEM_TIME_ZONE
    const dateTime = DateTime.fromJSDate(store.systemTime, {
      zone: item.value,
    }).setLocale(locale.value)
    const title = optionTitle(setting, item)
    const details = dateTime.isValid ? getTimeZoneDetails(dateTime) : undefined
    return {
      value: item.value,
      disabled: item.disabled,
      title: isSystem && details ? `${title} (${details.name})` : title,
      subtitle: details ? `${details.offset} · ${details.longName}` : '',
    }
  })
})

// The title of the selected time zone, for the label of its menu button
const timeZoneTitle = computed(
  () =>
    timeZoneOptions.value.find((option) => option.value === timeZoneValue.value)
      ?.title,
)

const isTimeZoneMenuOpen = ref(false)

function onTimeZoneUpdate(value: unknown) {
  if (typeof value !== 'string') return
  const setting = userSettings.items.find(
    (item): item is UserSettingsItemOneOf => item.id === 'ui.timeZone',
  )
  if (setting) userSettings.add({ ...setting, value })
}

// The browser time zone, when dates are displayed in another time zone
const browserTimeZoneDetails = computed(() => {
  const dateTime = DateTime.fromJSDate(store.systemTime, {
    zone: 'system',
  }).setLocale(locale.value)
  if (dateTime.zoneName === timeZoneDetails.value.name) return undefined
  return getTimeZoneDetails(dateTime)
})

const lastSyncedLabel = computed(() => {
  if (!store.lastSyncedSystemTime) return undefined
  return d(store.lastSyncedSystemTime, 'timeSeconds')
})

// Shown in the tooltip of the sync icon
const syncStatus = computed(() => {
  if (store.syncError) {
    const failure = `${t('timeControl.syncFailed')}: ${store.syncError}`
    return store.hasServerTime ? `${syncWarning.value}. ${failure}` : failure
  }
  if (!lastSyncedLabel.value) return undefined
  return t('timeControl.lastSynced', { time: lastSyncedLabel.value })
})

const periodTooltip = computed(() => {
  if (period.isDefault.value) return []
  const name = period.isCustom.value ? t('common.custom') : period.name.value
  return [
    `${name}: ${period.description.value}`,
    store.isRunningWindow && t('timeControl.runningWindowHint'),
    period.isWithoutNow.value && t('timeControl.withoutNow'),
    !period.isUsed.value && period.usage.value,
  ]
})

// What the button shows in short, or only with an icon
const activatorTooltip = computed(() =>
  [
    ...periodTooltip.value,
    isOtherTime.value && t('timeControl.fewsTimeHint'),
    syncWarning.value,
    otherTimeZoneTooltip.value,
  ].filter((line): line is string => !!line),
)

const runningDotStyle = computed(() => ({
  animationDuration: `${CLOCK_TICK_MS}ms`,
}))

// Show the end of the period in the calendar, e.g. the current month for the
// last 6 months. Days that are picked in the calendar itself do not move it.
const pickedDays = ref<string>()
const calendarAnchor = computed(() =>
  isCustomInterval.value && pickerDays.value?.join() === pickedDays.value
    ? undefined
    : pickerDays.value?.[1],
)

function onPickerUpdate(days: [string, string] | null) {
  if (!days) return
  pickedDays.value = days.join()
  store.selectDays(days)
}

watch(
  () => store.lastSyncedAt?.getTime(),
  (newVal, oldVal) => {
    if (newVal === undefined || newVal === oldVal) return
    syncPulseActive.value = false
    if (syncPulseTimeout) {
      clearTimeout(syncPulseTimeout)
      syncPulseTimeout = undefined
    }

    syncPulseTimeout = setTimeout(() => {
      syncPulseActive.value = true
      syncPulseTimeout = setTimeout(() => {
        syncPulseActive.value = false
        syncPulseTimeout = undefined
      }, 700)
    }, 0)
  },
)
</script>
<style scoped>
/* The name of the period gives way, never the time */
.time-control-activator {
  flex-shrink: 1;
  min-width: 0;
}

.systemtime-status {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.systemtime-status__dot {
  position: absolute;
  right: -1px;
  top: -1px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ui-primary);
  display: none;
}

.systemtime-status--running .systemtime-status__dot {
  display: block;
  animation-name: status-blink;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
}

.systemtime-status__dot--pulse::after {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: 50%;
  border: 2px solid color-mix(in srgb, var(--ui-primary) 65%, transparent);
  animation: sync-pulse 0.7s ease-out;
}

@media (prefers-reduced-motion: reduce) {
  .systemtime-status--running .systemtime-status__dot {
    animation-name: none;
  }

  .systemtime-status__dot--pulse::after {
    content: none;
    animation: none;
  }
}

@keyframes status-blink {
  0%,
  45% {
    opacity: 1;
  }
  55%,
  100% {
    opacity: 0.2;
  }
}

@keyframes sync-pulse {
  0% {
    transform: scale(1);
    opacity: 0.9;
  }
  100% {
    transform: scale(2.5);
    opacity: 0;
  }
}

.time-control-info {
  font-size: var(--ui-font-size);
}
</style>
