<template>
  <UiCard
    ref="row"
    variant="outlined"
    :data-task-run-id="pick.taskRunId"
    class="tw:flex tw:flex-row! tw:items-center tw:gap-2 tw:px-1 tw:py-1 tw:text-sm"
  >
    <UiCheckbox
      model-value
      :style="getCheckboxColors(ownColor)"
      :aria-label="t('workflow.visualizeRunInCharts', { run: name })"
      :title="t('workflow.visualizeInCharts')"
      :data-list-action="''"
      :tabindex="tabbable ? undefined : -1"
      @update:model-value="emit('remove')"
    />
    <RunMark :task-run-id="pick.taskRunId" :color="color" />
    <div class="tw:min-w-0 tw:flex-1">
      <!-- With the id: there can be more of these rows -->
      <output class="tw:block">
        {{ text }}
        <span
          class="tw:block tw:truncate tw:text-xs tw:text-muted"
          :title="pick.taskRunId"
          >{{ pick.taskRunId }}</span
        >
      </output>
      <div v-if="pick.state === 'gone'" class="tw:text-xs tw:text-muted">
        {{ t('workflow.runGoneHint') }}
      </div>
    </div>
    <UiButton
      v-if="pick.state === 'failed' || pick.state === 'retrying'"
      :loading="pick.state === 'retrying'"
      size="sm"
      variant="outlined"
      :tabindex="tabbable ? undefined : -1"
      @click="emit('retry')"
      >{{ t('charts.tryAgain') }}</UiButton
    >
  </UiCard>
</template>

<script setup lang="ts">
/** A picked run from an address, of which only the id is known */
import { computed, useTemplateRef, type ComponentPublicInstance } from 'vue'
import { useI18n } from 'vue-i18n'
import RunMark from '@/components/timeseries/RunMark.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiCard from '@/components/ui/card/UiCard.vue'
import UiCheckbox from '@/components/ui/field/UiCheckbox.vue'
import { getCheckboxColors, useRunColor } from '@/services/useRunColor'
import { useTaskRunColorsStore } from '@/stores/taskRunColors'
import type { UnknownPick } from '@/stores/taskRuns'

const { pick, tabbable = true } = defineProps<{
  pick: UnknownPick
  /** Whether the controls of the row are in the tab order */
  tabbable?: boolean
}>()
const emit = defineEmits<{ remove: []; retry: [] }>()

const { t } = useI18n()
const colors = useTaskRunColorsStore()
const color = computed(() => colors.getColor(pick.taskRunId))
const row = useTemplateRef<ComponentPublicInstance>('row')
const ownColor = useRunColor(color, () => row.value?.$el)

const TEXTS = {
  loading: 'workflow.runLoading',
  failed: 'workflow.runNotLoaded',
  retrying: 'workflow.runLoading',
  gone: 'workflow.runGone',
}
const text = computed(() => t(TEXTS[pick.state]))
const name = computed(() => `${text.value}, ${pick.taskRunId}`)
</script>
