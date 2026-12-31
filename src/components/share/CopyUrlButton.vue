<template>
  <UiTooltip :text="t(state.tooltip)" type="description">
    <template #activator="{ props: tooltipProps }">
      <UiIconButton
        :tooltip="false"
        v-bind="tooltipProps"
        :icon="state.icon"
        :label="t('configurator.copy')"
        :disabled="disabled"
        :loading="loading"
        :style="colorStyle"
        @click.stop="copyToClipboard"
      />
    </template>
  </UiTooltip>
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

interface Props {
  url: string
  disabled?: boolean
  loading?: boolean
}
const props = defineProps<Props>()

const { t } = useI18n()

interface CopyState {
  icon: string
  /** A key, so the text follows the language */
  tooltip: string
  color?: 'success' | 'error'
}

const initialState: CopyState = {
  icon: 'mdi-content-copy',
  tooltip: 'share.copyLink',
}

const state = ref<CopyState>({ ...initialState })

// The icon shows whether copying worked
const colorStyle = computed(() =>
  state.value.color
    ? { '--ui-button-text-text': `var(--ui-${state.value.color})` }
    : undefined,
)

watch(
  () => props.url,
  () => {
    resetCopyState()
  },
)

function resetCopyState() {
  state.value = { ...initialState }
}

function delayedResetCopyState() {
  setTimeout(() => {
    resetCopyState()
  }, 3000)
}

async function copyToClipboard() {
  try {
    await navigator.clipboard.writeText(props.url)
    state.value = {
      icon: 'mdi-check',
      tooltip: 'share.linkCopied',
      color: 'success',
    }
  } catch (err) {
    console.error('Failed to copy: ', err)
    state.value = {
      icon: 'mdi-close',
      tooltip: 'share.linkCopyFailed',
      color: 'error',
    }
  }
  delayedResetCopyState()
}
</script>
