<template>
  <span class="tw:inline-flex tw:items-center">
    <UiIconButton
      size="sm"
      :label="t('reports.editor.insertRow')"
      @click="addRow(false)"
      :disabled="disableTableItems"
      icon="mdi-table-row-plus-before"
    />
    <UiIconButton
      size="sm"
      :label="t('reports.editor.addRow')"
      @click="addRow(true)"
      :disabled="disableTableItems"
      icon="mdi-table-row-plus-after"
    />
    <UiIconButton
      size="sm"
      :label="t('reports.editor.removeRow')"
      @click="deleteRow()"
      :disabled="disableTableItems"
      icon="mdi-table-row-remove"
    />
  </span>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { computed } from 'vue'
import { Editor } from '@tiptap/vue-3'

interface Props {
  editor: Editor
}

const props = defineProps<Props>()
const { t } = useI18n()

function addRow(after: boolean = false): void {
  const { state } = props.editor
  const { from, to } = state.selection
  const nodes: any[] = []

  state.doc.nodesBetween(from, to, (node, pos) => {
    nodes.push({ node, pos })
  })

  const tableRow = nodes.findLast((item) => item.node.type.name === 'tableRow')
  if (!tableRow) return

  const { node: tableRowNode, pos: tableRowPos } = tableRow
  const cellNodes = tableRowNode.content.content
  const insertPos = after
    ? tableRowPos + tableRowNode.content.size
    : tableRowPos

  props.editor
    .chain()
    .insertContentAt(insertPos, {
      type: 'tableRow',
      attrs: tableRowNode.attrs,
      content: cellNodes.map((c: any) => ({
        type: 'tableCell',
        attrs: c.attrs,
        content: [{ type: 'paragraph' }],
      })),
    })
    .run()
}

function deleteRow(): void {
  props.editor.chain().focus().deleteRow().run()
}

const disableTableItems = computed(() => {
  return !props.editor.can().deleteTable()
})
</script>
