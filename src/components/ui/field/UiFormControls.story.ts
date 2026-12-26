import { defineComponent, h, ref } from 'vue'
import type { CheckedState } from '@ui-sdk/vue/checkbox'
import UiButton from '../button/UiButton.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'
import {
  UiCheckbox,
  UiColorPicker,
  UiFileInput,
  UiForm,
  UiNumberField,
  UiSlider,
  UiSwitch,
  UiTextField,
  UiTextarea,
} from './index'

export const Controls = defineComponent({
  props: frameProps,
  setup(props) {
    const notes = ref('Initial note')
    const threshold = ref<number | null>(1.5)
    const active = ref<CheckedState>(false)
    const alerts = ref(true)
    const level = ref<number | number[]>(40)
    const files = ref<File[]>([])
    const color = ref('#1867c0')

    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: grid; gap: 16px; max-width: 360px;' }, [
          h(UiTextarea, {
            label: 'Notes',
            hint: 'Multi-line observation notes',
            clearable: true,
            clearLabel: 'Clear notes',
            modelValue: notes.value,
            'onUpdate:modelValue': (v: string) => (notes.value = v),
          }),
          h('output', { 'data-testid': 'notes' }, notes.value),

          h(UiNumberField, {
            label: 'Threshold',
            hint: 'Supports partial decimals like 0.001',
            step: 0.5,
            min: -10,
            max: 100,
            modelValue: threshold.value,
            'onUpdate:modelValue': (v: number | null) => (threshold.value = v),
          }),
          h(
            'output',
            { 'data-testid': 'threshold' },
            threshold.value === null ? '' : String(threshold.value),
          ),

          h(UiCheckbox, {
            label: 'Acknowledge warning',
            modelValue: active.value,
            'onUpdate:modelValue': (v: CheckedState) => (active.value = v),
          }),
          h('output', { 'data-testid': 'checkbox' }, String(active.value)),

          h(UiSwitch, {
            label: 'Enable alerts',
            modelValue: alerts.value,
            'onUpdate:modelValue': (v: boolean) => (alerts.value = v),
          }),
          h('output', { 'data-testid': 'switch' }, String(alerts.value)),

          h(UiSlider, {
            label: 'Opacity',
            min: 0,
            max: 100,
            step: 10,
            showValue: true,
            modelValue: level.value,
            'onUpdate:modelValue': (v: number | number[]) => (level.value = v),
          }),
          h('output', { 'data-testid': 'slider' }, String(level.value)),

          h(UiFileInput, {
            label: 'Attachment',
            accept: '.csv,.json',
            multiple: true,
            modelValue: files.value,
            'onUpdate:modelValue': (v: File[]) => (files.value = v),
          }),
          h(
            'output',
            {
              'data-testid': 'files',
              style: 'min-width: 0; overflow-wrap: anywhere;',
            },
            files.value.map((f) => f.name).join(','),
          ),

          h(UiColorPicker, {
            label: 'Series color',
            modelValue: color.value,
            'onUpdate:modelValue': (v: string) => (color.value = v),
          }),
          h('output', { 'data-testid': 'color' }, color.value),
        ]),
      ])
  },
})

/** Number fields with groups, whole numbers, a large step and percents */
export const NumberFields = defineComponent({
  props: {
    ...frameProps,
    locale: { type: String, default: 'en-GB' },
  },
  setup(props) {
    const values = ref<Record<string, number | null>>({
      Plain: 1234.5,
      Days: 2,
      Limit: 20000,
      Share: 0.25,
    })
    const options = {
      Plain: { max: 5000, wheel: true },
      Days: { min: 1, max: 365, format: { maximumFractionDigits: 0 } },
      Limit: { min: 1, step: 10000, format: { maximumFractionDigits: 0 } },
      Share: { format: { style: 'percent', maximumFractionDigits: 1 } },
    } as const
    return () =>
      frame(props as FrameProps, () => [
        ...Object.entries(options).map(([label, fieldProps]) =>
          h(UiNumberField, {
            key: label,
            ...fieldProps,
            label,
            locale: props.locale,
            modelValue: values.value[label],
            'onUpdate:modelValue': (value: number | null) =>
              (values.value = { ...values.value, [label]: value }),
          }),
        ),
        h('output', { 'data-testid': 'values' }, JSON.stringify(values.value)),
      ])
  },
})

export const ValidationForm = defineComponent({
  props: frameProps,
  setup(props) {
    const formRef = ref<InstanceType<typeof UiForm> | null>(null)
    const valid = ref<boolean | null>(null)
    const name = ref('')
    const code = ref('')
    const accepted = ref<CheckedState>(false)
    const externalErrors = ref<string[]>([])
    const lastSubmit = ref('')

    const requiredRule = (v: string) =>
      v.trim().length > 0 ? true : 'Required'
    const minLenRule = (v: string) =>
      v.trim().length >= 3 ? true : 'Must be at least 3 characters'
    const acceptRule = (v: CheckedState) =>
      v === true ? true : 'Must accept terms'

    return () =>
      frame(props as FrameProps, () => [
        h(
          UiForm,
          {
            ref: formRef,
            modelValue: valid.value,
            'onUpdate:modelValue': (v: boolean | null) => (valid.value = v),
            onSubmit: (e: SubmitEvent & { valid: boolean }) => {
              lastSubmit.value = e.valid ? 'valid' : 'invalid'
            },
          },
          () => [
            h('div', { style: 'display: grid; gap: 12px; max-width: 340px;' }, [
              h(UiTextField, {
                label: 'Name',
                validateOn: 'blur',
                rules: [requiredRule, minLenRule],
                errors: externalErrors.value,
                modelValue: name.value,
                'onUpdate:modelValue': (v: string) => (name.value = v),
              }),
              h(UiTextField, {
                label: 'Code',
                validateOn: 'submit',
                rules: [requiredRule],
                modelValue: code.value,
                'onUpdate:modelValue': (v: string) => (code.value = v),
              }),
              h(UiCheckbox, {
                label: 'Accept terms',
                validateOn: 'submit',
                rules: [acceptRule],
                modelValue: accepted.value,
                'onUpdate:modelValue': (v: CheckedState) =>
                  (accepted.value = v),
              }),
              h('div', { style: 'display: flex; gap: 8px; flex-wrap: wrap;' }, [
                h(
                  UiButton,
                  { type: 'submit', variant: 'filled' },
                  () => 'Submit',
                ),
                h(
                  UiButton,
                  {
                    type: 'button',
                    variant: 'outlined',
                    onClick: () => formRef.value?.resetValidation(),
                  },
                  () => 'Reset validation',
                ),
                h(
                  UiButton,
                  {
                    type: 'button',
                    variant: 'outlined',
                    onClick: () => formRef.value?.reset(),
                  },
                  () => 'Reset form',
                ),
                h(
                  UiButton,
                  {
                    type: 'button',
                    variant: 'text',
                    onClick: () => {
                      externalErrors.value = externalErrors.value.length
                        ? []
                        : ['Required', 'Server error']
                    },
                  },
                  () => 'Toggle external error',
                ),
              ]),
              h('output', { 'data-testid': 'form-valid' }, String(valid.value)),
              h('output', { 'data-testid': 'last-submit' }, lastSubmit.value),
            ]),
          ],
        ),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Controls, ValidationForm)
