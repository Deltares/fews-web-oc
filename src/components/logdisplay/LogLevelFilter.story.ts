import { defineComponent, h, ref } from 'vue'
import LogLevelFilter from './LogLevelFilter.vue'

export const Multiple = defineComponent(() => {
  const levels = ref(['INFO'])
  return () =>
    h('div', [
      h(LogLevelFilter, {
        modelValue: levels.value,
        'onUpdate:modelValue': (value: string[]) => {
          levels.value = value
        },
      }),
      h('output', levels.value.join(',')),
    ])
})
