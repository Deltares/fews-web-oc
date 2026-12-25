<template>
  <!-- A new frame per document: messages of the previous one are then ignored -->
  <iframe
    v-if="props.src"
    :key="props.src"
    ref="iframeRef"
    :title="props.title"
    :src="props.src"
    class="iframe"
    :class="{ loading: isLoading }"
    @load="onLoad"
  ></iframe>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import {
  restoreBlockedStyles,
  restoreStyleAttributes,
} from '@/lib/css/blockedStyles'
import { setDocumentStyles } from '@/lib/css/documentStyles'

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

const IFRAME_STYLE = 'body { margin: 10px; overflow: hidden; }'

interface Props {
  src: string
  title?: string
}

const props = withDefaults(defineProps<Props>(), {
  title: 'Product Viewer',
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
  HTMLBaseElement | HTMLMetaElement | HTMLScriptElement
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

/** Adds our style after the styles in the head, before those in the body */
function addStyles(contentDoc: Document) {
  const hasAllowedStyles = Array.from(
    contentDoc.body.querySelectorAll('style'),
  ).some((style) => style.sheet)
  if (hasAllowedStyles || !('adoptedStyleSheets' in contentDoc)) {
    const styleElement = contentDoc.createElement('style')
    styleElement.textContent = IFRAME_STYLE
    contentDoc.head.appendChild(styleElement)
    return
  }
  restoreStyleAttributes(contentDoc)
  restoreBlockedStyles(contentDoc.head)
  setDocumentStyles('reactive-iframe', IFRAME_STYLE, contentDoc)
  restoreBlockedStyles(contentDoc.body)
}

function onLoad(event: Event) {
  const iframeElement = event.target as HTMLIFrameElement
  const contentDoc = iframeElement.contentDocument
  if (contentDoc?.head) {
    for (const element of documentHead()) {
      contentDoc.head.appendChild(element)
    }
    addStyles(contentDoc)
  }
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
