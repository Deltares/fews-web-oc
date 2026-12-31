<template>
  <UnsavedChangesGuard
    ref="guard"
    :when="hasChanges"
    @confirm="showModal = true"
  />
  <ConfirmModal
    v-model="showModal"
    :title="t('common.unsavedChanges')"
    :message="t('common.unsavedChangesExitWarning')"
    @confirm="confirmLeave"
    @cancel="cancelLeave"
  />
  <div
    v-if="editor"
    class="tw:flex tw:items-center tw:justify-between tw:px-2 tw:border-b tw:border-solid tw:border-(--ui-border) tw:bg-(--ui-surface-light)"
  >
    <TableMenu
      :editor="editor"
      ref="EditMenu"
      :inert="saving || undefined"
      :class="saving && 'tw:opacity-50'"
    />
    <div class="tw:flex-1" />
    <OriginalPaperButton v-if="canDim" compact size="bar" class="tw:mr-1" />
    <UiButton
      @click="onSave"
      variant="filled"
      class="tw:mr-1"
      :disabled="!hasChanges"
      :loading="saving"
    >
      {{ t('reports.save') }}
    </UiButton>
    <UiIconButton
      icon="mdi-close"
      :label="t('common.close')"
      size="bar"
      @click="onClose"
    />
  </div>
  <UiThemeProvider
    with-background
    theme="light"
    class="tw:flex-1 tw:relative"
    :class="dimmedClass"
  >
    <editor-content :editor="editor" />
  </UiThemeProvider>
</template>

<script setup lang="ts">
import UiThemeProvider from '@/components/ui/theme/UiThemeProvider.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import OriginalPaperButton from '@/components/general/OriginalPaperButton.vue'
import { ref, watch, onMounted, onBeforeUnmount, computed } from 'vue'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import { extensions } from '@/components/reports/tiptap/extensions'
import TableMenu from '@/components/reports/tiptap/TableMenu.vue'
import UnsavedChangesGuard from '@/components/reports/UnsavedChangesGuard.vue'
import ConfirmModal from '@/components/reports/ConfirmModal.vue'
import { usePaperDimming } from '@/services/useDocumentPaper'
import { setDocumentStyles } from '@/lib/css/documentStyles'
import { useI18n } from 'vue-i18n'

const REPORT_STYLES_ID = 'tiptap-injected-styles'

const { t } = useI18n()
const { canDim, dimmedClass } = usePaperDimming()

const { modelValue, saving = false } = defineProps<{
  modelValue?: string
  /** While it is being saved the text cannot be changed */
  saving?: boolean
}>()

interface Emits {
  save: [html: string]
  close: []
  change: [isDirty: boolean]
}
const emit = defineEmits<Emits>()

const initialContent = ref('')
const extractedStyles = ref('')

// Initialize editor with HTML (excluding style tags)
const editor = useEditor({
  extensions,
  content: '', // Start empty, we'll set content after processing
  injectCSS: false, // See prosemirror.css
})
// Not a watchEffect: that would also follow the state of the editor, which this
// changes
watch(
  [editor, () => saving],
  ([newEditor, isSaving]) => newEditor?.setEditable(!isSaving),
  { immediate: true },
)
const guard = ref<InstanceType<typeof UnsavedChangesGuard> | null>(null)

const showModal = ref<boolean>(false)

function confirmLeave(): void {
  showModal.value = false
  guard.value?.allowNavigation()
  emit('close')
}

function cancelLeave(): void {
  showModal.value = false
  guard.value?.cancelNavigation()
}

// Convert hasChanges from ref to computed property
const hasChanges = computed(() => {
  return editor.value ? editor.value.getHTML() !== initialContent.value : false
})

// Extract CSS from the HTML content and remove style tags
function extractStylesFromHTML(htmlContent: string): {
  html: string
  css: string
} {
  if (!htmlContent) return { html: '', css: '' }
  const styleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi
  let css = ''

  // Extract all style tags content
  let cleanedHtml = htmlContent
  let match
  do {
    match = false
    cleanedHtml = cleanedHtml.replace(styleRegex, (found, styleContent) => {
      css += styleContent
      match = true
      return ''
    })
  } while (match)

  return {
    html: cleanedHtml,
    css: css,
  }
}

// Apply extracted CSS to the document
function applyCssToEditor(css: string) {
  if (!css) return

  setDocumentStyles(REPORT_STYLES_ID, css)
  extractedStyles.value = css
}

// Process modelValue when it changes
watch(
  () => modelValue,
  (newValue) => {
    if (!newValue) return
    const { html, css } = extractStylesFromHTML(newValue)
    if (editor.value && editor.value.getHTML() !== html) {
      editor.value.commands.setContent(modelValue || '')
    }
    // Also when the text is the same: it is the saved text now
    if (editor.value) initialContent.value = editor.value.getHTML()

    // Apply the extracted CSS
    applyCssToEditor(css)
  },
)

onMounted(() => {
  if (!modelValue) return
  const { html, css } = extractStylesFromHTML(modelValue)
  if (editor.value && editor.value.getHTML() !== html) {
    editor.value.commands.setContent(modelValue)
    initialContent.value = editor.value.getHTML()
  }
  applyCssToEditor(css)
})

// Reattach the CSS to HTML when saving
function onSave() {
  if (!editor.value) return

  let html = editor.value.getHTML()

  // Re-add the style tag if we have extracted styles
  if (extractedStyles.value) {
    html = `<style>${extractedStyles.value}</style>${html}`
  }
  // Strip <p> tags from table cells and headers
  // This is a workaround for the Tiptap editor, which adds <p> tags around table cell content
  html = html.replace(/<td([^>]*)><p>(.*?)<\/p><\/td>/g, '<td$1>$2</td>')
  html = html.replace(/<th([^>]*)><p>(.*?)<\/p><\/th>/g, '<th$1>$2</th>')
  emit('save', html)
}

function onClose() {
  showModal.value = true
}

onBeforeUnmount(() => {
  editor.value?.destroy()
  // Remove the injected styles
  setDocumentStyles(REPORT_STYLES_ID, undefined)
})
</script>

<style src="./tiptap/prosemirror.css" />
<style src="./tiptap/data.css" />
<style src="./tiptap/time.css" />

<style>
.tiptap {
  padding: 1em;
}
</style>
