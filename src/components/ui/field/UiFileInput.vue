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
    <FileInput
      v-slot="{ state }"
      v-model:value="model"
      :accept="accept"
      :multiple="multiple"
      :max-files="maxFiles"
      :min-size="minSize"
      :max-size="maxSize"
      :name="name"
      :required="required"
      :disabled="disabled"
      class="tw:flex tw:flex-col tw:gap-2 tw:min-w-0 tw:w-full"
      @reject="(rejected) => emit('reject', rejected)"
    >
      <FileInputDropzone v-if="dropzone" :class="dropzoneClasses">
        <UiIcon name="mdi-upload" size="md" color="muted" />
        <span class="tw:text-(length:--ui-font-size) tw:text-(--ui-on-surface)">
          {{ dropzoneText }}
        </span>
        <FileInputTrigger :class="triggerClasses">
          {{ triggerLabel }}
        </FileInputTrigger>
      </FileInputDropzone>
      <div v-else :class="fieldControlBoxClasses">
        <FileInputTrigger :class="[triggerClasses, 'tw:shrink-0']">
          <UiIcon name="mdi-paperclip" size="sm" />
          {{ triggerLabel }}
        </FileInputTrigger>
        <span
          class="tw:min-w-0 tw:flex-1 tw:truncate tw:text-(length:--ui-font-size) tw:text-(--ui-muted)"
        >
          {{
            state.value.length > 1
              ? `${state.value.length} files selected`
              : state.value.length === 1
                ? state.value[0].name
                : placeholder
          }}
        </span>
      </div>
      <FileInputList
        v-if="state.value.length"
        :aria-label="listLabel"
        class="tw:flex tw:flex-col tw:gap-1 tw:min-w-0 tw:w-full"
      >
        <FileInputItem v-slot="{ state: itemState }" :class="fileItemClasses">
          <UiIcon name="mdi-file-outline" size="sm" color="muted" />
          <span
            class="tw:min-w-0 tw:flex-1 tw:truncate tw:text-(length:--ui-font-size)"
          >
            {{ itemState.file.name }}
          </span>
          <span
            class="tw:shrink-0 tw:text-(length:--ui-font-size) tw:text-(--ui-muted)"
          >
            {{ formatFileSize(itemState.file.size) }}
          </span>
          <FileInputItemRemove :class="fieldClearClasses">
            <UiIcon name="mdi-close" size="sm" />
          </FileInputItemRemove>
        </FileInputItem>
      </FileInputList>
    </FileInput>
  </UiField>
</template>

<script setup lang="ts">
import { computed, useAttrs, type StyleValue } from 'vue'
import type { FileInputOptions, FileRejection } from '@ui-sdk/core/file-input'
import {
  FileInput,
  FileInputDropzone,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  FileInputTrigger,
  formatFileSize,
} from '@ui-sdk/vue/file-input'
import { buttonClasses } from '../button/variants'
import UiIcon from '../icon/UiIcon.vue'
import {
  fieldClearClasses,
  fieldControlBoxClasses,
  type UiFieldDensity,
} from './classes'
import {
  useFieldValidation,
  type ValidateOn,
  type ValidationRule,
} from './validation'
import UiField from './UiField.vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    name?: string
    hint?: string
    errors?: string[]
    rules?: ValidationRule<File[]>[]
    validateOn?: ValidateOn
    disabled?: boolean
    required?: boolean
    density?: UiFieldDensity
    accept?: FileInputOptions['accept']
    multiple?: boolean
    maxFiles?: number
    minSize?: number
    maxSize?: number
    dropzone?: boolean
    dropzoneText?: string
    triggerLabel?: string
    placeholder?: string
    listLabel?: string
  }>(),
  {
    label: undefined,
    name: undefined,
    hint: undefined,
    errors: () => [],
    rules: undefined,
    validateOn: 'input',
    disabled: false,
    required: false,
    density: undefined,
    accept: undefined,
    multiple: false,
    maxFiles: undefined,
    minSize: undefined,
    maxSize: undefined,
    dropzone: false,
    dropzoneText: 'Drop files here',
    triggerLabel: 'Choose file',
    placeholder: 'No file selected',
    listLabel: 'Selected files',
  },
)

const emit = defineEmits<{
  reject: [rejected: FileRejection[]]
}>()

const model = defineModel<File[]>({ default: () => [] })

const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const rootStyle = computed(() => attrs.style as StyleValue)

const triggerClasses = buttonClasses('outlined', { size: 'sm' })

const dropzoneClasses = [
  'tw:flex tw:flex-col tw:items-center tw:justify-center tw:gap-2 tw:p-4',
  'tw:rounded-(--ui-radius-container) tw:border-dashed tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface)',
  'tw:data-drag-over:border-(--ui-brand) tw:data-drag-over:bg-(--ui-active)',
  'tw:data-drag-reject:border-(--ui-error)',
  'tw:data-disabled:opacity-50',
].join(' ')

const fileItemClasses = [
  'tw:flex tw:items-center tw:gap-(--ui-control-gap) tw:min-w-0 tw:w-full tw:min-h-(--ui-control-height-sm) tw:px-(--ui-control-px)',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface)',
].join(' ')

const {
  errors: resolvedErrors,
  validate,
  resetValidation,
} = useFieldValidation({
  value: () => model.value,
  rules: () => props.rules,
  externalErrors: () => props.errors,
  validateOn: () => props.validateOn,
  onReset: () => {
    model.value = []
  },
})

defineExpose({ validate, resetValidation })
</script>
