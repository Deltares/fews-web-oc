<template>
  <div class="tw:flex tw:flex-col tw:min-h-0 tw:overflow-auto">
    <div class="tw:flex tw:shrink-0 tw:items-center tw:gap-1 tw:min-h-8">
      <span :id="labelId">{{ label }}</span>
      <UiIconButton
        v-if="multiple && checkedKeys.length > 0"
        icon="mdi-refresh"
        :label="t('common.clearSelection')"
        size="sm"
        @click="clearSelection"
      />
      <UiSpacer />
      <slot name="append-title" />
    </div>
    <UiTree
      v-model:expanded="expanded"
      :items="treeItems"
      :mode="multiple ? 'none' : 'single'"
      :value="multiple ? null : (checkedKeys[0] ?? null)"
      :checkable="multiple"
      check-strategy="leaf"
      :checked="checkedKeys"
      :aria-labelledby="labelId"
      class="tw:min-h-0 tw:flex-1 tw:overflow-auto tw:rounded-(--ui-radius-container) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)"
      @update:value="onSelect"
      @update:checked="onCheck"
      @action="onAction"
    >
      <template #prepend="{ item }">
        <UiIcon
          v-if="isGroupKey(item.value)"
          name="mdi-chart-bar"
          class="tw:shrink-0"
        />
        <UiIcon
          v-else
          name="mdi-chart-timeline-variant"
          class="tw:shrink-0"
          :style="{ color: colorOf(item.value) }"
        />
      </template>
    </UiTree>
  </div>
</template>

<script setup lang="ts" generic="Item, Id, Multiple extends boolean = false">
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import { UiTree, type UiTreeItem } from '@/components/ui/tree'
import { indexOfValue } from './selectValues'

interface Props {
  items: Item[]
  label: string
  getItemValue: (item: Item) => Id
  getItemTitle: (item: Item) => string
  getItemColor: (item: Item) => string
  getItemGroupTitle: (name: Item) => string
  groupBy: (item: Item) => string
  multiple?: Multiple
}

const props = defineProps<Props>()

type Selected = Multiple extends true ? Id[] : Id | undefined

const selected = defineModel<Selected>({
  required: true,
})

const { t } = useI18n()
const labelId = useId()
const expanded = ref<string[]>([])

// The tree works with strings: a group is its key, an item its index
const groupPrefix = 'group:'
const itemPrefix = 'item:'

function isGroupKey(key: string): boolean {
  return key.startsWith(groupPrefix)
}

function itemOf(key: string): Item | undefined {
  if (!key.startsWith(itemPrefix)) return undefined
  return props.items[Number(key.slice(itemPrefix.length))]
}

const values = computed(() => props.items.map(props.getItemValue))

const treeItems = computed<UiTreeItem[]>(() => {
  const groups = new Map<string, UiTreeItem>()
  props.items.forEach((item, index) => {
    const group = props.groupBy(item)
    let node = groups.get(group)
    if (!node) {
      node = {
        value: `${groupPrefix}${group}`,
        label: props.getItemGroupTitle(item),
        children: [],
      }
      groups.set(group, node)
    }
    node.children!.push({
      value: `${itemPrefix}${index}`,
      label: props.getItemTitle(item),
    })
  })
  return [...groups.values()]
})

const selectedValues = computed<Id[]>(() => {
  if (props.multiple) return (selected.value as Id[]) ?? []
  return selected.value === undefined ? [] : [selected.value as Id]
})

const checkedKeys = computed(() =>
  selectedValues.value
    .map((value) => indexOfValue(values.value, value))
    .filter((index) => index >= 0)
    .map((index) => `${itemPrefix}${index}`),
)

function colorOf(key: string): string | undefined {
  const item = itemOf(key)
  return item === undefined ? undefined : props.getItemColor(item)
}

function valuesOf(keys: string[]): Id[] {
  return keys
    .filter((key) => !isGroupKey(key))
    .map((key) => values.value[Number(key.slice(itemPrefix.length))])
}

function onCheck(keys: string[]) {
  if (!props.multiple) return
  selected.value = valuesOf(keys) as Selected
}

// Only items can be selected; a press on a group expands it
function onSelect(value: string | string[] | null) {
  if (props.multiple) return
  const key = [value ?? []].flat()[0]
  if (key !== undefined && isGroupKey(key)) return
  selected.value = (
    key === undefined ? undefined : valuesOf([key])[0]
  ) as Selected
}

// A press on an item toggles its checkbox, like on the checkbox itself
function onAction(key: string) {
  if (!props.multiple || isGroupKey(key)) return
  const keys = checkedKeys.value.includes(key)
    ? checkedKeys.value.filter((checked) => checked !== key)
    : [...checkedKeys.value, key]
  selected.value = valuesOf(keys) as Selected
}

function clearSelection() {
  if (props.multiple) {
    selected.value = [] as Selected
  } else {
    selected.value = undefined as Selected
  }
}
</script>
