<template>
  <template v-if="panel">
    <h2
      v-if="isNameShownByToolbar"
      :id="panel.headingId"
      class="tw:sr-only"
      data-testid="dashboard-panel-name"
    >
      {{ panel.name.value }}
    </h2>
    <UiTooltip
      v-else
      :text="panel.name.value"
      :disabled="!isTruncated"
      type="label"
    >
      <template #activator="{ props: tooltipProps }">
        <h2
          v-bind="tooltipProps"
          :id="panel.headingId"
          ref="heading"
          class="dashboard-panel-title"
          :title="isTruncated ? panel.name.value : undefined"
          :tabindex="isTruncated ? 0 : undefined"
          data-testid="dashboard-panel-name"
        >
          {{ panel.name.value }}
        </h2>
      </template>
    </UiTooltip>
    <span
      v-if="time"
      class="dashboard-panel-time"
      :title="isTimeShort ? time.full : undefined"
      data-testid="dashboard-panel-time"
    >
      <span class="tw:sr-only">{{ time.full }}</span>
      <span aria-hidden="true">{{ isTimeShort ? time.short : time.full }}</span>
    </span>
  </template>
</template>

<script setup lang="ts">
/**
 * The name of a dashboard panel, as the heading that names its region, and
 * the valid time of what the panel shows. Put it at the start of the toolbar
 * of a display; outside a dashboard it renders nothing.
 */
import { computed, onScopeDispose, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useElementSize } from '@vueuse/core'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import { formatDisplayDateParts } from '@/lib/date/formatDisplayDate'
import { useDashboardPanel } from '@/services/useDashboardPanel'

interface Props {
  /**
   * The name the toolbar already shows, such as the layer of a map. When it
   * is the name of the panel, the heading is there for assistive technology
   * only.
   */
  shownName?: string | null
  /** The valid time of what the panel shows; leave out when it is not known */
  validTime?: Date | null
  /** The panel width in px from which the time is shown with its date */
  fullTimeFrom?: number
}

const props = withDefaults(defineProps<Props>(), {
  shownName: undefined,
  validTime: undefined,
  fullTimeFrom: 560,
})

const panel = useDashboardPanel()
// Outside a dashboard there is nothing to show or to translate
const t = panel ? useI18n().t : undefined
if (panel) onScopeDispose(panel.registerHeading())

const normalize = (text: string) => text.trim().toLocaleLowerCase()
const isNameShownByToolbar = computed(
  () =>
    !!panel &&
    !!props.shownName &&
    normalize(props.shownName) === normalize(panel.name.value),
)

// The name gives way first: the full name is then shown on hover and focus
const heading = useTemplateRef<HTMLElement>('heading')
const { width: headingWidth } = useElementSize(heading)
const isTruncated = computed(() => {
  const element = heading.value
  // Read the width, so a resize measures again
  return headingWidth.value >= 0 && !!element
    ? element.scrollWidth > element.clientWidth
    : false
})

const time = computed(() => {
  const date = props.validTime
  if (!t || !date || Number.isNaN(date.getTime())) return undefined
  const parts = formatDisplayDateParts(date, 'dateTimeZone')
  return {
    full: t('dashboard.validTime', {
      time: `${parts.date}${parts.time}${parts.zone}`,
    }),
    short: `${parts.time}${parts.zone}`,
  }
})
const isTimeShort = computed(
  () => (panel?.width.value ?? Infinity) < props.fullTimeFrom,
)
</script>

<style scoped>
.dashboard-panel-title {
  flex: 0 100 auto;
  min-width: 4ch;
  margin: 0;
  padding-inline: 0.5rem;
  overflow: hidden;
  font-size: var(--ui-font-size);
  font-weight: 600;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dashboard-panel-title:focus-visible {
  outline: 2px solid var(--ui-ring);
  outline-offset: -2px;
}

.dashboard-panel-time {
  flex: none;
  padding-inline-end: 0.5rem;
  color: var(--ui-muted);
  font-size: var(--ui-font-size);
  white-space: nowrap;
}
</style>
