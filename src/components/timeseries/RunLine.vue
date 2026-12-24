<template>
  <div
    :aria-busy="runs.length === 0"
    class="tw:shrink-0 tw:border-b tw:border-border tw:bg-surface tw:text-on-surface tw:text-(length:--ui-font-size)"
    data-testid="run-line"
  >
    <div
      ref="row"
      class="tw:flex tw:min-h-(--ui-item-height) tw:items-center tw:overflow-hidden tw:px-2"
      :class="[
        level >= Level.Compact ? 'tw:gap-x-1' : 'tw:gap-x-3',
        level >= Level.Wrap ? 'tw:flex-wrap' : '',
      ]"
      :data-level="level"
    >
      <!-- Says what the line is about to someone who cannot see where it is -->
      <span class="tw:sr-only">{{ t('runLine.label') }}</span>
      <RunLineEntry
        v-if="newest"
        :run="newest"
        :now="now"
        :show-index="runs.length > 1"
        :name="nameRoom"
        :status-text="level < Level.Icons"
        :compact="level >= Level.Compact"
        :multiline="level >= Level.Wrap"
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
        :data-testid="
          level >= Level.Short ? 'run-line-entry-short' : 'run-line-entry'
        "
      />
      <UiPopover v-if="listCount > 0" :title="t('runLine.allRuns')">
        <template #activator="{ props: activator }">
          <UiButton
            v-bind="activator"
            variant="text"
            size="sm"
            class="tw:shrink-0"
            :aria-label="moreLabel"
            data-testid="run-line-more"
          >
            <span class="tw:flex tw:items-center tw:gap-x-1">
              {{ level >= Level.Compact ? `+${listCount}` : moreText }}
              <RunLineWarning
                v-if="listHasNonCurrent"
                :text="level < Level.Icons"
              />
            </span>
          </UiButton>
        </template>
        <ul class="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-y-1 tw:p-0">
          <li v-for="run in runsByIndex" :key="run.key">
            <RunLineEntry :run="run" :now="now" show-index wrap />
          </li>
        </ul>
      </UiPopover>
      <UiButton
        v-if="newerRun"
        variant="text"
        size="sm"
        prepend-icon="mdi-cog-sync-outline"
        class="tw:ms-auto tw:shrink-0 tw:text-primary!"
        :aria-label="t('runLine.newerRunInProgress')"
        :title="newerRun.hint"
        data-testid="run-line-newer"
        @click="emit('open-task-overview')"
      >
        <span v-if="level < Level.LinkIcon">
          {{ t('runLine.newerRunInProgress') }}
        </span>
      </UiButton>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * One line that says which runs a time series window shows: name of the
 * workflow or model, T0, age and whether the run is current. Shows the
 * newest and the oldest run; the others are in a list behind "+2 runs". The
 * button to the list says when a run in it is not current.
 *
 * The line shows as much as fits. It starts with everything and takes one
 * step back as long as its content is wider than the line, see `Level`. The
 * line and its entries cut off what does not fit, so parts are never drawn
 * over each other; the steps back see to it that nothing is cut off.
 *
 * Without runs it keeps its height, so the window does not move when the
 * runs arrive.
 */
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useResizeObserver } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import { selectShownRuns, type DisplayRun } from '@/lib/runs/displayRuns'
import RunLineEntry from './RunLineEntry.vue'
import RunLineWarning from './RunLineWarning.vue'

/** What the line gives up for room, in this order. */
const Level = {
  Full: 0,
  /** The link to the task overview is its icon */
  LinkIcon: 1,
  /** The oldest run is index, age and status */
  Short: 2,
  /** Names are cut off to a few characters */
  ShortNames: 3,
  /** The oldest run is in the list */
  List: 4,
  /** The status and the warning are their icon */
  Icons: 5,
  /** No names */
  NoNames: 6,
  /** No dots between the parts, less room between them, "+2" for "+2 runs" */
  Compact: 7,
  /** More than one line: all of the above still does not fit */
  Wrap: 8,
} as const

const props = defineProps<{
  /** The newest first */
  runs: DisplayRun[]
  now: Date
  /** A newer run of a shown workflow that has not finished */
  newerRun?: { hint: string } | null
}>()
const emit = defineEmits<{ 'open-task-overview': [] }>()

const { t, locale } = useI18n()
const selection = computed(() => selectShownRuns(props.runs))
const newest = computed(() => selection.value.shown.at(0))
const oldest = computed(() => selection.value.shown.at(1))

const row = useTemplateRef<HTMLElement>('row')
const level = ref<number>(Level.Full)
const nameRoom = computed(() => {
  if (level.value >= Level.NoNames) return 'hidden'
  return level.value >= Level.ShortNames ? 'short' : 'full'
})

let fits = 0
/** Finds the first level at which the content is not wider than the line. */
async function fit(): Promise<void> {
  const current = ++fits
  for (let next: number = Level.Full; next <= Level.Wrap; next++) {
    level.value = next
    await nextTick()
    const element = row.value
    // A later call took over, or the line is gone
    if (current !== fits || !element) return
    if (!isTooWide(element)) return
  }
}

/** The line, or an entry that had to give way to the rest of the line. */
function isTooWide(element: HTMLElement): boolean {
  const entries = element.querySelectorAll(':scope > [data-run-entry]')
  return [element, ...entries].some(
    (part) => part.scrollWidth > part.clientWidth,
  )
}

let width = -1
useResizeObserver(row, ([entry]) => {
  // Not for the height: that changes with the level
  if (entry.contentRect.width === width) return
  width = entry.contentRect.width
  void fit()
})
watch([() => props.runs, () => props.now, () => props.newerRun, locale], fit, {
  flush: 'post',
})
onMounted(fit)

// The runs that are only in the list
const listCount = computed(() => {
  const inLine = oldest.value && level.value < Level.List ? 2 : 1
  return Math.max(props.runs.length - inLine, 0)
})
// A run that is not in the line and is not current is said on the button
// to the list, so "Current" of the newest run is not read as all there is
const listHasNonCurrent = computed(() =>
  props.runs.some(
    (run) =>
      run.isCurrent === false &&
      run !== newest.value &&
      (run !== oldest.value || level.value >= Level.List),
  ),
)
const moreText = computed(() =>
  t('runLine.moreRuns', { count: listCount.value }),
)
// The name of the button, also when it shows less than this
const moreLabel = computed(() =>
  listHasNonCurrent.value
    ? `${moreText.value}, ${t('workflow.nonCurrent')}`
    : moreText.value,
)
const runsByIndex = computed(() =>
  props.runs.toSorted((a, b) => (a.index ?? Infinity) - (b.index ?? Infinity)),
)
</script>
