import { defineComponent, h } from 'vue'
import { VAlert, VBtn, VIcon, VList, VListItem } from 'vuetify/components'
import UiIcon from './UiIcon.vue'
import type { UiIconColor, UiIconSize } from './icon'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'
import { row } from '../storyParts'
import { configManager } from '@/services/application-config'

/** A labelled cell, so every icon can be found by its caption */
function cell(caption: string, icon: Record<string, unknown>) {
  return h(
    'figure',
    {
      'data-testid': caption,
      style:
        'margin: 0; display: grid; justify-items: center; gap: 4px; min-width: 64px',
    },
    [
      h(UiIcon, icon),
      h('figcaption', { style: 'font-size: 12px; opacity: 0.7' }, caption),
    ],
  )
}

function section(title: string, cells: ReturnType<typeof cell>[]) {
  return h('section', { 'aria-label': title }, [
    h('h3', { style: 'margin: 0 0 8px; font-size: 14px' }, title),
    h('div', { style: row }, cells),
  ])
}

const sizes: UiIconSize[] = ['sm', 'md', 'lg', 16, '1.5em']
const colors: UiIconColor[] = [
  'primary',
  'secondary',
  'muted',
  'error',
  'warning',
  'success',
  'info',
]

/**
 * MDI glyphs and a FEWS resource icon, the density sizes and fixed sizes,
 * the colour tokens, and a labelled next to a decorative icon.
 */
/** Resource icons come from the FEWS PI webservice; tests mock it */
function useTestWebservices() {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
  })
}

export const Icons = defineComponent({
  props: frameProps,
  setup(props) {
    useTestWebservices()
    return () =>
      frame(props as FrameProps, () =>
        h('div', { style: 'display: grid; gap: 16px' }, [
          section('Names', [
            cell('mdi', { name: 'mdi-map-marker' }),
            cell('resource', { name: 'fews:spatial.svg' }),
            cell('spin', { name: 'mdi-loading mdi-spin' }),
            cell('unknown', { name: 'not-an-icon' }),
            cell('empty', { name: '' }),
          ]),
          section(
            'Sizes',
            sizes.map((size) =>
              cell(`size ${size}`, { name: 'mdi-layers', size }),
            ),
          ),
          section(
            'Colours',
            colors.map((color) => cell(color, { name: 'mdi-alert', color })),
          ),
          section('Accessibility', [
            cell('decorative', { name: 'mdi-information' }),
            cell('labelled', { name: 'mdi-information', label: 'Information' }),
          ]),
        ]),
      )
  },
})

/** An icon inherits the text colour (currentColor) */
export const CurrentColor = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h('p', { 'data-testid': 'text', class: 'tw:text-error', style: row }, [
          h(UiIcon, { name: 'mdi-alert-octagon' }),
          'Error',
        ]),
      )
  },
})

/**
 * The Vuetify bridge (until Vuetify is removed): `fews:` in Vuetify icon
 * props renders UiIcon, UiIcon in list item slots is dimmed like `v-icon`,
 * and the close button of an alert (an icon button through the slot's
 * defaults) next to a `v-icon` reference.
 */
export const VuetifyBridge = defineComponent({
  setup() {
    useTestWebservices()
    return () =>
      h('div', { style: 'display: grid; gap: 16px; padding: 16px' }, [
        h(VList, { density: 'compact' }, () => [
          h(VListItem, {
            title: 'Resource',
            prependIcon: 'fews:spatial.svg',
            'data-testid': 'list-resource',
          }),
          h(
            VListItem,
            { title: 'Glyph', 'data-testid': 'list-mdi' },
            { prepend: () => h(UiIcon, { name: 'mdi-map', size: '1.5em' }) },
          ),
          h(VListItem, {
            title: 'Reference',
            prependIcon: 'mdi-map',
            'data-testid': 'list-v-icon',
          }),
        ]),
        h(VBtn, {
          icon: 'fews:spatial.svg',
          'aria-label': 'Resource button',
        }),
        h(
          VAlert,
          { closable: true, text: 'Alert', 'data-testid': 'alert' },
          {
            close: () =>
              h(
                VBtn,
                { variant: 'text', size: 'small', 'aria-label': 'Close' },
                () => h(UiIcon, { name: 'mdi-close', size: '1.25em' }),
              ),
          },
        ),
        h(
          VAlert,
          { closable: true, text: 'Reference', 'data-testid': 'alert-v-icon' },
          {
            close: () =>
              h(
                VBtn,
                { variant: 'text', size: 'small', 'aria-label': 'Close' },
                () => h(VIcon, { icon: 'mdi-close', size: 'small' }),
              ),
          },
        ),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Icons, CurrentColor)
