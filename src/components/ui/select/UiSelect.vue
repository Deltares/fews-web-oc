<template>
  <UiField
    :label="label"
    :name="name"
    :hint="hint"
    :errors="resolvedErrors"
    :disabled="disabled"
    :density="density"
    :class="rootClass"
    :style="rootStyle"
  >
    <SelectRoot
      v-model:value="model"
      :items="items"
      :multiple="multiple"
      :placeholder="placeholder"
      :disabled="disabled"
      :read-only="readonly"
      :required="required"
      :name="name"
      @highlight="onHighlight"
    >
      <div class="tw:flex tw:items-center tw:gap-1">
        <SelectTrigger
          :class="triggerClasses"
          :aria-label="label ? undefined : ariaLabel"
          @blur="onBlur"
        >
          <UiIcon
            v-if="prependIcon"
            :name="prependIcon"
            size="sm"
            color="muted"
            class="tw:shrink-0"
          />
          <SelectValue
            v-if="multiple && chips"
            v-slot="{ state }"
            class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-wrap tw:items-center tw:gap-1 tw:text-start tw:data-placeholder:text-(--ui-muted)"
          >
            <template v-if="state.placeholder">
              {{ placeholder }}
            </template>
            <template v-else>
              <span
                v-for="itemLabel in state.labels"
                :key="itemLabel"
                class="tw:inline-flex tw:items-center tw:rounded-(--ui-radius-chip) tw:bg-(--ui-active) tw:px-2 tw:py-0.5 tw:text-xs tw:font-medium tw:text-(--ui-active-text)"
              >
                {{ itemLabel }}
              </span>
            </template>
          </SelectValue>
          <SelectValue
            v-else
            class="tw:flex-1 tw:truncate tw:text-start tw:data-placeholder:text-(--ui-muted)"
          />
          <UiIcon
            name="mdi-chevron-down"
            size="sm"
            color="muted"
            class="tw:shrink-0"
          />
        </SelectTrigger>
        <SelectClear
          v-if="clearable || clearLabel"
          :aria-label="clearLabel ?? 'Clear selection'"
          :class="fieldClearClasses"
        >
          <UiIcon name="mdi-close" size="sm" />
        </SelectClear>
      </div>
      <SelectContent :class="contentClasses" :side-offset="4">
        <div v-if="searchable" class="tw:p-1 tw:pb-2">
          <SelectInput
            :placeholder="searchPlaceholder"
            :aria-label="searchPlaceholder"
            :class="searchInputClasses"
          />
        </div>
        <SelectEmpty
          v-if="searchable"
          class="tw:px-(--ui-control-px) tw:py-2 tw:text-(length:--ui-font-size) tw:text-(--ui-muted)"
        >
          {{ emptyText }}
        </SelectEmpty>
        <div
          v-if="virtualized"
          ref="scroller"
          class="tw:overflow-y-auto"
          :style="{ maxHeight: `${listHeight}px` }"
          @scroll="onScroll"
        >
          <SelectList v-slot="{ state }">
            <div
              class="tw:relative"
              :style="{
                height: `${state.items.length * effectiveItemHeight}px`,
              }"
            >
              <SelectItem
                v-for="{ item, index } in windowed(
                  state.items as UiSelectItem[],
                )"
                :key="item.value"
                :value="item.value"
                :label="item.label"
                :disabled="item.disabled"
                :index="index"
                :class="`${itemClasses} tw:absolute tw:inset-x-0`"
                :style="{
                  top: `${index * effectiveItemHeight}px`,
                  height: `${effectiveItemHeight}px`,
                  minHeight: `${effectiveItemHeight}px`,
                }"
              >
                <SelectItemText class="tw:flex-1 tw:truncate">
                  {{ item.label }}
                </SelectItemText>
                <SelectItemIndicator class="tw:text-(--ui-brand)">
                  <UiIcon name="mdi-check" size="sm" />
                </SelectItemIndicator>
              </SelectItem>
            </div>
          </SelectList>
        </div>
        <SelectList v-else>
          <SelectItem
            v-for="item in items"
            :key="item.value"
            :value="item.value"
            :label="item.label"
            :disabled="item.disabled"
            :class="itemClasses"
          >
            <SelectItemText class="tw:flex-1">{{ item.label }}</SelectItemText>
            <SelectItemIndicator class="tw:text-(--ui-brand)">
              <UiIcon name="mdi-check" size="sm" />
            </SelectItemIndicator>
          </SelectItem>
        </SelectList>
      </SelectContent>
    </SelectRoot>
  </UiField>
</template>

<script setup lang="ts">
import { computed, ref, useAttrs, watch, type StyleValue } from 'vue'
import {
  Select as SelectRoot,
  SelectClear,
  SelectContent,
  SelectEmpty,
  SelectInput,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectList,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/vue/select'
import { focusRingClasses } from '../button/variants'
import { fieldClearClasses, type UiFieldDensity } from '../field/classes'
import UiField from '../field/UiField.vue'
import {
  useFieldValidation,
  type ValidateOn,
  type ValidationRule,
} from '../field/validation'
import UiIcon from '../icon/UiIcon.vue'
import { menuItemClasses, popupClasses } from '../menu/classes'
import { resolveItemHeight, scrollForRow, visibleRows } from './virtualWindow'

export interface UiSelectItem {
  value: string
  label: string
  disabled?: boolean
}

export type UiSelectValue = string | string[] | null

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    items: UiSelectItem[]
    label?: string
    ariaLabel?: string
    name?: string
    hint?: string
    errors?: string[]
    rules?: ValidationRule<UiSelectValue>[]
    validateOn?: ValidateOn
    placeholder?: string
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    density?: UiFieldDensity
    multiple?: boolean
    chips?: boolean
    clearable?: boolean
    clearLabel?: string
    searchable?: boolean
    searchPlaceholder?: string
    emptyText?: string
    virtualized?: boolean
    itemHeight?: number
    listHeight?: number
    prependIcon?: string
  }>(),
  {
    label: undefined,
    ariaLabel: undefined,
    name: undefined,
    hint: undefined,
    errors: () => [],
    rules: undefined,
    validateOn: 'input',
    placeholder: undefined,
    disabled: false,
    readonly: false,
    required: false,
    density: undefined,
    multiple: false,
    chips: false,
    clearable: false,
    clearLabel: undefined,
    searchable: false,
    searchPlaceholder: 'Filter options…',
    emptyText: 'No matching options',
    virtualized: false,
    itemHeight: undefined,
    listHeight: 256,
    prependIcon: undefined,
  },
)

const model = defineModel<UiSelectValue>({ default: null })

const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const rootStyle = computed(() => attrs.style as StyleValue)

const scroller = ref<HTMLDivElement | null>(null)
const scrollTop = ref(0)
const measuredItemHeight = ref(32)
const effectiveItemHeight = computed(
  () => props.itemHeight ?? measuredItemHeight.value,
)

watch(scroller, (el) => {
  scrollTop.value = el ? el.scrollTop : 0
  if (el) {
    measuredItemHeight.value = resolveItemHeight(el, props.itemHeight)
  }
})

function onScroll(event: Event) {
  scrollTop.value = (event.currentTarget as HTMLDivElement).scrollTop
}

function onHighlight(_value: unknown, details: { index: number }) {
  if (!props.virtualized) return
  const el = scroller.value
  if (el && details.index >= 0) {
    el.scrollTop = scrollForRow(
      details.index,
      el.scrollTop,
      el.clientHeight || props.listHeight,
      effectiveItemHeight.value,
    )
    scrollTop.value = el.scrollTop
  }
}

function windowed(list: UiSelectItem[]) {
  const { start, end } = visibleRows(
    scrollTop.value,
    props.listHeight,
    list.length,
    effectiveItemHeight.value,
  )
  return list
    .slice(start, end)
    .map((item, offset) => ({ item, index: start + offset }))
}

const triggerClasses = [
  'tw:inline-flex tw:flex-1 tw:items-center tw:gap-(--ui-control-gap) tw:min-w-48',
  'tw:min-h-(--ui-control-height) tw:px-(--ui-control-px) tw:py-1',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)',
  'tw:cursor-pointer tw:hover:not-data-disabled:bg-(--ui-hover)',
  focusRingClasses(),
  'tw:data-open:border-(--ui-brand) tw:aria-invalid:border-(--ui-error)',
  'tw:data-disabled:opacity-50 tw:data-disabled:cursor-not-allowed',
].join(' ')

const searchInputClasses = [
  'tw:w-full tw:h-(--ui-control-height-sm) tw:px-(--ui-control-px-sm)',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)',
  'tw:placeholder:text-(--ui-muted)',
  focusRingClasses(),
].join(' ')

const contentClasses = `${popupClasses} tw:min-w-(--anchor-width)`

const itemClasses = `${menuItemClasses} tw:data-selected:font-semibold`

const {
  errors: resolvedErrors,
  validate,
  resetValidation,
  onBlur,
} = useFieldValidation({
  value: () => model.value,
  rules: () => props.rules,
  externalErrors: () => props.errors,
  validateOn: () => props.validateOn,
  onReset: () => {
    model.value = props.multiple ? [] : null
  },
})

defineExpose({ validate, resetValidation })
</script>
