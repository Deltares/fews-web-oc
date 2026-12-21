<template>
  <UiFilterSelect
    v-model="selectedTaskStatuses"
    :items="taskStatusOptions"
    :label="t('taskStatus.status')"
  />
</template>
<script setup lang="ts">
import {
  getAllTaskStatusCategories,
  getTaskStatusesForCategories,
  getTaskStatusLabelKey,
  TaskStatus,
} from '@/lib/taskruns'

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiFilterSelect from '@/components/ui/select/UiFilterSelect.vue'

const selectedTaskStatuses = defineModel<TaskStatus[]>({ required: true })

const { t } = useI18n()

const taskStatusOptions = computed(() =>
  getAllTaskStatusCategories().flatMap((category) =>
    getTaskStatusesForCategories([category]).map((value) => ({
      id: value,
      title: t(getTaskStatusLabelKey(value)),
      value,
      group: t(getTaskStatusLabelKey(category)),
    })),
  ),
)
</script>
