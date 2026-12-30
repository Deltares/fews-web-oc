<template>
  <svg
    :viewBox="`0 0 ${qr.size} ${qr.size}`"
    :width="size"
    :height="size"
    shape-rendering="crispEdges"
    role="img"
    :aria-label="t('about.qrCodeLabel', { value })"
  >
    <rect :width="qr.size" :height="qr.size" class="qr-background" />
    <path :d="path" class="qr-foreground" />
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { encode } from 'uqr'

const { t } = useI18n()

interface Props {
  value: string
  size?: number
}

const props = withDefaults(defineProps<Props>(), {
  size: 128,
})

// The QR specification asks for a 4 module quiet zone; a 2 module border is
// enough for scanners when the surrounding background is plain
const qr = computed(() => encode(props.value, { ecc: 'M', border: 2 }))

const path = computed(() =>
  qr.value.data
    .flatMap((row, y) =>
      row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')),
    )
    .join(''),
)
</script>

<style scoped>
.qr-background {
  fill: var(--ui-surface);
}

.qr-foreground {
  fill: var(--ui-on-surface);
}
</style>
