<template>
  <div class="tw:ms-2 tw:flex tw:items-center">
    <SelectRoot multiple :value="selectedValues" @value-change="onValueChange">
      <SelectTrigger :aria-label="label" :class="buttonClasses('text')">
        {{ label }}
        <span
          data-name="filter-count"
          class="tw:grid tw:justify-items-center tw:rounded-full tw:bg-(--ui-active) tw:px-1.5 tw:py-0.5 tw:text-xs tw:font-medium tw:tabular-nums tw:text-(--ui-active-text)"
          :class="isAllSelected && 'tw:invisible'"
          :aria-hidden="isAllSelected ? 'true' : undefined"
        >
          <span
            aria-hidden="true"
            class="tw:invisible tw:col-start-1 tw:row-start-1"
          >
            {{ items.length }}
          </span>
          <span class="tw:col-start-1 tw:row-start-1">
            {{ selectedValues.length }}
          </span>
        </span>
        <UiIcon name="mdi-menu-down" size="sm" color="muted" />
      </SelectTrigger>
      <SelectContent :class="panelClasses" :side-offset="4" align="end">
        <div class="tw:flex tw:flex-col tw:gap-2 tw:px-3 tw:py-2">
          <div class="tw:font-semibold">
            {{ t('common.filterBy', { label }) }}
          </div>
          <div v-if="searchable" class="tw:relative">
            <UiIcon
              name="mdi-magnify"
              size="sm"
              color="muted"
              class="tw:pointer-events-none tw:absolute tw:start-2 tw:top-1/2 tw:-translate-y-1/2"
            />
            <SelectInput
              :placeholder="t('common.filterOptions')"
              :aria-label="t('common.filterOptions')"
              :class="[searchInputClasses, 'tw:ps-8']"
            />
          </div>
        </div>
        <div
          aria-hidden="true"
          class="tw:h-px tw:shrink-0 tw:bg-(--ui-border)"
        />
        <div class="tw:min-h-0 tw:flex-1 tw:overflow-y-auto tw:p-1">
          <SelectEmpty v-if="searchable" :class="selectEmptyClasses">
            {{ t('common.noMatchingOptions') }}
          </SelectEmpty>
          <SelectList>
            <SelectSelectAll v-slot="{ state }" :class="itemClasses">
              <UiIcon v-bind="checkboxIcon(state)" class="tw:shrink-0" />
              {{ t('common.selectAll') }}
            </SelectSelectAll>
            <SelectSeparator class="tw:my-1 tw:h-px tw:bg-(--ui-border)" />
            <template v-for="section in sections" :key="section.key">
              <SelectGroup v-if="section.group">
                <SelectGroupLabel class="tw:sr-only">
                  {{ section.group }}
                </SelectGroupLabel>
                <SelectSelectAll
                  v-slot="{ state }"
                  :class="[itemClasses, 'tw:font-semibold']"
                >
                  <UiIcon v-bind="checkboxIcon(state)" class="tw:shrink-0" />
                  {{ section.group }}
                </SelectSelectAll>
                <SelectItem
                  v-for="item in section.items"
                  :key="item.id"
                  v-slot="{ state }"
                  :value="item.value"
                  :label="item.title"
                  :class="itemClasses"
                >
                  <span
                    aria-hidden="true"
                    class="tw:w-(--ui-icon-size) tw:shrink-0"
                  />
                  <UiIcon v-bind="checkboxIcon(state)" class="tw:shrink-0" />
                  <SelectItemText class="tw:flex-1">{{
                    item.title
                  }}</SelectItemText>
                </SelectItem>
              </SelectGroup>
              <SelectItem
                v-for="item in section.items"
                v-else
                :key="item.id"
                v-slot="{ state }"
                :value="item.value"
                :label="item.title"
                :class="itemClasses"
              >
                <UiIcon v-bind="checkboxIcon(state)" class="tw:shrink-0" />
                <SelectItemText class="tw:flex-1">{{
                  item.title
                }}</SelectItemText>
                <UiIcon v-if="item.isPreferred" name="mdi-star" size="sm" />
              </SelectItem>
            </template>
          </SelectList>
        </div>
      </SelectContent>
    </SelectRoot>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Select as SelectRoot,
  SelectContent,
  SelectEmpty,
  SelectGroup,
  SelectGroupLabel,
  SelectInput,
  SelectItem,
  SelectItemText,
  SelectList,
  SelectSelectAll,
  SelectSeparator,
  SelectTrigger,
} from '@ui-sdk/vue/select'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { menuItemClasses as itemClasses } from '@/components/ui/menu/classes'
import { buttonClasses } from '@/components/ui/button/variants'
import {
  selectEmptyClasses,
  selectSearchInputClasses as searchInputClasses,
} from '@/components/ui/select/classes'

const panelClasses = [
  'tw:flex tw:flex-col tw:w-72 tw:max-h-[min(27rem,var(--available-height))] tw:overflow-hidden',
  'tw:rounded-(--ui-radius-container) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface-raised) tw:text-(--ui-on-surface) tw:shadow-(--ui-shadow)',
  'tw:text-(length:--ui-font-size) tw:outline-none',
].join(' ')

interface SelectItem {
  id: string
  title: string
  value: T
  isPreferred?: boolean
  /** Consecutive items in one group share a select-all; a group of one has none */
  group?: string
}

interface Section {
  key: string
  group?: string
  items: SelectItem[]
}

interface Props {
  label: string
  items: SelectItem[]
  sortItems?: boolean
  searchable?: boolean
}
const props = withDefaults(defineProps<Props>(), {
  sortItems: false,
  searchable: false,
})
const selectedValues = defineModel<T[]>({ required: true })

const { t } = useI18n()

const sortedItems = computed<SelectItem[]>(() => {
  if (!props.sortItems) return props.items

  return props.items.toSorted((a, b) => {
    if (a.isPreferred && !b.isPreferred) return -1
    if (!a.isPreferred && b.isPreferred) return 1
    return a.title.localeCompare(b.title)
  })
})

const sections = computed<Section[]>(() => {
  const result: Section[] = []
  for (const item of sortedItems.value) {
    const last = result.at(-1)
    if (item.group && last?.group === item.group) {
      last.items.push(item)
    } else {
      result.push({
        key: item.group ?? item.id,
        group: item.group,
        items: [item],
      })
    }
  }
  return result.map((section) =>
    section.items.length > 1 ? section : { ...section, group: undefined },
  )
})

const isAllSelected = computed<boolean>(() =>
  props.items.every((item) => selectedValues.value.includes(item.value)),
)

function checkboxIcon(state: {
  selected?: boolean
  checked?: boolean
  indeterminate?: boolean
}) {
  if (state.indeterminate) {
    return { name: 'mdi-minus-box', class: 'tw:text-(--ui-brand)' }
  }
  return state.selected || state.checked
    ? { name: 'mdi-checkbox-marked', class: 'tw:text-(--ui-brand)' }
    : { name: 'mdi-checkbox-blank-outline' }
}

function onValueChange(value: T[]): void {
  selectedValues.value = value
}
</script>
