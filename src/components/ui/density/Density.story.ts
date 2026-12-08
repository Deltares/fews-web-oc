import { defineComponent, h, onUnmounted, ref } from 'vue'
import { VBtn } from 'vuetify/components'
import UiButton from '../button/UiButton.vue'
import UiSelect, { type UiSelectItem } from '../select/UiSelect.vue'
import { UiMenu, UiMenuContent, UiMenuItem, UiMenuTrigger } from '../menu/index'
import { useDensity, type DensitySetting } from '@/services/useDensity'

const settings: DensitySetting[] = ['auto', 'compact', 'comfortable', 'touch']

const items: UiSelectItem[] = [
  { value: 'waterlevel', label: 'Water level' },
  { value: 'discharge', label: 'Discharge' },
  { value: 'precipitation', label: 'Precipitation' },
]

const row = 'display: flex; flex-wrap: wrap; gap: 8px; align-items: end'

const menuItems = () => [
  h(UiMenuItem, { value: 'refresh' }, () => 'Refresh'),
  h(UiMenuItem, { value: 'download' }, () => 'Download'),
]

const menu = () => [
  h(UiMenuTrigger, { variant: 'outlined' }, () => 'Actions'),
  h(UiMenuContent, null, menuItems),
]

/**
 * The WebOC density on <html>, like in the app: buttons to change the
 * setting, and our controls next to a Vuetify button, which keeps its size.
 * No frame, so `auto` follows the pointer of the browser.
 */
export const OnHtml = defineComponent({
  setup() {
    const density = useDensity()
    const initialSetting = density.setting.value
    onUnmounted(() => density.setSetting(initialSetting))
    const value = ref<string | null>('discharge')

    const settingButton = (setting: DensitySetting) =>
      h(
        UiButton,
        {
          variant: density.setting.value === setting ? 'filled' : 'outlined',
          'aria-pressed': String(density.setting.value === setting),
          onClick: () => density.setSetting(setting),
        },
        () => setting,
      )

    const status = () =>
      h('p', { style: 'margin: 0' }, [
        'Setting ',
        h('output', { 'data-testid': 'setting' }, density.setting.value),
        ', shown ',
        h('output', { 'data-testid': 'density' }, density.name.value),
      ])

    const controls = () =>
      h('div', { style: row }, [
        h(UiButton, { variant: 'filled' }, () => 'Save'),
        h(UiButton, { variant: 'text', 'aria-label': 'Refresh' }, () =>
          h('i', { class: 'mdi mdi-refresh', 'aria-hidden': 'true' }),
        ),
        h(UiSelect, {
          items,
          label: 'Parameter',
          modelValue: value.value,
          'onUpdate:modelValue': (v: string | null) => (value.value = v),
        }),
        h(UiMenu, null, menu),
        h(
          VBtn,
          { color: 'primary', variant: 'flat', 'data-testid': 'v-btn' },
          () => 'Vuetify',
        ),
      ])

    return () =>
      h(
        'div',
        {
          class: 'tw:bg-background tw:text-on-surface',
          style: 'display: grid; gap: 16px; padding: 16px',
        },
        [
          h(
            'div',
            { role: 'group', 'aria-label': 'Density', style: row },
            settings.map(settingButton),
          ),
          status(),
          controls(),
        ],
      )
  },
})
