<template>
  <div
    :aria-busy="runs.length === 0"
    class="tw:@container tw:shrink-0 tw:border-b tw:border-border tw:bg-surface tw:text-on-surface tw:text-(length:--ui-font-size)"
    data-testid="run-line"
  >
    <div
      class="tw:flex tw:min-h-(--ui-item-height) tw:items-center tw:gap-x-3 tw:overflow-hidden tw:px-2"
    >
      <!-- Says what the line is about to someone who cannot see where it is -->
      <span class="tw:sr-only">{{ t('runLine.label') }}</span>
      <RunLineEntry
        v-if="newest"
        :run="newest"
        :now="now"
        :show-index="runs.length > 1"
      />
      <template v-if="oldest">
        <RunLineEntry
          :run="oldest"
          :now="now"
          show-index
          class="tw:@max-6xl:hidden"
        />
        <!--
          Less room: the oldest run still says how old it is and whether it
          is current, so "Current" of the newest is not read as all there is
        -->
        <RunLineEntry
          :run="oldest"
          :now="now"
          show-index
          short
          class="tw:shrink-0 tw:@max-3xl:hidden tw:@6xl:hidden"
          data-testid="run-line-entry-short"
        />
      </template>
      <UiPopover v-if="runs.length > 1" :title="t('runLine.allRuns')">
        <template #activator="{ props: activator }">
          <UiButton
            v-bind="activator"
            variant="text"
            size="sm"
            class="tw:shrink-0"
            :class="hiddenCount === 0 ? 'tw:@3xl:hidden' : ''"
            data-testid="run-line-more"
          >
            <!-- A narrow window shows one run in the line -->
            <span class="tw:flex tw:items-center tw:gap-x-1 tw:@3xl:hidden">
              {{ t('runLine.moreRuns', { count: runs.length - 1 }) }}
              <RunLineWarning v-if="otherNonCurrent" />
            </span>
            <span
              v-if="hiddenCount > 0"
              class="tw:flex tw:items-center tw:gap-x-1 tw:@max-3xl:hidden"
            >
              {{ t('runLine.moreRuns', { count: hiddenCount }) }}
              <RunLineWarning v-if="hiddenNonCurrent" />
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
        <span class="tw:@max-xl:hidden">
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
 * newest and the oldest run; the others are in a list behind "+2 runs". With
 * less room the oldest run is short, and with still less it is in the list
 * too. The button to the list says when a run in it is not current.
 *
 * Without runs it keeps its height, so the window does not move when the
 * runs arrive.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import { selectShownRuns, type DisplayRun } from '@/lib/runs/displayRuns'
import RunLineEntry from './RunLineEntry.vue'
import RunLineWarning from './RunLineWarning.vue'

const props = defineProps<{
  /** The newest first */
  runs: DisplayRun[]
  now: Date
  /** A newer run of a shown workflow that has not finished */
  newerRun?: { hint: string } | null
}>()
const emit = defineEmits<{ 'open-task-overview': [] }>()

const { t } = useI18n()
const selection = computed(() => selectShownRuns(props.runs))
const newest = computed(() => selection.value.shown.at(0))
const oldest = computed(() => selection.value.shown.at(1))
const hiddenCount = computed(() => selection.value.hiddenCount)
// A run that is not in the line and is not current is said on the button
// to the list, so "Current" of the newest run is not read as all there is
const hiddenNonCurrent = computed(() =>
  props.runs.some(
    (run) =>
      run !== newest.value && run !== oldest.value && run.isCurrent === false,
  ),
)
const otherNonCurrent = computed(() =>
  props.runs.some((run) => run !== newest.value && run.isCurrent === false),
)
const runsByIndex = computed(() =>
  props.runs.toSorted((a, b) => (a.index ?? Infinity) - (b.index ?? Infinity)),
)
</script>
