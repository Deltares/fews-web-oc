import { defineComponent, h, inject, type PropType, type VNode } from 'vue'
import {
  TreeGroup,
  TreeItem,
  TreeItemCheckbox,
  TreeItemIndicator,
  TreeItemLabel,
} from '@ui-sdk/vue/tree'
import UiIcon from '../icon/UiIcon.vue'
import {
  listIndent,
  listSubtitleClasses,
  listTextClasses,
  listTitleClasses,
} from '../list/classes'
import {
  treeContextKey,
  treeGroupClasses,
  treeIndicatorClasses,
  treeItemClasses,
  treeLabelClasses,
  type UiTreeItem,
} from './tree'

/** What the slots of a UiTree get */
export interface UiTreeItemState {
  expanded: boolean
  selected: boolean
  checked: boolean | 'indeterminate'
  disabled: boolean
  branch: boolean
  level: number
  current: boolean
  loading: boolean
  failed: boolean
  pending: boolean
}

function checkboxIcon(checked: UiTreeItemState['checked']): string {
  if (checked === 'indeterminate') return 'mdi-minus-box'
  return checked ? 'mdi-checkbox-marked' : 'mdi-checkbox-blank-outline'
}

/**
 * One item of a UiTree with its group of children, rendered recursively, or
 * alone in a virtualized tree (`flat`).
 */
const UiTreeNode = defineComponent({
  name: 'UiTreeNode',
  inheritAttrs: false,
  props: {
    item: { type: Object as PropType<UiTreeItem>, required: true },
    flat: { type: Boolean, default: false },
  },
  setup(props, { attrs }) {
    const context = inject(treeContextKey)
    if (!context) throw new Error('UiTreeNode is used outside a UiTree')
    const { slots, checkable, hrefOf } = context

    function prependContent(scope: {
      item: UiTreeItem
      state: UiTreeItemState
    }): VNode | VNode[] | undefined {
      if (slots.prepend) return slots.prepend(scope) as VNode[]
      if (scope.item.icon) {
        return h(UiIcon, { name: scope.item.icon, class: 'tw:shrink-0' })
      }
      return undefined
    }

    function labelContent(state: UiTreeItemState): VNode[] {
      const item = props.item
      const scope = { item, state }
      const content: (VNode | VNode[] | undefined | false)[] = [
        state.branch
          ? h(TreeItemIndicator, { class: treeIndicatorClasses }, () =>
              h(UiIcon, {
                name: state.loading ? 'mdi-loading' : 'mdi-chevron-right',
                class: state.loading && 'mdi-spin',
              }),
            )
          : h('span', {
              'aria-hidden': 'true',
              class: 'tw:inline-block tw:w-(--ui-icon-size) tw:shrink-0',
            }),
        checkable.value &&
          h(TreeItemCheckbox, { class: 'tw:inline-flex tw:shrink-0' }, () =>
            h(UiIcon, {
              name: checkboxIcon(state.checked),
              class:
                state.checked !== false ? 'tw:text-(--ui-brand)' : undefined,
            }),
          ),
        prependContent(scope),
        h(
          'span',
          { class: listTextClasses },
          slots.label
            ? slots.label(scope)
            : [h('span', { class: listTitleClasses }, item.label)],
        ),
        state.failed &&
          h(
            'span',
            { class: listSubtitleClasses },
            h(UiIcon, { name: 'mdi-alert-circle-outline', color: 'error' }),
          ),
        slots.append?.(scope),
      ]
      return content.flat().filter((node): node is VNode => !!node)
    }

    function renderLabel(state: UiTreeItemState) {
      const href = props.item.disabled ? undefined : hrefOf(props.item)
      const style = { '--ui-list-indent': listIndent(state.level - 1) }
      if (href) {
        return h(
          TreeItemLabel,
          { class: treeLabelClasses, style },
          {
            render: ({
              props: labelProps,
            }: {
              props: Record<string, unknown>
            }) => h('a', { ...labelProps, href }, labelContent(state)),
          },
        )
      }
      return h(TreeItemLabel, { class: treeLabelClasses, style }, () =>
        labelContent(state),
      )
    }

    return () => {
      const item = props.item
      return h(
        TreeItem,
        {
          ...attrs,
          value: item.value,
          label: item.label,
          branch: item.children !== undefined,
          disabled: item.disabled,
          class: treeItemClasses,
          'data-name': 'ui-tree-item',
        },
        {
          default: ({ state }: { state: UiTreeItemState }) => [
            renderLabel(state),
            !props.flat &&
              item.children &&
              h(TreeGroup, { class: treeGroupClasses }, () =>
                item.children!.map((child) =>
                  h(UiTreeNode, { key: child.value, item: child }),
                ),
              ),
          ],
        },
      )
    }
  },
})

export default UiTreeNode
