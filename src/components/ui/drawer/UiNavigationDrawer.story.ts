import { defineComponent, h, ref } from 'vue'
import { UiNavigationDrawer } from './index'
import { UiLayout, UiMain } from '../layout'
import UiButton from '../button/UiButton.vue'
import UiList from '../list/UiList.vue'
import UiListItem from '../list/UiListItem.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'

function items(narrow: boolean) {
  return h(UiList, { nav: true }, () =>
    ['Map', 'Charts', 'Reports'].map((title) =>
      h(UiListItem, {
        title: narrow ? undefined : title,
        prependIcon: 'mdi-circle-outline',
        'aria-label': narrow ? title : undefined,
        onClick: () => {},
      }),
    ),
  )
}

function shell(drawer: () => ReturnType<typeof h>, toggle: () => void) {
  return h(
    'div',
    { style: 'height: 280px; border: 1px solid var(--ui-border)' },
    h(UiLayout, null, () => [
      drawer(),
      h(UiMain, { 'data-testid': 'main' }, () =>
        h('div', { style: 'padding: 16px' }, [
          h(
            UiButton,
            { 'data-testid': 'toggle', onClick: toggle },
            () => 'Toggle',
          ),
        ]),
      ),
    ]),
  )
}

export const Permanent = defineComponent({
  props: { ...frameProps, location: { type: String, default: 'start' } },
  setup(props) {
    const open = ref(true)
    return () =>
      frame(props as FrameProps, () =>
        shell(
          () =>
            h(
              UiNavigationDrawer,
              {
                open: open.value,
                'onUpdate:open': (value: boolean) => (open.value = value),
                location: props.location as 'start' | 'end',
                width: 200,
                label: 'Sections',
                'data-testid': 'drawer',
              },
              { default: () => items(false) },
            ),
          () => (open.value = !open.value),
        ),
      )
  },
})

export const Rail = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        shell(
          () =>
            h(
              UiNavigationDrawer,
              {
                rail: true,
                expandOnHover: true,
                width: 200,
                railWidth: 48,
                tag: 'nav',
                label: 'Main',
                'data-testid': 'drawer',
              },
              {
                default: ({ rail }: { rail: boolean }) => [
                  h(
                    'span',
                    { 'data-testid': 'rail-state', hidden: true },
                    String(rail),
                  ),
                  items(rail),
                ],
              },
            ),
          () => {},
        ),
      )
  },
})

export const Temporary = defineComponent({
  props: frameProps,
  setup(props) {
    const open = ref(false)
    const closed = ref(0)
    return () =>
      frame(props as FrameProps, () => [
        shell(
          () =>
            h(
              UiNavigationDrawer,
              {
                open: open.value,
                'onUpdate:open': (value: boolean) => (open.value = value),
                onClosed: () => closed.value++,
                temporary: true,
                width: 240,
                tag: 'nav',
                label: 'Main',
                'data-testid': 'drawer',
              },
              { default: () => items(false) },
            ),
          () => (open.value = true),
        ),
        h('output', { 'data-testid': 'closed' }, String(closed.value)),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Permanent, Rail)
