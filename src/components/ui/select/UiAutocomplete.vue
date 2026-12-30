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
      <div
        ref="box"
        data-slot="combobox-control"
        data-name="ui-autocomplete"
        :class="boxClasses"
      >
        <UiIcon
          v-if="prependIcon"
          :name="prependIcon"
          size="sm"
          color="muted"
          class="tw:shrink-0"
        />
        <ComboboxChips v-if="multiple" :class="`${selectChipsClasses} tw:py-1`">
          <ComboboxValue v-slot="{ state }">
            <ComboboxChip
              v-for="(val, index) in (state.value as string[]) ?? []"
              :key="val"
              :value="val"
              :class="selectChipClasses"
            >
              <span>{{ state.labels[index] }}</span>
              <ComboboxChipRemove
                :aria-label="
                  t('common.removeItem', { item: state.labels[index] })
                "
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
          :class="`${fieldInputClasses} ${FULL_HEIGHT}`"
          @blur="onBlur"
        />
        <ComboboxClear
          v-if="clearable || clearLabel"
          :aria-label="clearLabel ?? t('common.clearSelection')"
          :class="fieldClearClasses"
        >
          <UiIcon name="mdi-close" size="sm" />
        </ComboboxClear>
        <ComboboxTrigger
          :aria-label="toggleLabel ?? t('common.toggleOptions')"
          :class="fieldClearClasses"
        >
          <UiIcon name="mdi-chevron-down" size="sm" />
        </ComboboxTrigger>
      </div>
      <ComboboxContent :anchor="box" :class="contentClasses" :side-offset="4">
        <ComboboxEmpty :class="selectEmptyClasses">
          {{ emptyText ?? t('common.noMatchingOptions') }}
        </ComboboxEmpty>
        <ComboboxList v-if="virtualized" v-slot="{ state }">
          <VirtualOptionList
            ref="virtualList"
            :items="state.items as UiSelectItem[]"
            :estimate="itemHeight"
            :max-height="listHeight"
          >
            <template #item="{ item, index, measure, style }">
              <ComboboxItem
                :ref="measure"
                :data-index="index"
                :value="item.value"
                :label="item.label"
                :disabled="item.disabled"
                :index="index"
                :class="itemClasses"
                :style="style"
              >
                <ComboboxItemText class="tw:flex-1 tw:truncate">
                  {{ item.label }}
                </ComboboxItemText>
                <ComboboxItemIndicator class="tw:text-(--ui-brand)">
                  <UiIcon name="mdi-check" size="sm" />
                </ComboboxItemIndicator>
              </ComboboxItem>
            </template>
          </VirtualOptionList>
        </ComboboxList>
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
/**
 * A combobox in a field, in place of v-autocomplete: typing filters the
 * options. With `multiple`, the selected values are chips in the input;
 * `allowCustomValue` keeps text that matches no option. `virtualized`
 * renders only the options in view, for long lists.
 */
import { computed, ref, useAttrs, type StyleValue } from 'vue'
import { useUiI18n } from '../config'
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
import type { UiSelectItem, UiSelectValue } from './UiSelect.vue'
import {
  selectChipClasses,
  selectChipRemoveClasses as chipRemoveClasses,
  selectChipsClasses,
  selectContentClasses as contentClasses,
  selectEmptyClasses,
  selectItemClasses as itemClasses,
} from './classes'
import VirtualOptionList from './VirtualOptionList.vue'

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
    /** Keep typed text that matches no option as the value */
    allowCustomValue?: boolean
    clearable?: boolean
    /** Implies `clearable` */
    clearLabel?: string
    /** The label of the button that opens the options */
    toggleLabel?: string
    /** Shown when the typed text matches no option */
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
    allowCustomValue: false,
    clearable: false,
    clearLabel: undefined,
    toggleLabel: undefined,
    emptyText: undefined,
    virtualized: false,
    itemHeight: undefined,
    listHeight: 256,
    prependIcon: undefined,
  },
)

const model = defineModel<UiSelectValue>({ default: null })

const { t } = useUiI18n()

const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const rootStyle = computed(() => attrs.style as StyleValue)

const labelMap = computed(
  () => new Map(props.items.map((item) => [item.value, item.label])),
)

function itemToLabel(value: string): string {
  return labelMap.value.get(value) ?? value
}

const box = ref<HTMLElement | null>(null)
const virtualList = ref<InstanceType<typeof VirtualOptionList> | null>(null)

function onHighlight(_value: unknown, details: { index: number }) {
  if (props.virtualized) virtualList.value?.highlight(details.index)
}

// A press on the box beside the input does nothing: a finger needs all of it
const FULL_HEIGHT = 'tw:min-h-(--ui-target-size) tw:-my-(--ui-border-width)'
const boxClasses = `${fieldControlBoxClasses} tw:min-w-48`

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
