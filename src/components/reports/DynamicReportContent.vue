<template>
  <!-- The one scroll container of the report. It can get the focus to scroll it
       with the keyboard, when there is something to scroll. -->
  <section
    ref="root"
    class="dynamic-report-root tw:overflow-auto"
    :class="[{ 'v-theme--light': isPaper }, isDimmable && dimmedClass]"
    :data-theme="isPaper ? 'light' : undefined"
    :style="{ backgroundColor: canvasColor ?? (isPaper ? '#fff' : undefined) }"
    :aria-label="reportName"
    :tabindex="isScrollable ? 0 : undefined"
  >
    <!-- Content is managed outside of Vue, Vue nodes are teleported into it -->
    <div ref="host" />
    <Teleport v-if="editor && editorTarget" :to="editorTarget">
      <EditorContent :editor="editor" />
    </Teleport>
    <Teleport v-for="node in nodes" :key="node.key" :to="node.element">
      <slot name="node" :node="node" />
    </Teleport>
  </section>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import {
  type DynamicReportStyling,
  DYNAMIC_REPORT_SCOPE,
  REPORT_SCREENSHOT_STYLE,
  sanitizeDynamicReport,
  scopeCss,
} from '@/lib/dynamic-report/sanitize'
import {
  createDynamicReportStyleSheets,
  hasDarkRules,
  setColorScheme,
} from '@/lib/dynamic-report/styles'
import {
  type DynamicReportNode,
  findDynamicReportNodes,
} from '@/lib/dynamic-report/nodes'
import { lowerPageHeadings } from '@/directives/belowPageHeading'
import { isDarkColor } from '@/lib/css/darkDocument'
import { usePaperDimming } from '@/services/useDocumentPaper'
import { usePanelContent } from '@/services/usePanelContent'
import { useDark } from '@/services/useDark'
import { useI18n } from 'vue-i18n'
import { useResizeObserver } from '@vueuse/core'
import { Editor, EditorContent } from '@tiptap/vue-3'
import { dynamicReportExtensions } from './dynamic/dynamicReportExtensions'
import { getEditorContent } from './dynamic/editorHtml'
import { findReportCaretPosition } from './dynamic/reportCaret'
import { InlineReportImageStorage } from '@/lib/dynamic-report/imageStorage'
import { IMPLICIT_PARAGRAPH_ATTRIBUTE } from '@/lib/dynamic-report/edits'
import { checkScreenshotLimits } from '@/lib/dynamic-report/screenshotLimits'

interface Props {
  html: string
  /** Original report HTML supplying styles when the body has been edited. */
  styleHtml?: string
  /** CSS for the Vue nodes, scoped styles do not reach an isolated report */
  nodeCss?: string
  editable?: boolean
  initialEditorHtml?: string
}

const props = withDefaults(defineProps<Props>(), {
  nodeCss: '',
  editable: false,
})

const emit = defineEmits<{
  update: [html: string]
  /** The report is shown, with or without all of its style sheets */
  'styles-loaded': [failedCount: number]
  /** Whether the button for the original paper is of use */
  dimmable: [isDimmable: boolean]
}>()

defineSlots<{
  node(props: { node: DynamicReportNode }): unknown
}>()

const host = useTemplateRef<HTMLDivElement>('host')
const root = useTemplateRef<HTMLElement>('root')
const isScrollable = ref(false)
useResizeObserver([root, host], updateScrollable)
usePanelContent('text', root, getReportHeight, host)

/** With the room for the toolbar of the editor above it */
function getReportHeight(): number | undefined {
  if (!root.value || !host.value?.offsetHeight) return undefined
  const { paddingTop } = getComputedStyle(root.value)
  return host.value.offsetHeight + (Number.parseFloat(paddingTop) || 0)
}

function updateScrollable() {
  const element = root.value
  if (!element) return
  isScrollable.value =
    element.scrollWidth > element.clientWidth ||
    element.scrollHeight > element.clientHeight
}

const nodes = shallowRef<DynamicReportNode[]>([])
const editor = shallowRef<Editor>()
const editorTarget = shallowRef<HTMLElement>()
const isDark = useDark()
const { t } = useI18n()

const reportName = computed(
  () =>
    new DOMParser()
      .parseFromString(props.styleHtml ?? props.html, 'text/html')
      .title.trim() || t('dynamicReport.report'),
)

// What the report that is shown is like, see isPaper
const styling = ref<DynamicReportStyling>()
const hasDarkStyles = ref(false)
/**
 * Isolated reports are shown as dark text on white paper, also in the dark
 * theme, because most reports are made for that. A report with its own rules
 * for the dark theme is shown on the background of the WebOC there.
 */
const isPaper = computed(
  () => styling.value === 'isolated' && !(isDark.value && hasDarkStyles.value),
)
// The background of the report fills the whole area, also next to and below
// the report, like the background of a page
const canvasColor = ref<string>()

function updateCanvasColor(container: HTMLElement) {
  const { backgroundColor } = getComputedStyle(container)
  const isOpaque = backgroundColor.startsWith('rgb(')
  canvasColor.value =
    styling.value === 'isolated' && isOpaque ? backgroundColor : undefined
}

// Paper that is not dark itself is dimmed in the dark theme
const { canDim, dimmedClass } = usePaperDimming()
const isDimmable = computed(
  () =>
    canDim.value &&
    isPaper.value &&
    !(canvasColor.value && isDarkColor(canvasColor.value)),
)
watch(isDimmable, (value) => emit('dimmable', value), { immediate: true })

const imageStorage = new InlineReportImageStorage()

async function insertScreenshot(image: Blob, alt: string, caption?: string) {
  const activeEditor = editor.value
  if (!activeEditor) throw new Error('The report editor is not ready')
  const reference = await imageStorage.save(image)
  const url = await imageStorage.resolve(reference)
  if (editor.value !== activeEditor || activeEditor.isDestroyed) {
    throw new Error(
      'The report changed while the screenshot was being prepared',
    )
  }
  const screenshots: string[] = []
  activeEditor.state.doc.descendants((node) => {
    if (node.type.name === 'image' && node.attrs.dataSet?.reportScreenshot) {
      screenshots.push(node.attrs.src)
    }
  })
  checkScreenshotLimits(screenshots, reference)
  const previousDoc = activeEditor.state.doc
  const inserted = activeEditor
    .chain()
    .focus()
    .insertContent([
      {
        type: 'image',
        attrs: {
          src: url,
          alt,
          style: REPORT_SCREENSHOT_STYLE,
          dataSet: { reportScreenshot: 'true' },
        },
      },
      ...(caption
        ? [
            {
              type: 'paragraph',
              attrs: { implicit: false },
              content: [{ type: 'text', text: caption }],
            },
          ]
        : []),
    ])
    .run()
  if (!inserted || activeEditor.state.doc === previousDoc)
    throw new Error('Could not insert the screenshot in the report')
}

defineExpose({ editor, insertScreenshot })

// Constructable style sheets are not blocked by a strict style-src CSP
let styleSheets: CSSStyleSheet[] = []
let styleTarget: Document | ShadowRoot | undefined
// Element that mirrors the dark mode of the WebOC in an isolated report
let darkModeElement: HTMLElement | undefined
let shadowHost: HTMLElement | undefined

const isolatedSheet = new CSSStyleSheet()
// Do not inherit the WebOC styles, like the font and colour. The initial text
// colour follows the colour scheme. These defaults come before the styles of
// the report, so a report can change them.
isolatedSheet.replaceSync(`
:host { all: initial; display: block; color-scheme: light; }
:host([data-dark]) { color-scheme: dark; }
:where(${DYNAMIC_REPORT_SCOPE}) { min-width: min-content; }
:where(p[${IMPLICIT_PARAGRAPH_ATTRIBUTE}]:only-child) { margin: 0; }
`)

function setStyleSheets(
  target: Document | ShadowRoot | undefined,
  newStyleSheets: CSSStyleSheet[],
) {
  if (styleTarget) {
    styleTarget.adoptedStyleSheets = styleTarget.adoptedStyleSheets.filter(
      (sheet) => !styleSheets.includes(sheet),
    )
  }
  if (target) {
    target.adoptedStyleSheets = [
      ...target.adoptedStyleSheets,
      ...newStyleSheets,
    ]
  }
  styleTarget = target
  styleSheets = newStyleSheets
}

/**
 * Create the report container. With isolated styling the container is placed
 * in a shadow root, so only the report styles apply.
 */
function createContainer(element: HTMLElement, isIsolated: boolean) {
  const container = document.createElement('div')
  container.className = DYNAMIC_REPORT_SCOPE.slice(1)

  if (!isIsolated) {
    element.replaceChildren(container)
    shadowHost = undefined
    darkModeElement = undefined
    return { container, target: document }
  }

  shadowHost = document.createElement('div')
  const shadowRoot = shadowHost.attachShadow({ mode: 'open' })
  // Report styles can use ".dark :scope" in both stylings
  darkModeElement = document.createElement('div')
  darkModeElement.appendChild(container)
  shadowRoot.appendChild(darkModeElement)
  element.replaceChildren(shadowHost)
  return { container, target: shadowRoot }
}

function applyTheme(container: HTMLElement) {
  darkModeElement?.classList.toggle('dark', isDark.value)
  shadowHost?.toggleAttribute('data-dark', !isPaper.value)
  setColorScheme(styleSheets, isDark.value && !isPaper.value ? 'dark' : 'light')
  updateCanvasColor(container)
}

watch(isDark, () => {
  const container =
    darkModeElement?.firstElementChild ?? host.value?.firstElementChild
  if (container instanceof HTMLElement) applyTheme(container)
})

let renderId = 0

onBeforeUnmount(() => {
  // Discard style sheets of a render that is still loading
  renderId++
  editor.value?.destroy()
  setStyleSheets(undefined, [])
})

watch(
  [
    () => props.html,
    () => props.styleHtml,
    () => props.nodeCss,
    () => props.editable,
    host,
  ],
  async (
    [html, styleHtml, nodeCss, editable, element],
    [, , , wasEditable, previousElement],
  ) => {
    if (!element) return
    const currentRenderId = ++renderId
    // Unmount the Vue nodes before their target elements are removed
    nodes.value = []
    const previousEditor = editor.value
    // Do not take the focus from another control when a new report arrives
    const isEditorOpening = !wasEditable || !previousElement
    const isFocusWanted = isEditorOpening || !!previousEditor?.view.hasFocus()
    editor.value = undefined
    editorTarget.value = undefined
    await nextTick()
    previousEditor?.destroy()
    const report = sanitizeDynamicReport(html)
    const sanitizedStyleHtml = styleHtml
      ? sanitizeDynamicReport(styleHtml)
      : report
    if (!report || !sanitizedStyleHtml) return

    const { fragment } = report
    const { styles } = sanitizedStyleHtml
    const isIsolated = sanitizedStyleHtml.styling === 'isolated'

    // Load the style sheets before showing the report to prevent a flash of
    // unstyled content
    const { styleSheets: reportStyleSheets, failedCount } =
      await createDynamicReportStyleSheets(styles)
    // A newer report arrived while waiting
    if (currentRenderId !== renderId) return

    // Scoped like the report styles, so the node CSS does not apply to the
    // rest of the WebOC when it is adopted by the document
    const nodeSheet = new CSSStyleSheet()
    nodeSheet.replaceSync(scopeCss(nodeCss))
    const { container, target } = createContainer(element, isIsolated)
    setStyleSheets(target, [
      ...(isIsolated ? [isolatedSheet] : []),
      nodeSheet,
      ...reportStyleSheets,
    ])
    styling.value = sanitizedStyleHtml.styling
    hasDarkStyles.value = isIsolated && hasDarkRules(reportStyleSheets)
    applyTheme(container)
    emit('styles-loaded', failedCount)
    if (editable) {
      const nextEditor = new Editor({
        extensions: dynamicReportExtensions,
        injectCSS: false, // See prosemirror.css
        editorProps: { attributes: { 'aria-label': reportName.value } },
        content: getEditorContent(props.initialEditorHtml || html),
        onUpdate: ({ editor }) => emit('update', editor.getHTML()),
      })
      editorTarget.value = container
      editor.value = nextEditor
      await nextTick()
      if (currentRenderId !== renderId || nextEditor.isDestroyed) return
      const caret = findReportCaretPosition(nextEditor.state.doc)
      if (isFocusWanted && caret !== undefined) nextEditor.commands.focus(caret)
    } else {
      // The editor does this with ReportHeadings
      lowerPageHeadings(fragment)
      container.replaceChildren(fragment)
      nodes.value = findDynamicReportNodes(container)
    }
    updateScrollable()
  },
  { immediate: true },
)
</script>

<style src="./tiptap/prosemirror.css" />

<style scoped>
.dynamic-report-root {
  padding: 8px;
  /* Keep the report inside its box: fixed positioned report content is
     positioned and clipped relative to the root, so it cannot cover the
     rest of the WebOC */
  contain: layout paint;
}

.dynamic-report-root:focus-visible {
  outline: 2px solid var(--ui-ring);
  outline-offset: -2px;
}

/* Always show where there is more, also on systems that hide scrollbars until
   you scroll. Firefox does not know these and follows the system. */
.dynamic-report-root::-webkit-scrollbar {
  width: 12px;
  height: 12px;
}

.dynamic-report-root::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 6px;
  background-color: var(--ui-muted);
  background-clip: content-box;
}

.dynamic-report-root::-webkit-scrollbar-corner {
  background-color: transparent;
}
</style>
