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
      v-model:open="open"
      :items="items"
      :multiple="multiple"
      :placeholder="placeholder"
      :disabled="disabled"
      :read-only="readonly"
      :required="required"
      :name="name"
      @highlight="onHighlight"
    >
      <!-- The ::before gives the select its preferred width. A min-width would
           overflow narrow containers, and one with a percentage has no effect
           in a parent that is as wide as its content. -->
      <div
        data-name="ui-select"
        class="tw:relative tw:grid tw:grid-cols-[minmax(0,1fr)] tw:before:h-0 tw:before:max-w-full tw:before:w-(--ui-select-width,12rem)"
      >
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
          <SelectValueIcon
            v-else-if="hasItemIcons"
            class="tw:flex tw:shrink-0"
          />
          <SelectValue
            v-if="multiple && chips"
            v-slot="{ state }"
            :class="`${selectChipsClasses} tw:text-start tw:data-placeholder:text-(--ui-muted)`"
          >
            <template v-if="state.placeholder">
              {{ placeholder }}
            </template>
            <template v-else>
              <span
                v-for="itemLabel in state.labels"
                :key="itemLabel"
                :class="selectChipClasses"
              >
                {{ itemLabel }}
              </span>
            </template>
          </SelectValue>
          <SelectValue
            v-else
            class="tw:flex-1 tw:truncate tw:text-start tw:data-placeholder:text-(--ui-muted)"
          />
          <span
            v-if="hasClear"
            aria-hidden="true"
            :class="selectClearSpacerClasses"
          />
          <UiIcon
            name="mdi-chevron-down"
            size="sm"
            color="muted"
            class="tw:shrink-0"
          />
        </SelectTrigger>
        <SelectClear
          v-if="hasClear"
          :aria-label="clearLabel ?? t('common.clearSelection')"
          :class="selectClearClasses"
        >
          <UiIcon name="mdi-close" size="sm" />
        </SelectClear>
      </div>
      <SelectContent :class="contentClasses" :side-offset="4">
        <div v-if="searchable" class="tw:p-1 tw:pb-2">
          <SelectInput
            :placeholder="searchPlaceholder ?? t('common.filterOptions')"
            :aria-label="searchPlaceholder ?? t('common.filterOptions')"
            :class="searchInputClasses"
          />
        </div>
        <SelectEmpty v-if="searchable" :class="selectEmptyClasses">
          {{ emptyText ?? t('common.noMatchingOptions') }}
        </SelectEmpty>
        <SelectList v-if="virtualized" v-slot="{ state }">
          <VirtualOptionList
            ref="virtualList"
            :items="state.items as UiSelectItem[]"
            :estimate="itemHeight"
            :max-height="listHeight"
          >
            <template #item="{ item, index, measure, style }">
              <SelectItem
                :ref="measure"
                :data-index="index"
                :value="item.value"
                :label="item.label"
                :disabled="item.disabled"
                :index="index"
                :class="itemClasses"
                :style="style"
              >
                <SelectItemIcon
                  v-if="item.icon || item.badge"
                  :class="selectItemIconClasses"
                >
                  <UiIcon v-if="item.icon" :name="item.icon" size="sm" />
                  <template v-else>{{ item.badge }}</template>
                </SelectItemIcon>
                <SelectItemText class="tw:flex-1 tw:truncate">
                  {{ item.label }}
                </SelectItemText>
                <SelectItemIndicator class="tw:text-(--ui-brand)">
                  <UiIcon name="mdi-check" size="sm" />
                </SelectItemIndicator>
              </SelectItem>
            </template>
          </VirtualOptionList>
        </SelectList>
        <SelectList v-else>
          <SelectItem
            v-for="item in items"
            :key="item.value"
            :value="item.value"
            :label="item.label"
            :disabled="item.disabled"
            :class="itemClasses"
          >
            <SelectItemIcon
              v-if="item.icon || item.badge"
              :class="selectItemIconClasses"
            >
              <UiIcon v-if="item.icon" :name="item.icon" size="sm" />
              <template v-else>{{ item.badge }}</template>
            </SelectItemIcon>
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
/**
 * A select in a field, in place of v-select. One value, or several with
 * `multiple` (shown as chips with `chips`). `searchable` adds a filter input
 * to the popup; `virtualized` renders only the options in view, for long
 * lists. Validates like the other fields, also inside a UiForm.
 */
import { computed, ref, useAttrs, type StyleValue } from 'vue'
import { useUiI18n } from '../config'
import {
  Select as SelectRoot,
  SelectClear,
  SelectContent,
  SelectEmpty,
  SelectInput,
  SelectItem,
  SelectItemIcon,
  SelectItemIndicator,
  SelectItemText,
  SelectList,
  SelectTrigger,
  SelectValue,
  SelectValueIcon,
} from '@ui-sdk/vue/select'
import type { UiFieldDensity } from '../field/classes'
import UiField from '../field/UiField.vue'
import {
  useFieldValidation,
  type ValidateOn,
  type ValidationRule,
} from '../field/validation'
import UiIcon from '../icon/UiIcon.vue'
import {
  selectChipClasses,
  selectChipsClasses,
  selectContentClasses as contentClasses,
  selectEmptyClasses,
  selectItemClasses as itemClasses,
  selectItemIconClasses,
  selectSearchInputClasses as searchInputClasses,
  selectClearClasses,
  selectClearSpacerClasses,
  selectTriggerClasses as triggerClasses,
} from './classes'
import VirtualOptionList from './VirtualOptionList.vue'

export interface UiSelectItem {
  value: string
  label: string
  disabled?: boolean
  /** An mdi icon before the label, also shown in the trigger when selected */
  icon?: string
  /** Short text in place of an icon, e.g. a language code */
  badge?: string
  /** What the filter input finds it by, next to its label */
  keywords?: string[]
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
    /** With `multiple`, show the selected values as chips */
    chips?: boolean
    clearable?: boolean
    /** Implies `clearable` */
    clearLabel?: string
    /** A filter input in the popup */
    searchable?: boolean
    searchPlaceholder?: string
    /** Shown when the filter matches no option */
    emptyText?: string
    /** Render only the options in view */
    virtualized?: boolean
    /** The height of an option before it is measured, in px */
    itemHeight?: number
    /** The maximum height of the option list, in px */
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
    searchPlaceholder: undefined,
    emptyText: undefined,
    virtualized: false,
    itemHeight: undefined,
    listHeight: 256,
    prependIcon: undefined,
  },
)

const model = defineModel<UiSelectValue>({ default: null })
/** Whether the options are shown */
const open = defineModel<boolean>('open', { default: false })

const { t } = useUiI18n()

const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const rootStyle = computed(() => attrs.style as StyleValue)

const hasClear = computed(() => props.clearable || !!props.clearLabel)
const hasItemIcons = computed(() =>
  props.items.some((item) => item.icon || item.badge),
)
const virtualList = ref<InstanceType<typeof VirtualOptionList> | null>(null)

function onHighlight(_value: unknown, details: { index: number }) {
  if (props.virtualized) virtualList.value?.highlight(details.index)
}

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
