<template>
  <UiList
    nav
    :aria-label="$t('timeControl.period')"
    class="tw:max-h-100 tw:overflow-y-auto tw:p-1"
    data-name="interval-selector"
  >
    <UiListSubheader :title="$t('timeControl.period')" />
    <UiListItem
      v-for="entry in fixedEntries"
      :key="entry.index"
      :active="entry.index === selectedIndex"
      :prepend-icon="entry.icon"
      @click="onSelectInterval(entry.index)"
    >
      <span :class="listTitleClasses">{{ entry.title }}</span>
      <template #subtitle>
        <span v-if="getSubtitle(entry.index)" :class="subtitleClasses">
          {{ getSubtitle(entry.index) }}
        </span>
      </template>
    </UiListItem>
    <template v-if="props.items.length">
      <li aria-hidden="true" :class="listSeparatorClasses" />
      <UiListSubheader :title="$t('timeControl.periodPresets')" />
      <UiListItem
        v-for="(item, index) in props.items"
        :key="index"
        :active="index + 2 === selectedIndex"
        prepend-icon="mdi-update"
        @click="onSelectInterval(index + 2)"
      >
        <span :class="listTitleClasses">{{ item.label }}</span>
        <template #subtitle>
          <span v-if="getSubtitle(index + 2)" :class="subtitleClasses">
            {{ getSubtitle(index + 2) }}
          </span>
        </template>
      </UiListItem>
    </template>
  </UiList>
</template>

<script setup lang="ts">
import type { LabeledIntervalItem, Interval } from '@/lib/TimeControl/interval'
import { UiList, UiListItem, UiListSubheader } from '@/components/ui/list'
import {
  listSeparatorClasses,
  listTitleClasses,
} from '@/components/ui/list/classes'
import { isEqual } from 'lodash-es'
import { computed, onBeforeMount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

interface Props {
  items?: LabeledIntervalItem[]
  now?: Date
  /** Shown as second line of the selected item, e.g. its period. */
  selectedDescription?: string
}

const props = withDefaults(defineProps<Props>(), {
  items: () => {
    return []
  },
  now: () => new Date(),
})

const interval = defineModel<Interval>({ required: true })
const emit = defineEmits<{
  /** Emitted on every selection, also of the selected interval */
  select: [interval: Interval]
}>()
const selectedIndex = ref(0)
const { t } = useI18n()

const fixedEntries = computed(() => [
  { index: 0, title: t('common.default'), icon: 'mdi-clock-outline' },
  { index: 1, title: t('common.custom'), icon: 'mdi-calendar-range' },
])

// The whole period of the selected item, not truncated
const subtitleClasses = 'tw:text-[0.875em] tw:text-(--ui-muted)'

onBeforeMount(() => {
  updateIndex(interval.value)
})

function getSubtitle(index: number): string | undefined {
  return index === selectedIndex.value ? props.selectedDescription : undefined
}

function intervalAt(index: number): Interval {
  if (index === 0) return 'default'
  if (index === 1) return 'custom'
  return props.items[index - 2]
}

const onSelectInterval = (index: number) => {
  const selected = intervalAt(index)
  interval.value = selected
  emit('select', selected)
}

function updateIndex(newValue: Interval) {
  if (newValue === 'default') {
    selectedIndex.value = 0
  } else if (newValue === 'custom' || newValue === undefined) {
    selectedIndex.value = 1
  } else {
    selectedIndex.value =
      props.items.findIndex((entry) => isEqual(entry, newValue)) + 2
  }
}

watch(interval, (newValue) => updateIndex(newValue))
</script>
