import { defineComponent, h } from 'vue'
import { VLayout, VMain, VNavigationDrawer } from 'vuetify/components'
import { useBreakpoints } from '@/services/useBreakpoints'

/**
 * Vuetify's own breakpoints follow useBreakpoints (#2417): a drawer without
 * `mobile` switches with the display config in vuetify.ts (768px), a drawer
 * on a wider rule (as ProductView) gets it explicitly.
 */
export const Drawers = defineComponent({
  setup() {
    const { mobile, lgAndDown } = useBreakpoints()
    return () =>
      h(VLayout, { style: 'height: 300px' }, () => [
        h(VNavigationDrawer, {
          modelValue: true,
          width: 320,
          'data-testid': 'main-drawer',
        }),
        h(VNavigationDrawer, {
          modelValue: true,
          width: 650,
          mobile: lgAndDown.value,
          'data-testid': 'wide-drawer',
        }),
        h(VMain, () =>
          h('output', { 'data-testid': 'mobile' }, String(mobile.value)),
        ),
      ])
  },
})
