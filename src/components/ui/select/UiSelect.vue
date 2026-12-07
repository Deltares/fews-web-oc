<template>
  <Select
    v-model:value="model"
    :items="items"
    :placeholder="placeholder"
    :disabled="disabled"
  >
    <div class="tw:inline-flex tw:flex-col tw:gap-1">
      <SelectLabel
        v-if="label"
        class="tw:text-(length:--ui-font-size) tw:text-(--ui-muted)"
      >
        {{ label }}
      </SelectLabel>
      <SelectTrigger :class="triggerClasses" :aria-label="ariaLabel">
        <SelectValue
          class="tw:flex-1 tw:truncate tw:text-start tw:data-placeholder:text-(--ui-muted)"
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          class="tw:size-4 tw:shrink-0 tw:text-(--ui-muted)"
        >
          <path
            fill="currentColor"
            d="M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z"
          />
        </svg>
      </SelectTrigger>
    </div>
    <SelectContent :class="contentClasses" :side-offset="4">
      <SelectItem
        v-for="item in items"
        :key="item.value"
        :value="item.value"
        :disabled="item.disabled"
        :class="itemClasses"
      >
        <SelectItemText class="tw:flex-1">{{ item.label }}</SelectItemText>
        <SelectItemIndicator class="tw:text-(--ui-brand)">
          <svg aria-hidden="true" viewBox="0 0 24 24" class="tw:size-4">
            <path
              fill="currentColor"
              d="m9.5 16.2-4.2-4.2-1.4 1.4 5.6 5.6 12-12-1.4-1.4z"
            />
          </svg>
        </SelectItemIndicator>
      </SelectItem>
    </SelectContent>
  </Select>
</template>

<script setup lang="ts">
/**
 * Single select on top of the ui-sdk.dev Select behavior (WAI-ARIA
 * select-only combobox). The API mirrors the parts of v-select we use most:
 * items, label, placeholder, v-model and disabled.
 */
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/vue/select'
import { menuItemClasses, popupClasses } from '../menu/classes'

export interface UiSelectItem {
  value: string
  label: string
  disabled?: boolean
}

defineProps<{
  items: UiSelectItem[]
  label?: string
  /** Accessible name when there is no visible label */
  ariaLabel?: string
  placeholder?: string
  disabled?: boolean
}>()

const model = defineModel<string | null>({ default: null })

const triggerClasses = [
  'tw:inline-flex tw:items-center tw:gap-(--ui-control-gap) tw:min-w-48',
  'tw:h-(--ui-control-height) tw:px-(--ui-control-px)',
  'tw:rounded-(--ui-radius) tw:border tw:border-(--ui-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)',
  'tw:cursor-pointer tw:outline-none tw:hover:not-data-disabled:bg-(--ui-hover)',
  'tw:focus-visible:outline-2 tw:focus-visible:outline-offset-2 tw:focus-visible:outline-(--ui-ring)',
  'tw:data-open:border-(--ui-brand) tw:data-disabled:opacity-50',
].join(' ')

const contentClasses = `${popupClasses} tw:min-w-(--anchor-width)`

const itemClasses = `${menuItemClasses} tw:data-selected:font-semibold`
</script>
