import { h } from 'vue'
import type { UiSelectItem } from './select/UiSelect.vue'
import { UiMenuContent, UiMenuItem, UiMenuTrigger } from './menu/index'

/** Parts shared by the stories that show our controls together */

export const items: UiSelectItem[] = [
  { value: 'waterlevel', label: 'Water level' },
  { value: 'discharge', label: 'Discharge' },
  { value: 'precipitation', label: 'Precipitation' },
]

export const row = 'display: flex; flex-wrap: wrap; gap: 8px; align-items: end'

const menuItems = () => [
  h(UiMenuItem, { value: 'refresh' }, () => 'Refresh'),
  h(UiMenuItem, { value: 'download' }, () => 'Download'),
]

/** The content of a UiMenu: an "Actions" trigger with two items */
export const menu = () => [
  h(UiMenuTrigger, { variant: 'outlined' }, () => 'Actions'),
  h(UiMenuContent, null, menuItems),
]
