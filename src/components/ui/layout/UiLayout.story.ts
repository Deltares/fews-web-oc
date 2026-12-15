import { defineComponent, h, ref } from 'vue'
import { UiFooter, UiLayout, UiMain, UiSpacer } from './index'
import { UiNavigationDrawer } from '../drawer'
import { UiToolbar } from '../toolbar'
import UiIconButton from '../button/UiIconButton.vue'
import UiList from '../list/UiList.vue'
import UiListItem from '../list/UiListItem.vue'
import { frame, frameProps, type FrameProps } from '../storyFrame'

/** An app: app bar, drawer with a rail, main content and a footer */
export const AppShell = defineComponent({
  props: frameProps,
  setup(props) {
    const open = ref(true)
    const rail = ref(false)
    return () =>
      frame(props as FrameProps, () =>
        h(
          'div',
          { style: 'height: 360px; border: 1px solid var(--ui-border)' },
          [
            h(UiLayout, null, {
              top: () =>
                h(
                  UiToolbar,
                  { tag: 'header', title: 'Delft-FEWS', border: true },
                  {
                    prepend: () =>
                      h(UiIconButton, {
                        icon: 'mdi-menu',
                        label: 'Menu',
                        'data-testid': 'menu',
                        onClick: () => (open.value = !open.value),
                      }),
                    append: () =>
                      h(UiIconButton, {
                        icon: rail.value
                          ? 'mdi-chevron-right'
                          : 'mdi-chevron-left',
                        label: 'Rail',
                        'data-testid': 'rail',
                        onClick: () => (rail.value = !rail.value),
                      }),
                  },
                ),
              default: () => [
                h(
                  UiNavigationDrawer,
                  {
                    open: open.value,
                    'onUpdate:open': (value: boolean) => (open.value = value),
                    rail: rail.value,
                    expandOnHover: true,
                    width: 220,
                    tag: 'nav',
                    label: 'Main',
                    'data-testid': 'drawer',
                  },
                  {
                    default: ({ rail: narrow }: { rail: boolean }) =>
                      h(UiList, { nav: true }, () =>
                        ['Map', 'Charts', 'Reports'].map((title) =>
                          h(UiListItem, {
                            title: narrow ? undefined : title,
                            prependIcon: 'mdi-circle-outline',
                            'aria-label': narrow ? title : undefined,
                            onClick: () => {},
                          }),
                        ),
                      ),
                  },
                ),
                h(UiMain, { 'data-testid': 'main' }, () =>
                  h('p', { style: 'margin: 16px' }, 'Content'),
                ),
              ],
              bottom: () =>
                h(UiFooter, { border: true, 'data-testid': 'footer' }, () => [
                  'Deltares',
                  h(UiSpacer),
                  'v1',
                ]),
            }),
          ],
        ),
      )
  },
})

const cell =
  'padding: 8px; border: 1px solid var(--ui-border); border-radius: var(--ui-radius-control)'

/**
 * `v-container`, `v-row` and `v-col` as Tailwind: a 12 column grid that
 * stacks on small screens
 */
export const Grid = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h('div', { class: 'tw:mx-auto tw:w-full tw:max-w-screen-lg' }, [
          h(
            'div',
            {
              class: 'tw:grid tw:grid-cols-12 tw:gap-4',
              'data-testid': 'grid',
            },
            [
              h(
                'div',
                { class: 'tw:col-span-12 tw:md:col-span-6', style: cell },
                'Half',
              ),
              h(
                'div',
                { class: 'tw:col-span-12 tw:md:col-span-6', style: cell },
                'Half',
              ),
              h(
                'div',
                { class: 'tw:col-span-12 tw:md:col-span-4', style: cell },
                'Third',
              ),
              h(
                'div',
                { class: 'tw:col-span-12 tw:md:col-span-8', style: cell },
                'Two thirds',
              ),
            ],
          ),
          h(
            'div',
            { class: 'tw:mt-4 tw:flex tw:flex-wrap tw:items-center tw:gap-2' },
            [
              h('div', { class: 'tw:grow', style: cell }, 'Fills'),
              h('div', { class: 'tw:shrink-0', style: cell }, 'Fits'),
            ],
          ),
        ]),
      )
  },
})
