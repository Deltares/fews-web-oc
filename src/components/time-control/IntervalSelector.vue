<template>
  <UiList
    nav
    :aria-label="$t('timeControl.period')"
    class="tw:max-h-100 tw:overflow-y-auto tw:p-1"
    data-name="interval-selector"
  >
    <UiListSubheader
      :title="
        usage
          ? `${$t('timeControl.period')} · ${usage}`
          : $t('timeControl.period')
      "
    />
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
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

interface Props {
  /** The parent decides whether a selection becomes active */
  modelValue: Interval
  items?: LabeledIntervalItem[]
  /** Shown as second line of the selected item, e.g. its period. */
  selectedDescription?: string
  /** The second line of the default, also when it is not selected */
  defaultDescription?: string
  /** The second line of Custom as long as it is not selected */
  customHint?: string
  /** Where the period works, at the top of the list */
  usage?: string
}

const props = withDefaults(defineProps<Props>(), {
  items: () => {
    return []
  },
})

const emit = defineEmits<{
  'update:modelValue': [interval: Interval]
  /** Emitted on every selection, also of the selected interval */
  select: [interval: Interval]
}>()
const { t } = useI18n()

const fixedEntries = computed(() => [
  { index: 0, title: t('common.default'), icon: 'mdi-clock-outline' },
  { index: 1, title: t('common.custom'), icon: 'mdi-calendar-range' },
])

// The whole period of the selected item, not truncated
const subtitleClasses = 'tw:text-[0.875em] tw:text-(--ui-muted)'

const selectedIndex = computed(() => {
  if (props.modelValue === 'default') return 0
  if (props.modelValue === 'custom') return 1
  const index = props.items.findIndex((entry) =>
    isEqual(entry, props.modelValue),
  )
  // No item is active for a preset that is not in the list
  return index === -1 ? -1 : index + 2
})

function getSubtitle(index: number): string | undefined {
  if (index === 0 && props.defaultDescription) return props.defaultDescription
  if (index === selectedIndex.value) return props.selectedDescription
  return index === 1 ? props.customHint : undefined
}

function intervalAt(index: number): Interval {
  if (index === 0) return 'default'
  if (index === 1) return 'custom'
  return props.items[index - 2]
}

const onSelectInterval = (index: number) => {
  const selected = intervalAt(index)
  emit('update:modelValue', selected)
  emit('select', selected)
}
</script>
