import { defineComponent, h, ref, toRef, type PropType } from 'vue'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import {
  provideDashboardPanel,
  provideDashboardPanels,
} from '@/services/useDashboardPanel'
import DashboardPanelActions from './DashboardPanelActions.vue'
import DashboardPanelTitle from './DashboardPanelTitle.vue'

/** A panel as `DashboardItem` makes it, around the toolbar of the story */
const StoryPanel = defineComponent({
  props: {
    name: { type: String, required: true },
    width: { type: Number, required: true },
    fullDisplay: { type: Boolean, default: true },
  },
  setup(props, { slots }) {
    const width = toRef(props, 'width')
    const panel = provideDashboardPanel({
      panelId: 'story',
      name: () => props.name,
      headingId: 'story-panel-heading',
      width,
      fullDisplay: () =>
        props.fullDisplay
          ? { component: 'report', node: { id: 'forecast' } as TopologyNode }
          : undefined,
    })
    return () =>
      h(
        'section',
        {
          'aria-labelledby': panel.headingId,
          style: {
            width: `${props.width}px`,
            border: 'var(--ui-border-width) solid var(--ui-border)',
          },
        },
        [
          slots.default?.(),
          h('output', { 'data-testid': 'enlarged' }, `${panel.enlarged.value}`),
        ],
      )
  },
})

const editLabel = () => 'Edit'

const toolbarProps = {
  ...frameProps,
  /** The width of the panel in px */
  width: { type: Number, default: 840 },
  name: { type: String, default: 'Forecast report' },
  /** The name the toolbar of the display shows itself */
  shownName: { type: String, default: undefined },
  validTime: {
    type: Date as PropType<Date | null>,
    default: () => new Date('2026-12-25T02:30:00Z'),
  },
  fullTimeFrom: { type: Number, default: 560 },
  /** Whether the node of the panel has a full display for what it shows */
  fullDisplay: { type: Boolean, default: true },
}

/**
 * The toolbar of a display in a dashboard panel: the name of the panel and
 * the valid time at the start, the buttons of the display, and the buttons of
 * the panel at the end.
 */
export const Toolbar = defineComponent({
  props: toolbarProps,
  setup(props) {
    const opened = ref(0)
    provideDashboardPanels(
      () => [],
      () => {
        opened.value += 1
      },
    )
    const buttons = () => [
      h(DashboardPanelTitle, {
        shownName: props.shownName,
        validTime: props.validTime,
        fullTimeFrom: props.fullTimeFrom,
      }),
      props.shownName
        ? h('span', { class: 'tw:truncate tw:px-2' }, props.shownName)
        : null,
      h(UiSpacer),
      h(UiButton, { class: 'tw:shrink-0' }, { default: editLabel }),
      h(UiIconButton, {
        icon: 'mdi-download',
        label: 'Download',
        class: 'tw:shrink-0',
      }),
      h(DashboardPanelActions),
    ]
    const toolbar = () => h(UiToolbar, null, { default: buttons })
    const panel = () =>
      h(
        StoryPanel,
        {
          name: props.name,
          width: props.width,
          fullDisplay: props.fullDisplay,
        },
        { default: toolbar },
      )
    return () =>
      frame(props as FrameProps, () => [
        panel(),
        h('output', { 'data-testid': 'opened' }, `${opened.value}`),
      ])
  },
})

/** A panel of 380px: the name gives way, the time is short */
export const Narrow = defineComponent({
  props: {
    ...toolbarProps,
    width: { type: Number, default: 380 },
    name: {
      type: String,
      default: 'Forecast report of the northern catchments',
    },
  },
  setup: (props) => () => h(Toolbar, props),
})

/** Outside a dashboard the parts of the panel render nothing */
export const OutsideDashboard = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () =>
        h(UiToolbar, { 'data-testid': 'toolbar' }, () => [
          h(DashboardPanelTitle, { validTime: new Date() }),
          h(UiButton, null, () => 'Edit'),
          h(DashboardPanelActions),
        ]),
      )
  },
})
