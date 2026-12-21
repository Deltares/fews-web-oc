import { defineComponent, h, ref } from 'vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import {
  UiMenu,
  UiMenuContent,
  UiMenuItem,
  UiMenuTrigger,
} from '@/components/ui/menu'
import { useDefinedShortcut } from '@/services/useShortcut'
import ShortcutBadge from '@/components/shortcuts/ShortcutBadge.vue'
import { setupShortcutStory } from '@/components/shortcuts/storySetup'
import ShortcutHintsStatus from '@/components/shortcuts/ShortcutHintsStatus.vue'
import KeyboardShortcutsDialog from './KeyboardShortcutsDialog.vue'

/**
 * The keyboard shortcuts dialog, opened with ? as in the app, or from a help
 * menu, with a Search button that shows its shortcut badge on the page.
 * `singleKeyShortcuts` sets the user setting of that name.
 */
export const Default = defineComponent({
  props: {
    singleKeyShortcuts: { type: Boolean, default: true },
  },
  setup(props) {
    setupShortcutStory(props.singleKeyShortcuts)

    const open = ref(false)
    const searches = ref(0)
    useDefinedShortcut('global.showShortcuts', () => (open.value = true))
    useDefinedShortcut('global.search', () => searches.value++)

    return () => [
      h(UiMenu, null, () => [
        h(UiMenuTrigger, null, () => 'Help'),
        h(UiMenuContent, null, () =>
          h(
            UiMenuItem,
            { onSelect: () => (open.value = true) },
            () => 'Keyboard shortcuts',
          ),
        ),
      ]),
      h(UiButton, null, () => 'Focus target'),
      h(UiButton, { onClick: () => searches.value++ }, () => [
        'Search',
        h(ShortcutBadge, { shortcut: 'global.search' }),
      ]),
      h('span', { 'data-test-id': 'searches' }, String(searches.value)),
      h(ShortcutHintsStatus),
      h(KeyboardShortcutsDialog, {
        modelValue: open.value,
        'onUpdate:modelValue': (value: boolean) => (open.value = value),
      }),
    ]
  },
})
