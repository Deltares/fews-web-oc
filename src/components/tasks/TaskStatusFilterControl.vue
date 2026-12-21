<template>
  <BaseTaskFilterControl
    v-model="selectedTaskStatuses"
    :items="taskStatusOptions"
    label="Status"
    @update:model-value="updateSelectedCategories"
  >
    <template #actions>
      <div class="tw:flex tw:flex-wrap tw:gap-1">
        <UiButton
          v-for="category in getAllTaskStatusCategories()"
          :key="category"
          variant="outlined"
          :active="selectedCategories.includes(category)"
          :aria-pressed="selectedCategories.includes(category)"
          @click="updateSelectedTaskStatus(category)"
        >
          {{ getTaskStatusCategoryName(category) }}
        </UiButton>
      </div>
    </template>
  </BaseTaskFilterControl>
</template>
<script setup lang="ts">
import UiButton from '@/components/ui/button/UiButton.vue'
import { ref } from 'vue'

import {
  getAllTaskStatusCategories,
  getExhaustiveTaskStatusCategories,
  getTaskStatusesForCategories,
  getTaskStatusCategoryName,
  TaskStatus,
  TaskStatusCategory,
} from '@/lib/taskruns'

import BaseTaskFilterControl from '@/components/tasks/BaseTaskFilterControl.vue'

const selectedTaskStatuses = defineModel<TaskStatus[]>({ required: true })
const selectedCategories = ref<TaskStatusCategory[]>([])

interface TaskStatusItem {
  id: string
  title: string
  value: TaskStatus
}
const taskStatusOptions: TaskStatusItem[] = Object.values(TaskStatus).map(
  (value) => {
    // Capitalise the first letter of the value to get a human-readable title.
    const title = value[0].toUpperCase() + value.slice(1)
    return {
      id: value,
      title,
      value,
    }
  },
)
// Initialise the group selections based on the initially selected task
// statuses.
updateSelectedCategories(selectedTaskStatuses.value)

// Update the selected task status groups when the user selects or deselects
// individual statuses.
function updateSelectedCategories(newStatuses: TaskStatus[]): void {
  if (newStatuses.length === taskStatusOptions.length) {
    selectedCategories.value = []
  } else {
    selectedCategories.value = getExhaustiveTaskStatusCategories(newStatuses)
  }
}

function updateSelectedTaskStatus(category: TaskStatusCategory): void {
  selectedCategories.value = selectedCategories.value.includes(category)
    ? selectedCategories.value.filter((item) => item !== category)
    : [...selectedCategories.value, category]
  if (selectedCategories.value.length === 0) {
    selectedTaskStatuses.value = Object.values(TaskStatus)
    return
  }

  selectedTaskStatuses.value = getTaskStatusesForCategories(
    selectedCategories.value,
  )
}
</script>
