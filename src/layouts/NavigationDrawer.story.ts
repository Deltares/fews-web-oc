import { createAgent } from '@ui-sdk/vue/agent'
import { computed, defineComponent, h, ref, Teleport } from 'vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { useBreakpoints } from '@/services/useBreakpoints'
import NavigationDrawer from './NavigationDrawer.vue'
import { navigationMode } from './navigationMode'

export const Navigation = defineComponent({
  setup() {
    const { width, canHover } = useBreakpoints()
    const mode = computed(() =>
      navigationMode(width.value, { canHover: canHover.value, minimal: false }),
    )
    const open = ref(mode.value !== 'hidden')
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
          mode: mode.value,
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
