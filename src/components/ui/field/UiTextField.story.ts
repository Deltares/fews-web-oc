import { createAgent } from '@ui-sdk/vue/agent'
import { defineComponent, h, ref } from 'vue'
import UiButton from '../button/UiButton.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'
import UiTextField from './UiTextField.vue'

export const Default = defineComponent({
  props: { ...frameProps, disabled: { type: Boolean, default: false } },
  setup(props) {
    const value = ref('initial')
    const errors = ref<string[]>([])
    const agent = createAgent()
    const agentResult = ref('')
    return () =>
      frame(props as FrameProps, () => [
        h(UiTextField, {
          label: 'Station',
          name: 'station',
          hint: 'Enter a station name',
          errors: errors.value,
          clearLabel: 'Clear station',
          style: 'max-width: 340px',
          disabled: props.disabled,
          modelValue: value.value,
          'onUpdate:modelValue': (v: string) => (value.value = v),
        }),
        h('output', { 'data-testid': 'value' }, value.value),
        h('div', { style: 'display: flex; gap: 8px;' }, [
          h(
            UiButton,
            {
              onClick: () =>
                (errors.value = errors.value.length ? [] : ['Unknown station']),
            },
            () => 'Toggle error',
          ),
          h(
            UiButton,
            {
              onClick: async () => {
                const result = await agent.act({
                  steps: [
                    { ref: 'Station', action: 'setValue', args: ['Delta'] },
                  ],
                })
                agentResult.value = result.ok
                  ? 'ok'
                  : (result.error?.message ?? 'failed')
              },
            },
            () => 'Set station as agent',
          ),
        ]),
        h('output', { 'data-testid': 'agent-result' }, agentResult.value),
      ])
  },
})

export const NativeValidation = defineComponent({
  setup() {
    const value = ref('')
    return () =>
      h('form', [
        h(UiTextField, {
          label: 'Email',
          type: 'email',
          required: true,
          modelValue: value.value,
          'onUpdate:modelValue': (v: string) => (value.value = v),
        }),
        h('button', { type: 'submit' }, 'Submit'),
      ])
  },
})

export const Options = defineComponent({
  props: frameProps,
  setup(props) {
    const query = ref('Rhine')
    const readonlyVal = ref('Locked value')
    return () =>
      frame(props as FrameProps, () => [
        h(UiTextField, {
          'aria-label': 'Quick filter',
          placeholder: 'Search stations',
          prependIcon: 'mdi-magnify',
          appendIcon: 'mdi-filter-variant',
          clearable: true,
          clearLabel: 'Clear filter',
          class: 'custom-field-class',
          style: 'max-width: 280px',
          modelValue: query.value,
          'onUpdate:modelValue': (v: string) => (query.value = v),
        }),
        h(UiTextField, {
          label: 'Readonly code',
          readonly: true,
          clearable: true,
          style: 'max-width: 280px',
          modelValue: readonlyVal.value,
          'onUpdate:modelValue': (v: string) => (readonlyVal.value = v),
        }),
        h('output', { 'data-testid': 'query' }, query.value),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Default, Options)
