<template>
  <DefineActivator v-slot="{ triggerProps }">
    <UiTooltip
      :disabled="!activatorTooltip || isFullscreen"
      type="description"
      side="bottom"
    >
      <template #activator="{ props: tooltipProps }">
        <BtnGroup
          class="time-control-btn"
          :class="{ 'time-control-btn--compact': isFullscreen }"
        >
          <button
            v-bind="mergeProps(triggerProps, tooltipProps)"
            type="button"
            class="last-btn time-control-btn__button"
            data-name="time-control-activator"
          >
            <span class="tw:sr-only">{{ t('timeControl.title') }}</span>
            <span class="systemtime-status systemtime-status--running">
              <UiIcon
                :name="periodIcon"
                size="1.5em"
                class="systemtime-status__icon"
              />
              <span
                class="systemtime-status__dot"
                :class="{ 'systemtime-status__dot--pulse': syncPulseActive }"
                :style="runningDotStyle"
              ></span>
            </span>
            <span class="icon-group__label">
              <!-- Dashed when not in the browser time zone -->
              <span
                :class="{
                  'other-time-zone': otherTimeZoneTooltip && !timeZoneLabel,
                }"
              >
                {{ systemTimeLabel }}
              </span>
              <span
                v-if="timeZoneLabel"
                class="tw:ms-1"
                :class="{ 'other-time-zone': otherTimeZoneTooltip }"
              >
                {{ timeZoneLabel }}
              </span>
            </span>
            <!-- On phones there is no chevron, the dialog is fullscreen -->
            <UiIcon
              v-if="!isFullscreen"
              :name="isOpen ? 'mdi-chevron-up' : 'mdi-chevron-down'"
              size="1.5em"
            />
          </button>
        </BtnGroup>
      </template>
      <div v-for="line in activatorTooltip" :key="line">{{ line }}</div>
    </UiTooltip>
  </DefineActivator>

  <DefineContent>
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
          v-model="store.selectedInterval"
          @select="store.notifyPeriodSelected()"
          :items="intervalItems"
          :now="store.systemTime"
          :selected-description="periodDescription"
        />
      </div>
      <div
        class="tw:flex tw:flex-col tw:items-center tw:gap-2 tw:p-3"
        :class="{ 'tw:w-75 tw:shrink-0': smAndUp }"
      >
        <UiToggleGroup
          v-model="pickerUnitModel"
          mandatory
          size="sm"
          :aria-label="t('timeControl.period')"
        >
          <UiToggle value="day">{{ t('timeControl.days') }}</UiToggle>
          <UiToggle value="month">{{ t('timeControl.months') }}</UiToggle>
          <UiToggle value="year">{{ t('timeControl.years') }}</UiToggle>
        </UiToggleGroup>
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
            <MenuRadioItem
              v-for="option in timeZoneOptions"
              :key="option.value"
              :value="option.value"
              :disabled="option.disabled"
              :label="option.title"
              close-on-select
              :class="menuItemClasses"
              class="tw:py-1"
            >
              <span class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col">
                <span class="tw:truncate">{{ option.title }}</span>
                <span :class="listSubtitleClasses">{{ option.subtitle }}</span>
              </span>
              <MenuItemIndicator class="tw:text-(--ui-brand)">
                <UiIcon name="mdi-check" size="sm" />
              </MenuItemIndicator>
            </MenuRadioItem>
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
    <ReuseActivator :trigger-props="{ onClick: () => (isOpen = true) }" />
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
    max-width="35rem"
  >
    <template #activator="{ props: triggerProps }">
      <ReuseActivator :trigger-props="triggerProps" />
    </template>
    <!-- As wide as the popover inside its borders, or it scrolls sideways -->
    <div
      class="tw:-m-3 tw:w-[calc(35rem-2*var(--ui-border-width))] tw:max-w-[calc(100vw-1rem-2*var(--ui-border-width))] tw:max-h-[calc(100dvh-72px)] tw:overflow-y-auto"
    >
      <ReuseContent />
    </div>
  </UiPopover>
</template>

<script setup lang="ts">
import { ref, computed, mergeProps, watchEffect, watch } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import {
  MenuGroupLabel,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from '@ui-sdk/vue/menu'
import UiToggle from '@/components/ui/button/UiToggle.vue'
import UiToggleGroup from '@/components/ui/button/UiToggleGroup.vue'
import {
  chipClasses,
  chipColorStyle,
  chipInteractiveClasses,
} from '@/components/ui/chip/chip'
import {
  fromIsoDate,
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
import { UiMenu, UiMenuContent } from '@/components/ui/menu'
import { menuItemClasses } from '@/components/ui/menu/classes'
import { UiPopover } from '@/components/ui/popover'
import { UiTooltip } from '@/components/ui/tooltip'
import IntervalSelector from './IntervalSelector.vue'
import { useI18n } from 'vue-i18n'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { useBreakpoints } from '@/services/useBreakpoints'
import BtnGroup from '@/components/general/BtnGroup.vue'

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
} from '@/lib/TimeControl/interval'
import {
  formatOpenPeriod,
  formatPeriodDuration,
  formatPeriodRange,
  getPeriodPrecision,
  type PeriodPrecision,
} from '@/lib/TimeControl/periodLabel'
import { DateTime } from 'luxon'
import {
  getDisplayTimeZone,
  SYSTEM_TIME_ZONE,
  toDisplayDateTime,
} from '@/lib/date/timeZone'

const { t, locale } = useI18n()
const { d } = useDisplayDateFormat()

const store = useSystemTimeStore()
const configStore = useConfigStore()
const userSettings = useUserSettingsStore()
const { optionTitle } = useUserSettingTranslation()
const { mobile, smAndUp } = useBreakpoints()

const [DefineActivator, ReuseActivator] = createReusableTemplate<{
  triggerProps: Record<string, unknown>
}>()
const [DefineContent, ReuseContent] = createReusableTemplate()

const isOpen = ref(false)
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

// First and last day of the period in the picker, as ISO dates in the
// display time zone. The last day is included in the period.
const pickerDays = ref<[string, string] | null>(null)
const pickerUnit = ref<UiPeriodUnit>('day')

// The toggle group also emits null and arrays, which are not a unit
const pickerUnitModel = computed({
  get: () => pickerUnit.value,
  set: (value: unknown) => {
    if (value === 'day' || value === 'month' || value === 'year') {
      pickerUnit.value = value
    }
  },
})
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
const isBackendSynced = computed(
  () => store.lastSyncedAt !== undefined && store.syncError === undefined,
)

const systemTimeLabel = computed(() => {
  if (!isBackendSynced.value) {
    return '--:--'
  }

  return d(store.systemTime, 'time')
})

// The short name of the display time zone, e.g. CET, not on mobile
const timeZoneLabel = computed(() => {
  if (mobile.value || !isBackendSynced.value) return undefined
  return systemTimeDetails.value.timeZone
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

// The end of the period, exclusive. A custom period ends at the end of its
// last day, so it ends at the start of the next day.
const periodEnd = computed(() => {
  const { endTime } = store
  if (!endTime) return undefined
  return isCustomInterval.value ? new Date(endTime.getTime() + 1) : endTime
})

const periodLabel = computed(() => {
  const { startTime } = store
  const endTime = periodEnd.value
  if (store.selectedInterval === 'default' || (!startTime && !endTime)) {
    return t('timeControl.defaultPeriod')
  }
  if (startTime && endTime) {
    // Presets are shown with the detail that fits their length
    const precision = isCustomInterval.value
      ? getPeriodPrecision(startTime, endTime)
      : getPresetPrecision(startTime, endTime)
    return formatPeriodRange(
      startTime,
      endTime,
      locale.value,
      precision,
      store.systemTime,
    )
  }
  // A preset without a start or end is open until or from now
  return formatOpenPeriod(
    startTime,
    endTime,
    locale.value,
    t('timeControl.now'),
    getPresetPrecision(
      startTime ?? store.systemTime,
      endTime ?? store.systemTime,
    ),
    store.systemTime,
  )
})

function getPresetPrecision(start: Date, end: Date): PeriodPrecision {
  const days = (end.getTime() - start.getTime()) / DAY_IN_MS
  if (days < 2) return 'time'
  if (days <= 62) return 'day'
  return 'month'
}

const periodDescription = computed(() =>
  periodDuration.value
    ? `${periodLabel.value} · ${periodDuration.value}`
    : periodLabel.value,
)

// Only for custom periods, as the label of a preset tells its length
const periodDuration = computed(() => {
  const { startTime } = store
  const endTime = periodEnd.value
  if (!isCustomInterval.value || !startTime || !endTime) return
  return formatPeriodDuration(startTime, endTime, locale.value)
})

// The browser time zone, when dates are displayed in another time zone
const browserTimeZoneDetails = computed(() => {
  const dateTime = DateTime.fromJSDate(store.systemTime, {
    zone: 'system',
  }).setLocale(locale.value)
  if (dateTime.zoneName === timeZoneDetails.value.name) return undefined
  return getTimeZoneDetails(dateTime)
})

const lastSyncedLabel = computed(() => {
  if (!store.lastSyncedAt) return undefined
  return d(store.lastSyncedAt, 'timeSeconds')
})

// Shown in the tooltip of the sync icon
const syncStatus = computed(() => {
  if (store.syncError) {
    return `${t('timeControl.syncFailed')}: ${store.syncError}`
  }
  if (!lastSyncedLabel.value) return undefined
  return t('timeControl.lastSynced', { time: lastSyncedLabel.value })
})

// Describes the preset period, which moves with the system time
const runningWindowTooltip = computed(() => {
  const interval = store.selectedInterval
  if (typeof interval !== 'object') return undefined
  const label =
    'label' in interval && typeof interval.label === 'string'
      ? interval.label
      : t('timeControl.runningWindow')
  return `${label}: ${t('timeControl.runningWindowHint')}`
})

// The icons of the period list, for the default, custom or preset period
const periodIcon = computed(() => {
  if (isCustomInterval.value) return 'mdi-calendar-range'
  return store.isRunningWindow ? 'mdi-update' : 'mdi-clock-outline'
})

const periodTooltip = computed(() => {
  if (isCustomInterval.value) {
    return `${t('common.custom')}: ${periodDescription.value}`
  }
  return runningWindowTooltip.value
})

// The period and the browser time zone, shown on the activator
const activatorTooltip = computed(() =>
  [periodTooltip.value, otherTimeZoneTooltip.value].filter(
    (line): line is string => !!line,
  ),
)

const runningDotStyle = computed(() => ({
  animationDuration: `${CLOCK_TICK_MS}ms`,
}))

// Apply the custom period in the display time zone. The picker only reports
// a complete range, after the second press; see ADR 0001 (#2439).
watchEffect(() => {
  if (!isCustomInterval.value) return
  const [firstDay, lastDay] = pickerDays.value ?? []
  const start = firstDay ? fromIsoDate(firstDay) : null
  const end = lastDay ? fromIsoDate(lastDay) : null
  if (!start || !end) return
  store.startTime = start
  store.endTime = toDisplayDateTime(end).endOf('day').toJSDate()
})

// Show the days of the default or preset period, none for the default
// A preset without a start or end is open until or from the system time
watch(
  () => [
    store.startTime,
    store.endTime,
    getDisplayTimeZone(),
    toIsoDate(store.systemTime),
  ],
  () => {
    if (isCustomInterval.value) return
    const { startTime, endTime } = store
    if (!startTime && !endTime) {
      pickerDays.value = null
      return
    }
    pickerDays.value = [
      toIsoDate(startTime ?? store.systemTime),
      // A period ending at midnight does not include the day it ends on
      toIsoDate(endTime ? new Date(endTime.getTime() - 1) : store.systemTime),
    ]
  },
  { immediate: true },
)

// Show the end of a default or preset period in the calendar, e.g. the
// current month for the last 6 months. Custom periods show where they start.
const calendarAnchor = computed(() =>
  isCustomInterval.value ? undefined : pickerDays.value?.[1],
)

function onPickerUpdate(days: [string, string] | null) {
  if (!days) return
  store.selectedInterval = 'custom'
  pickerDays.value = days
  store.notifyPeriodSelected()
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
.time-control-btn__button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding-inline: 10px 8px;
  border: 0;
  border-radius: inherit;
  color: inherit;
  background: transparent;
  font: inherit;
  cursor: pointer;
}

/* Room after the label, where other screens show the chevron */
.time-control-btn--compact .time-control-btn__button {
  padding-inline-end: 12px;
}

.systemtime-status {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
}

.systemtime-status__icon {
  opacity: 0.9;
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

.icon-group__label {
  white-space: nowrap;
}

.other-time-zone {
  text-decoration: underline dashed;
  text-underline-offset: 4px;
}

.time-control-info {
  font-size: var(--ui-font-size);
}
</style>
