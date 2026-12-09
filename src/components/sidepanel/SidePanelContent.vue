<template>
  <Teleport to="#main-side-panel" defer>
    <div
      class="d-flex flex-column h-100"
      :style="mdAndDown ? 'width: 100vw;' : 'width: 450px;'"
      aria-label="Side panel"
    >
      <v-toolbar density="compact">
        <v-btn
          v-if="canGoBack"
          @click="emit('back')"
          size="small"
          class="ms-1"
          aria-label="Back"
          icon="mdi-arrow-left"
        />
        <div id="sidepanel-prepend-teleport-target"></div>
        <span class="w-100" :class="canGoBack ? 'ps-2' : 'ps-4'">
          {{ title }}
        </span>
        <template #append>
          <v-btn
            @click="emit('update:pinned', !pinned)"
            :active="pinned"
            :aria-label="pinned ? t('sidePanel.unpin') : t('sidePanel.pin')"
            :aria-pressed="pinned"
            icon
            size="small"
          >
            <UiIcon
              :name="pinned ? 'mdi-pin' : 'mdi-pin-outline'"
              size="1.25em"
            />
          </v-btn>
          <v-btn @click="emit('close')" icon size="small">
            <UiIcon name="mdi-close" size="1.25em" />
          </v-btn>
        </template>
      </v-toolbar>

      <!-- Main slot -->
      <slot></slot>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { useI18n } from 'vue-i18n'
import { useBreakpoints } from '@/services/useBreakpoints'

interface Props {
  title: string
  canGoBack?: boolean
  pinned?: boolean
}
defineProps<Props>()

interface Emits {
  close: []
  back: []
  'update:pinned': [pinned: boolean]
}
const emit = defineEmits<Emits>()

const { t } = useI18n()
// Full width below 1024px: next to the 320px main drawer a 450px panel
// would leave too little room for the view
const { mdAndDown } = useBreakpoints()
</script>

<style scoped>
:deep(.v-window__container) {
  height: 100%;
}
</style>
