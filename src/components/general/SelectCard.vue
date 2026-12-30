<template>
  <div class="tw:flex tw:flex-col tw:min-h-0 tw:overflow-auto">
    <div
      class="tw:flex tw:shrink-0 tw:flex-wrap tw:items-center tw:justify-end tw:gap-1 tw:min-h-8 tw:ps-2"
    >
      <span :id="labelId">{{ label }}</span>
      <slot name="prepend-title" />
      <UiIconButton
        v-show="multiple && selectedKeys.length > 0"
        icon="mdi-refresh"
        :label="t('common.clearSelection')"
        size="sm"
        @click="clearSelected"
      />
      <UiSpacer />
      <slot name="append-title" />
    </div>
    <slot name="prepend" />
    <UiListbox
      :model-value="listboxValue"
      :items="options"
      :multiple="multiple"
      deselectable
      :aria-labelledby="labelId"
      class="tw:min-h-0 tw:flex-1 tw:overflow-auto tw:rounded-(--ui-radius-container) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)"
      @update:model-value="onUpdate"
    />
  </div>
</template>

<script setup lang="ts" generic="Item, Id, Multiple extends boolean = false">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import { UiListbox, type UiListboxOption } from '@/components/ui/list'
import { indexOfValue } from './selectValues'

interface Props {
  items: Item[]
  label: string
  icon?: string
  getItemValue?: (item: Item) => Id
  getItemTitle?: (item: Item) => string
  multiple?: Multiple
}

const props = defineProps<Props>()

type SelectedType = Id extends false ? Item : Id
type Selected = Multiple extends true
  ? SelectedType[]
  : SelectedType | undefined

const selected = defineModel<Selected>({
  required: true,
})

const { t } = useI18n()
const labelId = useId()

// The listbox works with strings: an item is its index
const values = computed(() =>
  props.items.map(
    (item) => (props.getItemValue?.(item) ?? item) as SelectedType,
  ),
)

const options = computed<UiListboxOption[]>(() =>
  props.items.map((item, index) => ({
    value: String(index),
    label: props.getItemTitle?.(item) ?? String(item),
  })),
)

const selectedValues = computed<SelectedType[]>(() => {
  if (props.multiple) return (selected.value as SelectedType[]) ?? []
  return selected.value === undefined ? [] : [selected.value as SelectedType]
})

const selectedKeys = computed(() =>
  selectedValues.value
    .map((value) => indexOfValue(values.value, value))
    .filter((index) => index >= 0)
    .map(String),
)

const listboxValue = computed(() =>
  props.multiple ? selectedKeys.value : (selectedKeys.value[0] ?? null),
)

function onUpdate(value: string | string[] | null) {
  const keys = [value ?? []].flat()
  const next = keys.map((key) => values.value[Number(key)])
  selected.value = (props.multiple ? next : next[0]) as Selected
}

function clearSelected() {
  if (Array.isArray(selected.value)) {
    selected.value = [] as Selected
  } else {
    selected.value = undefined as Selected
  }
}
</script>
