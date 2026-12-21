import { createAgent } from '@ui-sdk/vue/agent'
import { defineComponent, h, ref, Teleport } from 'vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { useBreakpoints } from '@/services/useBreakpoints'
import NavigationDrawer from './NavigationDrawer.vue'

export const Navigation = defineComponent({
  setup() {
    const { mobile } = useBreakpoints()
    const open = ref(!mobile.value)
    const agent = createAgent()
    const result = ref('')
    return () =>
      h('div', { class: 'tw:h-dvh' }, [
        h(UiIconButton, {
          icon: 'mdi-menu',
          label: 'Toggle navigation',
          onClick: () => (open.value = !open.value),
        }),
        h(NavigationDrawer, {
          modelValue: open.value,
          'onUpdate:modelValue': (value) => (open.value = value),
        }),
        h(Teleport, { defer: true, to: '#web-oc-sidebar-target' }, [
          h('input', { 'aria-label': 'Filter nodes' }),
        ]),
        h(
          'button',
          { onClick: () => (result.value = JSON.stringify(agent.snapshot())) },
          'Inspect controls',
        ),
        h('output', result.value),
      ])
  },
})
