<template>
  <div
    ref="row"
    tabindex="-1"
    class="tw:isolate tw:flex tw:items-start tw:overflow-hidden tw:pe-2 tw:outline-none"
    :class="gap"
    :data-level="probe ? undefined : level"
  >
    <!-- What the line says. It shows less or wraps beside the switches, which
         stay where they are. It cuts off what does not fit, so the room at the
         start is in it, for the touch area of a button there -->
    <div
      class="tw:relative tw:flex tw:min-h-(--ui-item-height) tw:min-w-0 tw:flex-auto tw:items-center tw:overflow-hidden tw:ps-2"
      :class="[gap, level >= Level.Wrap ? 'run-line-wrap tw:flex-wrap' : '']"
      data-run-text
    >
      <!-- Says what the line is about to someone who cannot see where it is -->
      <span class="tw:sr-only">{{ t('runLine.label') }}</span>
      <RunLineEntry
        v-if="newest"
        :run="newest"
        :now="now"
        :show-index="showIndex"
        :name="nameRoom"
        :without-year="level >= Level.NoYear"
        :status-text="level < Level.Icons"
        :compact="level >= Level.Compact"
        :multiline="level >= Level.Wrap"
        :probe="probe"
      />
      <!--
        With less room the oldest run is short: it still says how old it is
        and whether it is current, so "Current" of the newest run is not read
        as all there is
      -->
      <RunLineEntry
        v-if="oldest && level < Level.List"
        :run="oldest"
        :now="now"
        show-index
        :short="level >= Level.Short"
        :name="nameRoom"
        :without-year="level >= Level.NoYear"
        :probe="probe"
        :test-id="
          level >= Level.Short ? 'run-line-entry-short' : 'run-line-entry'
        "
      />
      <!-- In more than one line the buttons stay together: with one in each
           line both lines are as high as a button -->
      <div
        :class="
          level >= Level.Wrap
            ? 'tw:ms-auto tw:flex tw:flex-auto tw:items-center tw:gap-x-1'
            : 'tw:contents'
        "
      >
        <template v-if="hasList">
          <!-- The copy for measuring has the button without its list -->
          <UiButton
            v-if="probe"
            variant="text"
            size="sm"
            class="tw:shrink-0"
            :class="[morePadding, INSET_RING]"
            :aria-label="moreLabel"
          >
            <RunLineMore
              :text="moreShown"
              :warnings="moreWarnings"
              :warning-text="level < Level.Icons"
              probe
            />
          </UiButton>
          <UiPopover
            v-else
            v-model:open="isListOpen"
            :title="t('runLine.allRuns')"
          >
            <template #activator="{ props: activator }">
              <UiButton
                v-bind="activator"
                variant="text"
                size="sm"
                class="tw:shrink-0"
                :class="[morePadding, INSET_RING]"
                :aria-label="moreLabel"
                data-testid="run-line-more"
              >
                <RunLineMore
                  :text="moreShown"
                  :warnings="moreWarnings"
                  :warning-text="level < Level.Icons"
                />
              </UiButton>
            </template>
            <ul
              class="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-y-1 tw:p-0"
            >
              <li v-for="run in runsByIndex" :key="run.key">
                <RunLineEntry :run="run" :now="now" show-index wrap />
              </li>
              <li
                v-for="{ taskRunId, reason, run } in missingPicks"
                :key="`missing-${taskRunId}`"
                data-testid="run-line-missing"
              >
                {{ run ? getRunName(run) : taskRunId }} ·
                <span class="tw:text-muted">{{ t(REASONS[reason]) }}</span>
              </li>
            </ul>
          </UiPopover>
        </template>
        <UiButton
          v-if="newerRun"
          variant="text"
          size="sm"
          prepend-icon="mdi-cog-sync-outline"
          class="tw:ms-auto tw:shrink-0 tw:text-primary!"
          :class="INSET_RING"
          :aria-label="t('runLine.newerRunInProgress')"
          :title="newerRun.hint"
          :data-testid="probe ? undefined : 'run-line-newer'"
          @click="emit('open-task-overview')"
        >
          <span v-if="level < Level.LinkIcon">
            {{ t('runLine.newerRunInProgress') }}
          </span>
        </UiButton>
      </div>
    </div>
    <!-- The spinner in the button says nothing to a screen reader, and a note
         that appears with its text is not read -->
    <output v-if="previousRun && !probe" class="tw:sr-only">{{
      previousRunText
    }}</output>
    <!-- "Previous run" is at the end, so it does not move when the other one
         appears or the line says more -->
    <div
      v-if="previousRun || comparison"
      class="run-line-switches tw:flex tw:min-h-(--ui-item-height) tw:shrink-0 tw:items-center tw:gap-x-1"
      :class="{ 'run-line-switches--wide': wide }"
    >
      <RunLineSwitch
        v-if="comparison"
        icon="mdi-table"
        :label="t('runComparison.show')"
        :is-on="comparison.isOn"
        :text="switchText"
        :data-testid="probe ? undefined : 'run-line-comparison'"
        @click="emit('toggle-comparison')"
      />
      <RunLineSwitch
        v-if="previousRun"
        icon="mdi-history"
        :label="t('previousRun.show')"
        :is-on="previousRun.isOn"
        :text="switchText"
        :busy="previousRun.isBusy && !probe"
        :data-testid="probe ? undefined : 'run-line-previous'"
        @click="emit('toggle-previous-run')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * The content of the run line at one level of detail, see `RunLineLevel`.
 * The run line shows one row, and has a second one that nobody sees or
 * reads to find the level that fits.
 */
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import { selectShownRuns, type DisplayRun } from '@/lib/runs/displayRuns'
import type { MissingPick } from '@/lib/runs/missingPicks'
import { useRunName } from '@/services/useRunName'
import RunLineEntry from './RunLineEntry.vue'
import RunLineMore from './RunLineMore.vue'
import RunLineSwitch from './RunLineSwitch.vue'
import type { PreviousRunMessage } from '@/services/usePreviousRun'
import { RunLineLevel as Level } from './runLineLevel'

const props = defineProps<{
  /** The newest first */
  runs: DisplayRun[]
  /** The picks that the display shows nothing of */
  missingPicks?: MissingPick[]
  now: Date
  /** A newer run of a shown workflow that has not finished */
  newerRun?: { hint: string } | null
  /** The switch that picks the previous run, when there can be one */
  previousRun?: {
    isOn: boolean
    isBusy?: boolean
    message?: PreviousRunMessage
  } | null
  /** The switch for the comparison of the runs, when there is one */
  comparison?: { isOn: boolean } | null
  level: number
  /** The run index of the series names, also for a single run */
  showIndex: boolean
  /** In the toolbar of the window, with what is next to it */
  inBar?: boolean
  /** With room between the switches for a touch area of 44px each */
  wide?: boolean
  /** The copy for measuring: no list, and nothing that tests look for */
  probe?: boolean
}>()
const emit = defineEmits<{
  'open-task-overview': []
  'toggle-previous-run': []
  'toggle-comparison': []
}>()

const { t } = useI18n()
const { getRunName } = useRunName()
const REASONS = {
  gone: 'workflow.runGone',
  failed: 'workflow.runNotLoaded',
  noData: 'workflow.noDataHere',
}
const selection = computed(() => selectShownRuns(props.runs))
const newest = computed(() => selection.value.shown.at(0))
const oldest = computed(() => selection.value.shown.at(1))

const nameRoom = computed(() => {
  if (props.level >= Level.NoNames) return 'hidden'
  return props.level >= Level.ShortNames ? 'short' : 'full'
})

const gap = computed(() =>
  props.level >= Level.Compact ? 'tw:gap-x-1' : 'tw:gap-x-3',
)

// The text of the line cuts off what is outside it, also the ring of a button
// with the focus. So that ring is drawn inside the button
const INSET_RING = 'tw:focus-visible:-outline-offset-2!'

// In a toolbar the width of the line follows from what it says, so that cannot
// decide on the text of the switches as it does for a line of its own
const switchText = computed(() => {
  if (!props.inBar) return 'auto'
  return props.level >= Level.LinkIcon ? 'hidden' : 'shown'
})

// Without room the button to the list is narrower
const morePadding = computed(() =>
  props.level >= Level.Compact ? 'tw:px-1!' : '',
)

const previousRunText = computed(() => {
  const { isBusy, message } = props.previousRun ?? {}
  if (isBusy) return t('common.loading')
  if (!message) return ''
  return t(
    `previousRun.state.${message.type}`,
    message.type === 'notInRun' ? { series: message.series } : {},
  )
})

// The runs that are only in the list
const listCount = computed(() => {
  const inLine = oldest.value && props.level < Level.List ? 2 : 1
  return Math.max(props.runs.length - inLine, 0)
})
// A run that is not in the line and is not current is said on the button
// to the list, so "Current" of the newest run is not read as all there is
const listHasNonCurrent = computed(() =>
  props.runs.some(
    (run) =>
      run.isCurrent === false &&
      run !== newest.value &&
      (run !== oldest.value || props.level >= Level.List),
  ),
)
const hasList = computed(
  () => listCount.value > 0 || !!props.missingPicks?.length,
)
const moreText = computed(() =>
  listCount.value > 0 ? t('runLine.moreRuns', { count: listCount.value }) : '',
)
const moreShown = computed(() =>
  moreText.value && props.level >= Level.Compact
    ? `+${listCount.value}`
    : moreText.value,
)
const missingText = computed(() => {
  const reasons = (props.missingPicks ?? []).map(({ reason }) => reason)
  const count = reasons.length
  if (count === 0) return ''
  const key = new Set(reasons).size > 1 ? 'several' : reasons[0]
  return t(`runLine.missing.${key}`, { count })
})
const moreWarnings = computed(() =>
  [
    listHasNonCurrent.value ? t('workflow.nonCurrent') : '',
    missingText.value,
  ].filter(Boolean),
)
// The name of the button, also when it shows less than this
const moreLabel = computed(() =>
  [moreText.value, ...moreWarnings.value].filter(Boolean).join(', '),
)
const runsByIndex = computed(() =>
  props.runs.toSorted((a, b) => (a.index ?? Infinity) - (b.index ?? Infinity)),
)

// With more room the oldest run is in the line again, and the button to the
// list of two runs goes. Focus that was on it or in its list stays in the
// line, in place of nowhere.
const row = useTemplateRef<HTMLElement>('row')
const isListOpen = ref(false)
let hadFocus = false
watch(hasList, (hasList) => {
  hadFocus =
    !hasList &&
    (isListOpen.value || !!row.value?.contains(document.activeElement))
})
watch(
  hasList,
  async (hasList) => {
    if (hasList || !hadFocus || props.probe) return
    isListOpen.value = false
    await nextTick()
    keepFocus()
    // The list gives focus back to its button, which is gone by now
    requestAnimationFrame(keepFocus)
  },
  { flush: 'post' },
)

function keepFocus(): void {
  const active = document.activeElement
  if (!active || active === document.body) row.value?.focus()
}
</script>

<style scoped>
/* The areas of two switches of 32px meet in the middle between them */
.run-line-switches--wide {
  column-gap: max(
    0.25rem,
    calc(var(--ui-target-size) - var(--ui-control-height-sm))
  );
}

/* Without that room each has the half of what is between them */
.run-line-switches:not(.run-line-switches--wide)
  > :deep(button:not(:only-child))::before {
  --outside: calc(-1 * min(6px, var(--ui-target-size)));
  --between: calc(-1 * min(2px, var(--ui-target-size)));
  inset: var(--outside) var(--between) var(--outside) var(--outside);
  width: auto;
  min-width: 0;
  height: auto;
  min-height: 0;
  translate: none;
}

.run-line-switches:not(.run-line-switches--wide)
  > :deep(button:last-child:not(:only-child))::before {
  inset-inline: var(--between) var(--outside);
}

/* What is drawn of a button is its own, over the area of the next one */
[data-run-text] :deep(button)::after {
  position: absolute;
  inset: 0;
  z-index: 1;
  content: '';
}

/* In more than one line a button is in the first or the last one, which are
   less than 44px high. The area goes on up and down, as far as the text does:
   there can be buttons of the chart below it */
.run-line-wrap :deep(button)::before {
  height: calc(100% + 2 * min(12px, var(--ui-target-size)));
}
</style>
