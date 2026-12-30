<template>
  <!-- A new frame per document: messages of the previous one are then ignored -->
  <iframe
    v-if="props.src"
    :key="props.src"
    ref="iframeRef"
    :title="props.title ?? t('products.productViewer')"
    :src="props.src"
    class="iframe"
    :class="[paperClass, { loading: isLoading }]"
    @load="(onLoad($event), onPaperLoad($event))"
  ></iframe>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { useDocumentPaper } from '@/services/useDocumentPaper'
import { restoreBlockedStyles } from '@/lib/css/blockedStyles'
import { setDocumentStyles } from '@/lib/css/documentStyles'
import { passOnShortcutKeys } from '@/services/useShortcut/frame'

const RESIZE_MESSAGE_TYPE = 'reactive-iframe-resize'

const RESIZE_OBSERVER_SCRIPT = `(() => {
  const sendSize = () => {
    const root = document.documentElement;
    const height = Math.ceil(root.offsetHeight);
    const contentWidth = Math.ceil(root.scrollWidth);
    const viewportWidth = Math.ceil(root.clientWidth);
    parent.postMessage(
      {
        type: '${RESIZE_MESSAGE_TYPE}',
        height,
        contentWidth,
        viewportWidth,
      },
      window.location.origin,
    );
  };
  const observer = new ResizeObserver(sendSize);
  observer.observe(document.documentElement);
  if (document.body) observer.observe(document.body);
  sendSize();
})();`

// In a layer, so the styles of the document win
const IFRAME_STYLE =
  '@layer reactive-iframe { body { margin: 10px; overflow: hidden; } }'

interface Props {
  src: string
  title?: string
}

const props = defineProps<Props>()
const { t } = useI18n()

const emit = defineEmits<{
  /** Whether the button for the original paper is of use */
  dimmable: [isDimmable: boolean]
}>()
const { paperClass, onPaperLoad } = useDocumentPaper({
  src: () => props.src,
  onDimmable: (isDimmable) => emit('dimmable', isDimmable),
})

const iframeRef = useTemplateRef<HTMLIFrameElement>('iframeRef')
const isLoading = ref(false)
// The widening for overflowing content, until the frame is seen to hold it
let widening: { width: number; overflow: number } | undefined
let isWidthFinal = false

function fitWidth(
  iframeElement: HTMLIFrameElement,
  contentWidth: number,
  viewportWidth: number,
) {
  // A message can be sent before the frame has its new width
  if (isWidthFinal || (widening && viewportWidth < widening.width - 1)) return

  const overflow = contentWidth - viewportWidth
  if (overflow <= 1) {
    widening = undefined
  } else if (!widening) {
    widening = { width: contentWidth, overflow }
    iframeElement.style.minWidth = `${contentWidth}px`
  } else {
    // Content that overflows as much as before is sized to the frame (100vw,
    // or 100% plus margins): widening does not help, so undo it
    isWidthFinal = true
    if (overflow >= widening.overflow) iframeElement.style.minWidth = ''
  }
}

let resizeObserverBlobUrl: string | undefined

function getResizeObserverBlobUrl() {
  resizeObserverBlobUrl ??= globalThis.URL.createObjectURL(
    new Blob([RESIZE_OBSERVER_SCRIPT], { type: 'text/javascript' }),
  )
  return resizeObserverBlobUrl
}

function revokeResizeObserverBlobUrl() {
  if (resizeObserverBlobUrl) {
    globalThis.URL.revokeObjectURL(resizeObserverBlobUrl)
    resizeObserverBlobUrl = undefined
  }
}

function documentHead(): (
  | HTMLBaseElement
  | HTMLMetaElement
  | HTMLScriptElement
)[] {
  const children = []

  const metaCharsetElement = document.createElement('meta')
  metaCharsetElement.setAttribute('charset', 'UTF-8')
  children.push(metaCharsetElement)

  const metaViewportElement = document.createElement('meta')
  metaViewportElement.setAttribute('name', 'viewport')
  metaViewportElement.setAttribute(
    'content',
    'width=device-width,initial-scale=1',
  )
  children.push(metaViewportElement)

  const baseElement = document.createElement('base')
  baseElement.setAttribute('target', '_blank')
  children.push(baseElement)

  const scriptElement = document.createElement('script')
  scriptElement.src = getResizeObserverBlobUrl()
  scriptElement.type = 'text/javascript'
  children.push(scriptElement)

  return children
}

const debouncedOnLoad = useDebounceFn(() => {
  isLoading.value = false
}, 100)

const resizeMessage = (event: MessageEvent) => {
  const iframeElement = iframeRef.value
  // Only messages of the document in this frame
  if (
    !iframeElement?.contentWindow ||
    event.source !== iframeElement.contentWindow ||
    event.origin !== globalThis.location.origin
  ) {
    return
  }

  const data = event.data as Record<string, unknown> | null
  if (!data || typeof data !== 'object' || data.type !== RESIZE_MESSAGE_TYPE) {
    return
  }

  const { height, contentWidth, viewportWidth } = data
  if (typeof height === 'number' && Number.isFinite(height) && height > 0) {
    const nextHeight = `${height}px`
    if (iframeElement.style.height !== nextHeight) {
      iframeElement.style.height = nextHeight
    }
  }
  if (
    typeof contentWidth === 'number' &&
    typeof viewportWidth === 'number' &&
    Number.isFinite(contentWidth) &&
    Number.isFinite(viewportWidth)
  ) {
    fitWidth(iframeElement, contentWidth, viewportWidth)
  }
  debouncedOnLoad()
}

onMounted(() => {
  globalThis.addEventListener('message', resizeMessage)
})

onBeforeUnmount(() => {
  globalThis.removeEventListener('message', resizeMessage)
  revokeResizeObserverBlobUrl()
})

function onLoad(event: Event) {
  const iframeElement = event.target as HTMLIFrameElement
  const contentDoc = iframeElement.contentDocument
  if (contentDoc?.head) {
    for (const element of documentHead()) {
      contentDoc.head.appendChild(element)
    }
    setDocumentStyles('reactive-iframe', IFRAME_STYLE, contentDoc)
    restoreBlockedStyles(contentDoc)
    contentDoc.addEventListener('click', followLinkWithinPage)
  }
  passOnShortcutKeys(iframeElement)
}

/**
 * The base element opens links in a new tab, but not those within the page.
 * They replace the address of the frame: entries in the history would stay
 * after the frame is gone, and Back would then seem to do nothing.
 */
function followLinkWithinPage(event: MouseEvent) {
  // With these keys the browser opens a new tab or window
  if (event.ctrlKey || event.metaKey || event.shiftKey) return
  const link = (event.target as Element).closest('a, area')
  const href = link?.getAttribute('href') ?? link?.getAttribute('xlink:href')
  const target = link?.getAttribute('target') || '_self'
  if (event.defaultPrevented || !href?.startsWith('#') || target !== '_self') {
    return
  }
  const frameLocation = iframeRef.value?.contentWindow?.location
  if (!frameLocation) return
  event.preventDefault()
  frameLocation.replace(frameLocation.href.split('#')[0] + href)
}

watch(
  () => props.src,
  () => {
    isLoading.value = true
    widening = undefined
    isWidthFinal = false
  },
)
</script>

<style scoped>
.iframe {
  display: block;
  height: 0px;
  border: none;
  box-sizing: border-box;
  box-shadow: 0 0.5mm 2mm rgba(0, 0, 0, 0.3);
  transition: opacity 100ms ease-in;
}

.loading {
  opacity: 0;
  transition: opacity 0s;
}
</style>
