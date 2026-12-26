<template>
  <UiTree
    v-model:expanded="expanded"
    class="tw:px-1"
    :items="items"
    :aria-label="label"
    :expand-on-press="false"
    mode="none"
    @action="onAction"
  >
    <template #append="{ item }">
      <span
        v-if="countOf(item.value) !== undefined"
        class="tw:ms-auto tw:shrink-0 tw:tabular-nums"
      >
        <span aria-hidden="true">{{ shownCount(item.value) }}</span>
        <span class="tw:sr-only">{{ spokenCount(item.value) }}</span>
      </span>
    </template>
  </UiTree>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import UiTree from '@/components/ui/tree/UiTree.vue'
import type { UiTreeItem } from '@/components/ui/tree/tree'
import type { CrossingNode } from '@/lib/thresholds/overview'

const props = defineProps<{ nodes: CrossingNode[]; label: string }>()
const emit = defineEmits<{ open: [nodeId: string] }>()
const { t } = useI18n()

// Folded at the start: the counts of a node and those below it overlap
const expanded = ref<string[]>([])

const byId = computed(() => {
  const map = new Map<string, CrossingNode>()
  const add = (nodes: CrossingNode[]) =>
    nodes.forEach((node) => {
      map.set(node.value, node)
      add(node.children ?? [])
    })
  add(props.nodes)
  return map
})

const items = computed<UiTreeItem[]>(() => props.nodes)

function countOf(id: string) {
  return byId.value.get(id)?.count
}

function shownCount(id: string) {
  const count = countOf(id) ?? 0
  return count < 0 ? '–' : count
}

function spokenCount(id: string) {
  const count = countOf(id) ?? 0
  return count < 0
    ? t('thresholds.countNotAvailable')
    : t('thresholds.locationsWithCrossings', count)
}

function onAction(id: string) {
  const node = byId.value.get(id)
  if (!node) return
  if (node.opens) {
    emit('open', id)
  } else if (node.children) {
    expanded.value = expanded.value.includes(id)
      ? expanded.value.filter((other) => other !== id)
      : [...expanded.value, id]
  }
}
</script>
