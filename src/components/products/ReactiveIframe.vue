<template>
  <iframe
    v-if="props.src"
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

const RESIZE_MESSAGE_TYPE = 'reactive-iframe-resize'
// Content sized to the frame (100vw plus a margin) would widen it for ever
const MAX_WIDENINGS = 5

const RESIZE_OBSERVER_SCRIPT = `(() => {
  const sendSize = () => {
    const root = document.documentElement;
    const body = document.body;
    const bodyStyle = body ? getComputedStyle(body) : null;
    const marginLeft = bodyStyle ? parseFloat(bodyStyle.marginLeft) || 0 : 0;
    const marginRight = bodyStyle ? parseFloat(bodyStyle.marginRight) || 0 : 0;
    const height = Math.ceil(root.offsetHeight);
    const contentWidth = Math.ceil(
      Math.max(
        root.scrollWidth,
        body ? body.scrollWidth + marginLeft + marginRight : 0,
      ),
    );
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
let widenings = 0

let resizeObserverBlobUrl: string | undefined
let styleBlobUrl: string | undefined

function getHelperBlobUrls() {
  resizeObserverBlobUrl ??= globalThis.URL.createObjectURL(
    new Blob([RESIZE_OBSERVER_SCRIPT], { type: 'text/javascript' }),
  )
  styleBlobUrl ??= globalThis.URL.createObjectURL(
    new Blob([IFRAME_STYLE], { type: 'text/css' }),
  )
  return { resizeObserverBlobUrl, styleBlobUrl }
}

function revokeHelperBlobUrls() {
  if (resizeObserverBlobUrl) {
    globalThis.URL.revokeObjectURL(resizeObserverBlobUrl)
    resizeObserverBlobUrl = undefined
  }
  if (styleBlobUrl) {
    globalThis.URL.revokeObjectURL(styleBlobUrl)
    styleBlobUrl = undefined
  }
}

function documentHead(): (
  | HTMLBaseElement
  | HTMLLinkElement
  | HTMLMetaElement
  | HTMLScriptElement
  | HTMLStyleElement
)[] {
  const { resizeObserverBlobUrl: scriptUrl, styleBlobUrl: cssUrl } =
    getHelperBlobUrls()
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
  scriptElement.src = scriptUrl
  scriptElement.type = 'text/javascript'
  children.push(scriptElement)

  const styleElement = document.createElement('link')
  styleElement.rel = 'stylesheet'
  styleElement.href = cssUrl
  styleElement.type = 'text/css'
  children.push(styleElement)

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
  // Only widen the iframe when content overflows its viewport, so a vertical
  // scrollbar on the parent container can narrow the frame without causing a
  // horizontal scrollbar.
  if (
    typeof contentWidth === 'number' &&
    typeof viewportWidth === 'number' &&
    Number.isFinite(contentWidth) &&
    Number.isFinite(viewportWidth) &&
    contentWidth > viewportWidth + 1 &&
    widenings < MAX_WIDENINGS
  ) {
    widenings++
    iframeElement.style.minWidth = `${contentWidth}px`
  }
  debouncedOnLoad()
}

onMounted(() => {
  globalThis.addEventListener('message', resizeMessage)
})

onBeforeUnmount(() => {
  globalThis.removeEventListener('message', resizeMessage)
  revokeHelperBlobUrls()
})

function onLoad(event: Event) {
  const iframeElement = event.target as HTMLIFrameElement
  const contentDoc = iframeElement.contentDocument
  if (contentDoc?.head) {
    for (const element of documentHead()) {
      contentDoc.head.appendChild(element)
    }
  }
}

watch(
  () => props.src,
  () => {
    isLoading.value = true
    widenings = 0
    if (iframeRef.value) {
      iframeRef.value.style.minWidth = ''
      iframeRef.value.style.height = ''
    }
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
