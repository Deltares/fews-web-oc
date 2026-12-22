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
      data-name="ui-file-input"
      class="tw:flex tw:flex-col tw:gap-2 tw:min-w-0 tw:w-full"
      @reject="(rejected) => emit('reject', rejected)"
    >
      <FileInputDropzone v-if="dropzone" :class="fileDropzoneClasses">
        <UiIcon name="mdi-upload" size="md" color="muted" />
        <span class="tw:text-(length:--ui-font-size) tw:text-(--ui-on-surface)">
          {{ dropzoneText ?? t('common.dropFilesHere') }}
        </span>
        <FileInputTrigger :class="triggerClasses">
          {{ triggerLabel ?? t('common.chooseFile') }}
        </FileInputTrigger>
      </FileInputDropzone>
      <div v-else :class="fieldControlBoxClasses">
        <FileInputTrigger :class="[triggerClasses, 'tw:shrink-0']">
          <UiIcon name="mdi-paperclip" size="sm" />
          {{ triggerLabel ?? t('common.chooseFile') }}
        </FileInputTrigger>
        <span
          class="tw:min-w-0 tw:flex-1 tw:truncate tw:text-(length:--ui-font-size) tw:text-(--ui-muted)"
        >
          {{
            state.value.length > 1
              ? t('common.filesSelected', { count: state.value.length })
              : state.value.length === 1
                ? state.value[0].name
                : (placeholder ?? t('common.noFileSelected'))
          }}
        </span>
      </div>
      <FileInputList
        v-if="state.value.length"
        :aria-label="listLabel ?? t('common.selectedFiles')"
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
          <FileInputItemRemove
            :aria-label="t('common.removeFile', { name: itemState.file.name })"
            :class="fieldClearClasses"
          >
            <UiIcon name="mdi-close" size="sm" />
          </FileInputItemRemove>
        </FileInputItem>
      </FileInputList>
    </FileInput>
  </UiField>
</template>

<script setup lang="ts">
/**
 * A file input in a field, in place of v-file-input: a button, or a drop zone
 * with `dropzone`, and the list of selected files with their sizes. Files
 * that don't pass `accept`, `maxSize` and the other limits are emitted with
 * `reject`.
 */
import { computed, useAttrs, type StyleValue } from 'vue'
import { useUiI18n } from '../config'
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
  fileDropzoneClasses,
  fileItemClasses,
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
    /** A drop zone for dragged files, with the button in it */
    dropzone?: boolean
    dropzoneText?: string
    triggerLabel?: string
    /** Shown while no file is selected */
    placeholder?: string
    /** The accessible name of the list of selected files */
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
    dropzoneText: undefined,
    triggerLabel: undefined,
    placeholder: undefined,
    listLabel: undefined,
  },
)

const emit = defineEmits<{
  reject: [rejected: FileRejection[]]
}>()

const model = defineModel<File[]>({ default: () => [] })

const { t } = useUiI18n()

const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const rootStyle = computed(() => attrs.style as StyleValue)

const triggerClasses = buttonClasses('outlined', { size: 'sm' })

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
