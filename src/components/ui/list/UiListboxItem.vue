<template>
  <ListboxItem
    v-bind="$attrs"
    :value="value"
    :label="label"
    :disabled="disabled"
    :index="index"
    data-name="ui-listbox-item"
    :class="[listRowClasses, listOptionClasses]"
  >
    <template #default="{ state }">
      <UiIcon
        v-if="multiple"
        :name="
          state.selected ? 'mdi-checkbox-marked' : 'mdi-checkbox-blank-outline'
        "
        class="tw:shrink-0"
        :class="state.selected && 'tw:text-(--ui-brand)'"
      />
      <slot name="prepend" :state="state">
        <UiIcon v-if="prependIcon" :name="prependIcon" class="tw:shrink-0" />
      </slot>
      <span :class="listTextClasses">
        <slot :state="state">
          <span :class="listTitleClasses">{{ label }}</span>
        </slot>
        <span v-if="subtitle" :class="listSubtitleClasses">{{ subtitle }}</span>
      </span>
      <slot name="append" :state="state" />
      <UiIcon
        v-if="!multiple"
        name="mdi-check"
        class="tw:shrink-0"
        :class="!state.selected && 'tw:invisible'"
      />
    </template>
  </ListboxItem>
</template>

<script setup lang="ts">
/**
 * An option of a UiListbox: a check mark shows it is selected, or a checkbox
 * in a listbox with `multiple`.
 */
import { computed } from 'vue'
import { ListboxItem } from '@ui-sdk/vue/listbox'
import UiIcon from '../icon/UiIcon.vue'
import {
  listOptionClasses,
  listRowClasses,
  listSubtitleClasses,
  listTextClasses,
  listTitleClasses,
} from './classes'
import { useListboxMultiple } from './listbox'

defineOptions({ inheritAttrs: false })

withDefaults(
  defineProps<{
    value: string
    /** The text shown, and found by typing */
    label: string
    subtitle?: string
    prependIcon?: string
    disabled?: boolean
    /** Its position among all options, in a virtualized list */
    index?: number
  }>(),
  {
    subtitle: undefined,
    prependIcon: undefined,
    disabled: false,
    index: undefined,
  },
)

const multipleRef = useListboxMultiple()
const multiple = computed(() => multipleRef?.value ?? false)
</script>
