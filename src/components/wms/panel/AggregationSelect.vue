<template>
  <SelectRoot v-model:value="selection" v-model:open="open">
    <UiTooltip
      v-model:open="tooltipOpen"
      type="description"
      :disabled="open || !selected"
    >
      <template #activator="{ props: tooltipProps }">
        <SelectTrigger :aria-label="t('wms.accumulation')">
          <template #render="{ props: triggerProps }">
            <button
              v-bind="mergeProps(tooltipProps, withoutTypeahead(triggerProps))"
              ref="trigger"
              data-leaves-letters
              data-name="ui-button"
              :class="buttonClasses('text')"
              class="tw:pe-1 tw:normal-case"
              @keydown="onKeydown"
            >
              <UiIcon name="mdi-clock-end" class="aggregation-select__icon" />
              <template v-if="selected?.icon && !selected.shortLabel">
                <UiIcon :name="selected.icon" size="sm" />
                <span class="tw:sr-only">{{ selected.label }}</span>
              </template>
              <template v-else>
                {{ selected?.shortLabel || selected?.label }}
              </template>
              <SelectIcon :active="open" />
            </button>
          </template>
        </SelectTrigger>
      </template>
      <template v-if="selected">
        <strong>{{ selected.type }} {{ selected.label }}</strong>
        <div>
          {{ toZonedDateRangeString(selected.startDate, selected.endDate) }}
        </div>
        <KeyboardHint
          :keys="['←', '→']"
          :label="t('wms.previousNext')"
          class="tw:pt-2"
        />
      </template>
    </UiTooltip>
    <SelectContent
      :class="selectContentClasses"
      class="tw:max-w-[calc(100vw-1rem)]"
      :side-offset="4"
      :collision-padding="8"
    >
      <SelectList>
        <SelectItem
          v-for="item in aggregations"
          :key="item.id"
          :value="item.id"
          :label="item.label"
          :class="selectItemClasses"
        >
          <span
            class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-wrap tw:items-baseline tw:justify-between tw:gap-x-6"
          >
            <SelectItemText>{{ item.label }}</SelectItemText>
            <span
              v-if="item.startDate && item.endDate"
              :class="listSubtitleClasses"
              class="tw:font-normal tw:tabular-nums"
            >
              {{ toZonedDateRangeString(item.startDate, item.endDate) }}
            </span>
          </span>
          <SelectItemIndicator class="tw:text-(--ui-brand)">
            <UiIcon name="mdi-check" size="sm" />
          </SelectItemIndicator>
        </SelectItem>
      </SelectList>
    </SelectContent>
  </SelectRoot>
</template>

<script setup lang="ts">
/**
 * The aggregation of the layer in the map toolbar. The list opens over the
 * map, so the toolbar keeps its height. While it is closed, the left and right
 * arrow keys select the previous or next aggregation.
 */
import { computed, mergeProps, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Select as SelectRoot,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectList,
  SelectTrigger,
} from '@ui-sdk/vue/select'

import KeyboardHint from '@/components/general/KeyboardHint.vue'
import SelectIcon from '@/components/general/SelectIcon.vue'
import { buttonClasses } from '@/components/ui/button/variants'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { listSubtitleClasses } from '@/components/ui/list/classes'
import {
  selectContentClasses,
  selectItemClasses,
} from '@/components/ui/select/classes'
import { UiTooltip } from '@/components/ui/tooltip'
import type { AggregationItem } from '@/lib/aggregation'
import { toZonedDateRangeString } from '@/lib/date'

interface Props {
  aggregations: AggregationItem[]
}
const props = defineProps<Props>()

const { t } = useI18n()

const selection = defineModel<string | null>({ required: true })

const open = ref(false)
const tooltipOpen = ref(false)
const trigger = useTemplateRef<HTMLButtonElement>('trigger')

defineExpose({
  /** Focuses the select, after which the arrow keys select an aggregation */
  focus: () => {
    trigger.value?.focus()
    tooltipOpen.value = true
  },
})

const selectedIndex = computed(() =>
  props.aggregations.findIndex((item) => item.id === selection.value),
)
const selected = computed(() => props.aggregations[selectedIndex.value])

// The typeahead of ui-sdk handles every letter, which keeps the E shortcut from
// working here. Leave letters that match no aggregation to the shortcuts.
function withoutTypeahead(triggerProps: Record<string, unknown>) {
  const { onKeydown, ...rest } = triggerProps
  if (typeof onKeydown !== 'function') return triggerProps
  return {
    ...rest,
    onKeydown: (event: KeyboardEvent) => {
      if (!isUnmatchedLetter(event.key)) onKeydown(event)
    },
  }
}

function isUnmatchedLetter(key: string): boolean {
  return (
    /^[a-z]$/i.test(key) &&
    !props.aggregations.some((item) =>
      item.label.toLowerCase().startsWith(key.toLowerCase()),
    )
  )
}

function onKeydown(event: KeyboardEvent): void {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
  if (step === undefined || open.value) return

  event.preventDefault()
  const item = props.aggregations[selectedIndex.value + step]
  if (item) selection.value = item.id
}
</script>
