<template>
  <Teleport to="body">
    <NetCdfDownloadForm
      v-if="showDialog"
      v-model="showDialog"
      :layer-name="layerName"
      :default-start-time="layerCapabilities?.firstValueTime"
      :default-end-time="layerCapabilities?.lastValueTime"
    />
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, watch, onMounted, computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMap } from '@/services/useMap'
import { useUserSettingsStore } from '@/stores/userSettings'
import type { IControl } from 'maplibre-gl'
import NetCdfDownloadForm from './NetCdfDownloadForm.vue'

interface Props {
  layerName: string
  layerCapabilities?: {
    firstValueTime?: string | null
    lastValueTime?: string | null
  }
}

const props = defineProps<Props>()

const { map } = useMap()
const settings = useUserSettingsStore()
const { t } = useI18n()

let control: IControl | null = null
let container: HTMLElement | null = null
const showDialog = ref(false)

function handleButtonClick() {
  showDialog.value = true
}

const createControl = (): IControl => ({
  onAdd(): HTMLElement {
    // Inject a pure HTML button as control element
    container = document.createElement('div')
    container.className = 'maplibregl-ctrl maplibregl-ctrl-group'

    // Styled as the built-in control buttons (maplibre-override.css): the
    // glyph takes the icon size of the density from the button.
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'map-download-button'
    button.title = t('download.downloadData')
    button.setAttribute('aria-label', t('download.downloadData'))
    button.innerHTML = '<i class="mdi mdi-download" aria-hidden="true"></i>'

    button.addEventListener('click', handleButtonClick)
    container.appendChild(button)

    return container
  },

  onRemove(): void {
    container?.remove()
    container = null
  },
})

const addControl = () => {
  if (!map || control) return
  control = createControl()
  map.addControl(control, 'top-right')
}

const removeControl = () => {
  if (!map || !control) return
  map.removeControl(control)
  control = null
}

const shouldShowControl = computed(() => {
  return (
    (settings.get('ui.map.data-download-tools')?.value ?? false) &&
    !!props.layerName
  )
})

onMounted(() => {
  watch(
    shouldShowControl,
    (enabled) => {
      if (!map) return
      enabled ? addControl() : removeControl()
    },
    { immediate: true },
  )
})

onBeforeUnmount(removeControl)
</script>
