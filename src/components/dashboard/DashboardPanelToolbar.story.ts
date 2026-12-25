import { defineComponent, h, toRef, type PropType } from 'vue'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import { provideDashboardPanel } from '@/services/useDashboardPanel'
import DashboardPanelActions from './DashboardPanelActions.vue'
import DashboardPanelTitle from './DashboardPanelTitle.vue'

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
}

/**
 * The toolbar of a display in a dashboard panel: the name of the panel and
 * the valid time at the start, the buttons of the display, and the buttons of
 * the panel at the end.
 */
export const Toolbar = defineComponent({
  props: toolbarProps,
  setup(props) {
    // The parts only need the panel; DashboardItem makes the real one
    provideDashboardPanel({
      panelId: 'story',
      description: () => ({ nodeName: props.name, typeName: 'Reports' }),
      headingId: 'story-panel-heading',
      width: toRef(props, 'width'),
    })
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
    const toolbar = () =>
      h(
        'div',
        { style: { width: `${props.width}px` } },
        h(UiToolbar, null, { default: buttons }),
      )
    return () => frame(props as FrameProps, toolbar)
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
