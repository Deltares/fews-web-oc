<template>
  <span
    class="time-control-status"
    :class="{ 'time-control-status--stacked': isInMenu && isOtherTime }"
    data-name="time-control-status"
  >
    <span
      v-if="period.name.value"
      class="time-control-status__period"
      :class="{ 'time-control-status__period--unused': !period.isUsed.value }"
      data-name="time-control-period"
    >
      <span
        class="tw:truncate"
        :class="{ 'time-control-status__name': !period.isCustom.value }"
        >{{ period.name.value }}</span
      >
      <span v-if="!period.isCustom.value" class="tw:sr-only">
        ({{ period.dates.value }})</span
      >
      <span class="time-control-status__separator" aria-hidden="true">·</span>
    </span>
    <span class="time-control-status__clock" data-name="time-control-clock">
      <UiIcon
        v-if="syncWarning"
        name="mdi-sync-alert"
        size="sm"
        :class="warningClass"
      />
      <template v-if="isOtherTime">
        <UiIcon
          name="mdi-clock-alert-outline"
          size="sm"
          :class="warningClass"
        />
        <!-- Only for screen readers where the bar has no room for the words -->
        <span
          class="tw:font-semibold"
          :class="!isInMenu && 'tw:max-lg:sr-only'"
          >{{ t('timeControl.fewsTime') }}</span
        >
      </template>
      <!-- Dashed when not in the browser time zone -->
      <span class="tw:tabular-nums"
        ><span :class="{ 'other-time-zone': isOtherTimeZone && !timeZone }">{{
          label
        }}</span
        ><template v-if="timeZone"
          >{{ ' '
          }}<span :class="{ 'other-time-zone': isOtherTimeZone }">{{
            timeZone
          }}</span></template
        ></span
      >
    </span>
    <span class="tw:sr-only">{{ notes }}</span>
  </span>
</template>

<script setup lang="ts">
/**
 * The period, when it is not the default, and the FEWS time, in the app bar
 * and in its menu on phones: `Last week · 09:31 CET`.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { useSelectedPeriodLabel } from '@/services/useSelectedPeriodLabel'
import { useSystemTimeLabel } from '@/services/useSystemTimeLabel'

const props = defineProps<{
  /** The time zone is not the one of the browser */
  isOtherTimeZone?: boolean
  /** In a menu the date gets a line of its own */
  isInMenu?: boolean
}>()

const { t } = useI18n()
const period = useSelectedPeriodLabel()
const { label, timeZone, isOtherTime, syncWarning } = useSystemTimeLabel()

// The menu is a surface, where plain warning is too light. The app bar can be
// dark in both themes, where the darker warning text would be.
const warningClass = computed(() =>
  props.isInMenu ? 'tw:text-warning-text' : 'tw:text-warning',
)

/** What the icons and the dimmed text mean, in words */
const notes = computed(() =>
  [
    period.isWithoutNow.value && t('timeControl.withoutNow'),
    period.name.value && !period.isUsed.value && period.usage.value,
    syncWarning.value,
  ]
    .filter(Boolean)
    .map((note) => ` (${note})`)
    .join(''),
)
</script>

<style scoped>
.time-control-status {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  min-width: 0;
  white-space: nowrap;
}

.time-control-status--stacked {
  flex-direction: column;
  align-items: flex-end;
}

.time-control-status__separator {
  flex-shrink: 0;
  margin-inline: 0.25rem;
}

.time-control-status--stacked .time-control-status__clock {
  flex-wrap: wrap;
  justify-content: flex-end;
  font-size: 0.875em;
}

.time-control-status--stacked .time-control-status__separator {
  display: none;
}

.time-control-status__period,
.time-control-status__clock {
  display: inline-flex;
  align-items: center;
  min-width: 0;
}

.time-control-status__period {
  font-weight: 600;
}

/* Still readable: the app bar gives a colour with enough contrast */
.time-control-status__period--unused {
  color: var(--weboc-app-bar-dimmed, var(--ui-muted));
  font-weight: 400;
}

/* Long names of presets are cut at about 16 characters, dates are not */
.time-control-status__name {
  max-width: 14ch;
  /* A button has no room for descenders, which are cut off here */
  line-height: 1.4;
}

.time-control-status__clock {
  flex-shrink: 0;
  gap: 0.25rem;
}

.other-time-zone {
  text-decoration: underline dashed;
  text-underline-offset: 4px;
}
</style>
