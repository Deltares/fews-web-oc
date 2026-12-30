<template>
  <!--
    Only the name gets smaller than its text, and it cuts itself off. When
    the entry has less room than the rest needs, it cuts off what does not
    fit: nothing is drawn over what is next to the entry. The run line sees
    that and shows less.
  -->
  <span
    class="tw:flex tw:items-center tw:overflow-hidden tw:whitespace-nowrap"
    :class="[
      compact ? 'tw:gap-x-1' : 'tw:gap-x-1.5',
      wrap || multiline ? 'tw:flex-wrap' : '',
      canShrink || multiline ? 'tw:min-w-0' : 'tw:shrink-0',
    ]"
    :data-testid="id(testId)"
    data-run-entry
    :data-current="run.isCurrent"
    :title="isInFull ? undefined : `${namePrefix}${t0}`"
  >
    <span
      v-if="hasIndex"
      class="tw:shrink-0 tw:text-muted"
      :data-testid="id('run-line-index')"
    >
      [{{ run.index }}]
    </span>
    <template v-if="run.name && !short">
      <span
        class="tw:font-semibold"
        :class="nameClass"
        :title="run.name"
        :data-testid="id('run-line-name')"
      >
        {{ run.name }}
      </span>
      <span v-if="showName" aria-hidden="true" class="tw:shrink-0 tw:text-muted"
        >·</span
      >
    </template>
    <template v-if="run.isWhatIf">
      <span class="tw:shrink-0" :data-testid="id('run-line-what-if')">
        {{ t('runNotice.whatIf') }}
      </span>
      <span v-if="!compact" aria-hidden="true" class="tw:shrink-0 tw:text-muted"
        >·</span
      >
    </template>
    <span v-if="showT0" class="tw:shrink-0" :data-testid="id('run-line-t0')">
      {{ shownT0 }}
    </span>
    <span
      v-if="(showT0 || hasIndex) && !compact"
      aria-hidden="true"
      class="tw:shrink-0 tw:text-muted"
      >·</span
    >
    <span class="tw:shrink-0" :data-testid="id('run-line-age')">
      {{ age }}
    </span>
    <template v-if="status">
      <span v-if="!compact" aria-hidden="true" class="tw:shrink-0 tw:text-muted"
        >·</span
      >
      <span
        class="tw:flex tw:shrink-0 tw:items-center tw:gap-x-1"
        :class="run.isCurrent ? '' : 'tw:font-semibold'"
        :title="status"
        :data-testid="id('run-line-status')"
      >
        <UiIcon
          :name="
            run.isCurrent ? 'mdi-check-circle-outline' : 'mdi-alert-outline'
          "
          :color="run.isCurrent ? undefined : 'warning'"
          size="sm"
        />
        <!-- Without room the icon alone; the text stays for readers -->
        <span :class="statusText ? '' : 'tw:sr-only'">{{ status }}</span>
      </span>
    </template>
  </span>
</template>

<script setup lang="ts">
/** One run in the run line: name, T0, age and whether it is current. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import type { DisplayRun } from '@/lib/runs/displayRuns'
import {
  formatRunAge,
  formatRunShortT0,
  formatRunStatus,
  formatRunT0,
} from '@/lib/runs/format'

// A name up to this length is not cut off while names have room
const FULL_NAME_LENGTH = 16
// A name up to this length is not worth cutting off
const SHORT_NAME_LENGTH = 6

const props = withDefaults(
  defineProps<{
    run: DisplayRun
    now: Date
    /** The run index of the series names, for a display with several runs */
    showIndex?: boolean
    /** Wrap in place of cutting off the name, for a list */
    wrap?: boolean
    /**
     * Only the index, the age and the status, for a second run in a window
     * that has no room for all of it. A run without index keeps its T0.
     */
    short?: boolean
    /**
     * How much room the name gets: all of it up to some length, a few
     * characters, or none. The name stays for readers.
     */
    name?: 'full' | 'short' | 'hidden'
    /** T0 without its year, where its age leaves no doubt about that */
    withoutYear?: boolean
    /** The text of the status next to its icon */
    statusText?: boolean
    /** Over more lines when even the least does not fit in one */
    multiline?: boolean
    /** The copy for measuring: nothing that tests look for */
    probe?: boolean
    testId?: string
    /** Without the dots between the parts, for the least room */
    compact?: boolean
  }>(),
  { name: 'full', statusText: true, testId: 'run-line-entry' },
)

const { t, locale } = useI18n()
const id = (name: string) => (props.probe ? undefined : name)
const t0 = computed(() => formatRunT0(props.run, t, locale.value))
const shownT0 = computed(() =>
  props.withoutYear
    ? formatRunShortT0(props.run, props.now, t, locale.value)
    : t0.value,
)
const age = computed(() => formatRunAge(props.run, props.now, t))
const status = computed(() => formatRunStatus(props.run, t))

const hasIndex = computed(
  () => props.showIndex && props.run.index !== undefined,
)
// Without an index, T0 says which run a short entry is
const showT0 = computed(() => !props.short || !hasIndex.value)
const showName = computed(
  () => !!props.run.name && !props.short && props.name !== 'hidden',
)
const isInFull = computed(
  () => showName.value && showT0.value && shownT0.value === t0.value,
)
const namePrefix = computed(() =>
  props.run.name ? `${props.run.name} · ` : '',
)
// The least room the name keeps, in characters; undefined for all of it
const nameMinimum = computed(() => {
  if (!showName.value || props.wrap) return undefined
  const length = props.run.name.length
  if (props.name === 'short') {
    return length > SHORT_NAME_LENGTH ? 4 : undefined
  }
  return length > FULL_NAME_LENGTH ? FULL_NAME_LENGTH : undefined
})
// Only an entry with a name that can be cut off gives way to the rest
const canShrink = computed(() => nameMinimum.value !== undefined)
const nameClass = computed(() => {
  if (props.wrap) return 'tw:whitespace-normal'
  if (props.name === 'hidden') return 'tw:sr-only'
  if (nameMinimum.value === undefined) return 'tw:shrink-0'
  return nameMinimum.value === 4
    ? 'tw:min-w-[4ch] tw:truncate'
    : 'tw:min-w-[16ch] tw:truncate'
})
</script>
