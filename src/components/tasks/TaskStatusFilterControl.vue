<template>
  <BaseTaskFilterControl
    v-model="selectedTaskStatuses"
    :items="taskStatusOptions"
    label="Status"
  />
</template>
<script setup lang="ts">
import {
  getAllTaskStatusCategories,
  getTaskStatusesForCategories,
  getTaskStatusCategoryName,
  TaskStatus,
} from '@/lib/taskruns'

import BaseTaskFilterControl from '@/components/tasks/BaseTaskFilterControl.vue'

const selectedTaskStatuses = defineModel<TaskStatus[]>({ required: true })

const taskStatusOptions = getAllTaskStatusCategories().flatMap((category) =>
  getTaskStatusesForCategories([category]).map((value) => ({
    id: value,
    title: value[0].toUpperCase() + value.slice(1),
    value,
    group: getTaskStatusCategoryName(category),
  })),
)
</script>
