import { defineComponent, h, ref } from 'vue'
import { Listbox, ListboxItem } from '@ui-sdk/vue/listbox'
import UiButton from '@/components/ui/button/UiButton.vue'
import { UiDialog } from '@/components/ui/dialog'
import { UiTree } from '@/components/ui/tree'
import {
  UiMenu,
  UiMenuContent,
  UiMenuItem,
  UiMenuTrigger,
} from '@/components/ui/menu'
import KeyboardShortcutsDialog from '@/components/dialog/KeyboardShortcutsDialog.vue'
import ReactiveIframe from '@/components/products/ReactiveIframe.vue'
import { setupShortcutStory } from '@/components/shortcuts/storySetup'
import { useDefinedShortcut } from '@/services/useShortcut'
import { showShortcutHints } from '@/services/useShortcut/hints'
import DateTimeSlider from './DateTimeSlider.vue'

/** Hourly dates from noon; the story starts at 14:00 and now is 16:00 */
const dates = Array.from(
  { length: 7 },
  (_, i) => new Date(Date.UTC(2026, 0, 1, 12 + i)),
)

/** A slider with its own time, which it writes below itself */
const Display = defineComponent({
  props: {
    name: { type: String, required: true },
    isLoading: { type: Boolean, default: false },
    start: { type: Number, default: 2 },
  },
  setup(props) {
    const selected = ref(dates[props.start])
    const doFollowNow = ref(false)
    return () =>
      h('div', { 'data-testid': props.name, style: { padding: '4px' } }, [
        h(
          UiButton,
          { style: { marginBottom: '48px' } },
          () => `Focus ${props.name}`,
        ),
        h(DateTimeSlider, {
          dates,
          now: dates[4],
          playInterval: 100,
          isLoading: props.isLoading,
          selectedDate: selected.value,
          'onUpdate:selectedDate': (date: Date) => (selected.value = date),
          doFollowNow: doFollowNow.value,
          'onUpdate:doFollowNow': (value: boolean) =>
            (doFollowNow.value = value),
        }),
        h(
          'output',
          { 'data-testid': `${props.name}-time` },
          `${selected.value.getUTCHours()}:00`,
        ),
      ])
  },
})

function setup(singleKeyShortcuts: boolean) {
  setupShortcutStory(singleKeyShortcuts)
  const isDialogOpen = ref(false)
  const searches = ref(0)
  useDefinedShortcut('global.showShortcuts', () => (isDialogOpen.value = true))
  useDefinedShortcut('global.search', () => searches.value++)
  return { isDialogOpen, searches }
}

const shortcutsDialog = (isOpen: { value: boolean }) =>
  h(KeyboardShortcutsDialog, {
    modelValue: isOpen.value,
    'onUpdate:modelValue': (value: boolean) => (isOpen.value = value),
  })

/**
 * One slider, with things around it that use letters themselves. `isLoading`
 * is a picture that does not come.
 */
export const Default = defineComponent({
  props: {
    singleKeyShortcuts: { type: Boolean, default: true },
    isLoading: { type: Boolean, default: false },
    hasSlider: { type: Boolean, default: true },
  },
  setup(props) {
    const { isDialogOpen, searches } = setup(props.singleKeyShortcuts)
    const chosen = ref<string>('alpha')
    const isOtherDialogOpen = ref(false)
    const content = () => [
      h('input', { 'aria-label': 'Note' }),
      h('select', { 'aria-label': 'Unit' }, [h('option', 'metre')]),
      h(
        Listbox,
        {
          'aria-label': 'Stations',
          value: chosen.value,
          'onUpdate:value': (value: unknown) => (chosen.value = String(value)),
        },
        () =>
          ['alpha', 'north', 'other'].map((value) =>
            h(ListboxItem, { key: value, value }, () => value),
          ),
      ),
      h(UiTree, {
        'aria-label': 'Areas',
        items: [
          { value: 'east', label: 'east' },
          { value: 'north', label: 'north' },
        ],
      }),
      h(UiMenu, null, () => [
        h(UiMenuTrigger, null, () => 'Menu'),
        h(UiMenuContent, null, () =>
          ['export', 'new'].map((item) =>
            h(UiMenuItem, { key: item }, () => item),
          ),
        ),
      ]),
      h(
        UiButton,
        { onClick: () => (isOtherDialogOpen.value = true) },
        () => 'Open dialog',
      ),
      h(
        UiDialog,
        {
          title: 'Question',
          open: isOtherDialogOpen.value,
          'onUpdate:open': (value: boolean) =>
            (isOtherDialogOpen.value = value),
        },
        () => h(UiButton, null, () => 'In the dialog'),
      ),
      h(UiButton, { onClick: showShortcutHints }, () => 'Show hints'),
      props.hasSlider
        ? h(Display, { name: 'map', isLoading: props.isLoading })
        : null,
      h('output', { 'data-testid': 'searches' }, String(searches.value)),
      shortcutsDialog(isDialogOpen),
    ]
    return () => h('div', content())
  },
})

/**
 * A dashboard: a shared slider, a panel without a slider and a panel with one
 * of its own, as a micro frontend has.
 */
export const Dashboard = defineComponent({
  setup() {
    setup(true)
    const panel = (content: unknown) =>
      h('section', { 'data-testid': 'dashboard-panel' }, [content as never])
    return () =>
      h('div', [
        panel(h(UiButton, null, () => 'Focus chart')),
        panel(h(Display, { name: 'remote', start: 1 })),
        h('div', [h(Display, { name: 'shared', start: 3 })]),
      ])
  },
})

/** Two sliders and nothing that says which one is meant */
export const TwoDisplays = defineComponent({
  setup() {
    setup(true)
    return () =>
      h('div', [
        h(UiButton, null, () => 'Elsewhere'),
        h(Display, { name: 'first' }),
        h(Display, { name: 'second' }),
      ])
  },
})

const report = `<!doctype html><html><head><title>Bulletin</title></head><body>
  <h1>Bulletin</h1>
  <button>In the report</button>
  <input aria-label="Remark">
  <div contenteditable="true" aria-label="Editor" role="textbox">Text</div>
  <ul role="listbox" aria-label="Choice"><li role="option" tabindex="0">one</li></ul>
  <button id="own">Own keys</button>
  <output id="heard"></output>
  <script>
    document.getElementById('own').addEventListener('keydown', (event) => {
      event.preventDefault()
      document.getElementById('heard').textContent = event.key
    })
  </script>
</body></html>`

const blob = (html: string) =>
  URL.createObjectURL(new Blob([html], { type: 'text/html' }))

/** A server report next to a slider; `isOtherOrigin` for a foreign one */
export const Report = defineComponent({
  props: { isOtherOrigin: { type: Boolean, default: false } },
  setup(props) {
    const { isDialogOpen, searches } = setup(true)
    // A data address is of an origin of its own
    const src = props.isOtherOrigin
      ? `data:text/html,${encodeURIComponent(report)}`
      : blob(report)
    return () =>
      h('div', [
        h(ReactiveIframe, { src, style: { width: '600px' } }),
        h(Display, { name: 'map' }),
        h('output', { 'data-testid': 'searches' }, String(searches.value)),
        shortcutsDialog(isDialogOpen),
      ])
  },
})
