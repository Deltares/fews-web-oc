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
    <ComboboxRoot
      v-model:value="model"
      :items="items"
      :item-to-label="itemToLabel"
      :multiple="multiple"
      :allow-custom-value="allowCustomValue"
      :disabled="disabled"
      :read-only="readonly"
      :required="required"
      :name="name"
      @highlight="onHighlight"
    >
      <div data-slot="combobox-control" :class="boxClasses">
        <UiIcon
          v-if="prependIcon"
          :name="prependIcon"
          size="sm"
          color="muted"
          class="tw:shrink-0"
        />
        <ComboboxChips
          v-if="multiple"
          class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-wrap tw:items-center tw:gap-1 tw:py-1"
        >
          <ComboboxValue v-slot="{ state }">
            <ComboboxChip
              v-for="(val, index) in (state.value as string[]) ?? []"
              :key="val"
              :value="val"
              class="tw:inline-flex tw:items-center tw:gap-1 tw:rounded-(--ui-radius-chip) tw:bg-(--ui-active) tw:px-2 tw:py-0.5 tw:text-xs tw:font-medium tw:text-(--ui-active-text)"
            >
              <span>{{ state.labels[index] }}</span>
              <ComboboxChipRemove
                :aria-label="`Remove ${state.labels[index]}`"
                :class="chipRemoveClasses"
              >
                <UiIcon name="mdi-close" size="sm" />
              </ComboboxChipRemove>
            </ComboboxChip>
          </ComboboxValue>
          <ComboboxInput
            :placeholder="placeholder"
            :aria-label="label ? undefined : ariaLabel"
            :class="`${fieldInputClasses} tw:min-w-16`"
            @blur="onBlur"
          />
        </ComboboxChips>
        <ComboboxInput
          v-else
          :placeholder="placeholder"
          :aria-label="label ? undefined : ariaLabel"
          :class="fieldInputClasses"
          @blur="onBlur"
        />
        <ComboboxClear
          v-if="clearable || clearLabel"
          :aria-label="clearLabel ?? 'Clear selection'"
          :class="fieldClearClasses"
        >
          <UiIcon name="mdi-close" size="sm" />
        </ComboboxClear>
        <ComboboxTrigger :aria-label="toggleLabel" :class="fieldClearClasses">
          <UiIcon name="mdi-chevron-down" size="sm" />
        </ComboboxTrigger>
      </div>
      <ComboboxContent :class="contentClasses" :side-offset="4">
        <ComboboxEmpty
          class="tw:px-(--ui-control-px) tw:py-2 tw:text-(length:--ui-font-size) tw:text-(--ui-muted)"
        >
          {{ emptyText }}
        </ComboboxEmpty>
        <div
          v-if="virtualized"
          ref="scroller"
          class="tw:overflow-y-auto"
          :style="{ maxHeight: `${listHeight}px` }"
          @scroll="onScroll"
        >
          <ComboboxList v-slot="{ state }">
            <div
              class="tw:relative"
              :style="{
                height: `${state.items.length * effectiveItemHeight}px`,
              }"
            >
              <ComboboxItem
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
                <ComboboxItemText class="tw:flex-1 tw:truncate">
                  {{ item.label }}
                </ComboboxItemText>
                <ComboboxItemIndicator class="tw:text-(--ui-brand)">
                  <UiIcon name="mdi-check" size="sm" />
                </ComboboxItemIndicator>
              </ComboboxItem>
            </div>
          </ComboboxList>
        </div>
        <ComboboxList v-else>
          <ComboboxItem
            v-for="item in items"
            :key="item.value"
            :value="item.value"
            :label="item.label"
            :disabled="item.disabled"
            :class="itemClasses"
          >
            <ComboboxItemText class="tw:flex-1">{{
              item.label
            }}</ComboboxItemText>
            <ComboboxItemIndicator class="tw:text-(--ui-brand)">
              <UiIcon name="mdi-check" size="sm" />
            </ComboboxItemIndicator>
          </ComboboxItem>
        </ComboboxList>
      </ComboboxContent>
    </ComboboxRoot>
  </UiField>
</template>

<script setup lang="ts">
import { computed, ref, useAttrs, watch, type StyleValue } from 'vue'
import {
  Combobox as ComboboxRoot,
  ComboboxChip,
  ComboboxChipRemove,
  ComboboxChips,
  ComboboxClear,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxItemText,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from '@ui-sdk/vue/combobox'
import { focusRingClasses, touchTargetClasses } from '../button/variants'
import {
  fieldClearClasses,
  fieldControlBoxClasses,
  fieldInputClasses,
  type UiFieldDensity,
} from '../field/classes'
import UiField from '../field/UiField.vue'
import {
  useFieldValidation,
  type ValidateOn,
  type ValidationRule,
} from '../field/validation'
import UiIcon from '../icon/UiIcon.vue'
import { menuItemClasses, popupClasses } from '../menu/classes'
import type { UiSelectItem, UiSelectValue } from './UiSelect.vue'
import { resolveItemHeight, scrollForRow, visibleRows } from './virtualWindow'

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
    allowCustomValue?: boolean
    clearable?: boolean
    clearLabel?: string
    toggleLabel?: string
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
    allowCustomValue: false,
    clearable: false,
    clearLabel: undefined,
    toggleLabel: 'Toggle options',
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

const labelMap = computed(
  () => new Map(props.items.map((item) => [item.value, item.label])),
)

function itemToLabel(value: string): string {
  return labelMap.value.get(value) ?? value
}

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

const boxClasses = `${fieldControlBoxClasses} tw:min-w-48`

const chipRemoveClasses = [
  'tw:relative tw:inline-flex tw:items-center tw:justify-center tw:border-0 tw:bg-transparent tw:p-0',
  'tw:cursor-pointer tw:text-current tw:rounded-full',
  focusRingClasses(),
  touchTargetClasses(),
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
