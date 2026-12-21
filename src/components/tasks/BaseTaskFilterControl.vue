<template>
  <div class="tw:ms-2 tw:flex tw:items-center">
    <UiIconButton
      v-if="!isAllSelected"
      icon="mdi-filter-remove"
      :label="'Clear ' + label + ' filter'"
      @click="selectAll"
    />
    <UiPopover :label="label">
      <template #activator="{ props: trigger }">
        <UiButton
          v-bind="trigger"
          variant="tonal"
          :active="!isAllSelected"
          :prepend-icon="isAllSelected ? 'mdi-filter-plus' : undefined"
          append-icon="mdi-chevron-down"
        >
          {{ label }}
        </UiButton>
      </template>
      <div class="tw:flex tw:max-h-100 tw:flex-col tw:gap-1 tw:overflow-y-auto">
        <slot name="actions">
          <UiCheckbox
            label="Select All"
            :model-value="isSomeSelected ? 'indeterminate' : isAllSelected"
            @update:model-value="toggleSelectAll"
          />
        </slot>
        <hr class="tw:border-border" />
        <div
          v-for="item in sortedItems"
          :key="item.id"
          class="tw:flex tw:items-center tw:gap-2"
        >
          <UiCheckbox
            class="tw:grow"
            :label="item.title"
            :model-value="selectedValues.includes(item.value)"
            @update:model-value="toggleValue(item.value)"
          />
          <UiIcon v-if="item.isPreferred" name="mdi-star" />
        </div>
      </div>
    </UiPopover>
  </div>
</template>

<script setup lang="ts" generic="T">
import UiCheckbox from '@/components/ui/field/UiCheckbox.vue'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { computed } from 'vue'

interface SelectItem {
  id: string
  title: string
  value: T
  isPreferred?: boolean
}

interface Props {
  label: string
  items: SelectItem[]
  sortItems?: boolean
}
const props = withDefaults(defineProps<Props>(), {
  sortItems: false,
})
const selectedValues = defineModel<T[]>({ required: true })

const sortedItems = computed<SelectItem[]>(() => {
  // Sort items only if selected.
  if (!props.sortItems) return props.items

  return props.items.toSorted((a, b) => {
    if (a.isPreferred && !b.isPreferred) {
      // Preferred items appear at the top.
      return -1
    } else if (!a.isPreferred && b.isPreferred) {
      // Preferred items appear at the top.
      return 1
    } else {
      // Preferred items are sorted by title.
      return a.title.localeCompare(b.title)
    }
  })
})

const allValues = computed<T[]>(() => props.items.map((item) => item.value))
const isAllSelected = computed<boolean>(
  () => selectedValues.value.length === props.items.length,
)
const isSomeSelected = computed<boolean>(
  () => selectedValues.value.length > 0 && !isAllSelected.value,
)

function toggleValue(value: T) {
  selectedValues.value = selectedValues.value.includes(value)
    ? selectedValues.value.filter((entry) => entry !== value)
    : [...selectedValues.value, value]
}

function selectAll(): void {
  selectedValues.value = allValues.value
}

function toggleSelectAll(): void {
  if (selectedValues.value.length === allValues.value.length) {
    selectedValues.value = []
  } else {
    selectedValues.value = allValues.value
  }
}
</script>
