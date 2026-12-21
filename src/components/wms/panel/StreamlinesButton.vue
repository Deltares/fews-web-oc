<template>
  <UiIconButton
    icon="mdi-animation-play"
    :label="t('wms.animateStreamlines')"
    :loading="isLoading"
    :active="doAnimateStreamlines"
    :aria-pressed="doAnimateStreamlines"
    :class="{ 'tw:text-(--ui-primary)': doAnimateStreamlines }"
    @click="toggleLayerType"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { LayerKind } from '@/lib/streamlines'
import { useUserSettingsStore } from '@/stores/userSettings'
import { computed, nextTick } from 'vue'

interface Props {
  isLoading: boolean
}
defineProps<Props>()

const layerKind = defineModel<LayerKind>('layerKind', { required: true })

const userSettingsStore = useUserSettingsStore()
const { t } = useI18n()

const doAnimateStreamlines = computed<boolean>({
  get: () => layerKind.value === LayerKind.Streamline,
  set: (doAnimate) => {
    layerKind.value = doAnimate ? LayerKind.Streamline : LayerKind.Static
  },
})

function toggleLayerType(): void {
  doAnimateStreamlines.value = !doAnimateStreamlines.value

  // If we are in this function, the user manually selected a layer kind, so
  // store their preference. Wait for the layerkind to update based on the
  // change in the doAnimateStreamlines boolean, then store the newly updated
  // layerKind.
  nextTick(() => {
    userSettingsStore.preferredLayerKind = layerKind.value
  })
}
</script>
