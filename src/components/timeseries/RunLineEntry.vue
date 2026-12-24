<template>
  <span
    class="tw:flex tw:min-w-0 tw:items-center tw:gap-x-1.5"
    :class="wrap ? 'tw:flex-wrap' : 'tw:whitespace-nowrap'"
    data-testid="run-line-entry"
    :data-current="run.isCurrent"
    :title="short ? `${run.name ? run.name + ' · ' : ''}${t0}` : undefined"
  >
    <span
      v-if="showIndex && run.index !== undefined"
      class="tw:shrink-0 tw:text-muted"
    >
      [{{ run.index }}]
    </span>
    <template v-if="run.name && !short">
      <!--
        Gives way before T0: with this shrink factor T0 keeps its width until
        the name is at its minimum. In a small window with several runs the
        name is only in the list of runs.
      -->
      <span
        class="tw:font-semibold"
        :class="[
          wrap ? '' : 'tw:min-w-[4ch] tw:shrink-[1000000] tw:truncate',
          !wrap && showIndex ? 'tw:@max-sm:hidden' : '',
        ]"
        :title="run.name"
      >
        {{ run.name }}
      </span>
      <span
        aria-hidden="true"
        class="tw:shrink-0 tw:text-muted"
        :class="!wrap && showIndex ? 'tw:@max-sm:hidden' : ''"
        >·</span
      >
    </template>
    <span
      v-if="!short"
      :class="wrap ? '' : 'tw:min-w-[6ch] tw:truncate'"
      :title="t0"
      data-testid="run-line-t0"
    >
      {{ t0 }}
    </span>
    <span
      v-if="!short || (showIndex && run.index !== undefined)"
      aria-hidden="true"
      class="tw:shrink-0 tw:text-muted"
      >·</span
    >
    <span class="tw:shrink-0 tw:whitespace-nowrap" data-testid="run-line-age">
      {{ age }}
    </span>
    <template v-if="status">
      <span aria-hidden="true" class="tw:shrink-0 tw:text-muted">·</span>
      <span
        class="tw:flex tw:shrink-0 tw:items-center tw:gap-x-1"
        :class="run.isCurrent ? '' : 'tw:font-semibold'"
        :title="status"
        data-testid="run-line-status"
      >
        <UiIcon
          :name="
            run.isCurrent ? 'mdi-check-circle-outline' : 'mdi-alert-outline'
          "
          :color="run.isCurrent ? undefined : 'warning'"
          size="sm"
        />
        <!-- The icon alone in a narrow window; the text stays for readers -->
        <span :class="wrap || short ? '' : 'tw:@max-md:sr-only'">
          {{ status }}
        </span>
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
import { formatRunAge, formatRunStatus, formatRunT0 } from '@/lib/runs/format'

const props = defineProps<{
  run: DisplayRun
  now: Date
  /** The run index of the series names, for a display with several runs */
  showIndex?: boolean
  /** Wrap in place of cutting off, for a list */
  wrap?: boolean
  /**
   * Only the index, the age and the status with its text, for a second run
   * in a window that has no room for all of it. Name and T0 are in the list.
   */
  short?: boolean
}>()

const { t, locale } = useI18n()
const t0 = computed(() => formatRunT0(props.run, t, locale.value))
const age = computed(() => formatRunAge(props.run, props.now, t))
const status = computed(() => formatRunStatus(props.run, t))
</script>
