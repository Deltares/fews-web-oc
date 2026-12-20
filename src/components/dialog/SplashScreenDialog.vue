<template>
  <Dialog v-model:open="showDialog">
    <DialogBackdrop :class="dialogBackdropClasses" />
    <!-- A click anywhere on the splash screen closes it -->
    <DialogContent
      :class="dialogContentClasses(false)"
      :style="{ '--ui-dialog-width': '900px' }"
      class="tw:cursor-default"
      initial-focus="content"
      data-name="ui-dialog"
      @click="showDialog = false"
    >
      <DialogTitle class="tw:sr-only">Delft-FEWS WebOC</DialogTitle>
      <img :src="imgUrl" alt="" class="tw:block tw:w-full tw:h-auto" />
      <div class="info-overlay" aria-label="Version Information">
        <div v-if="version">Delft-FEWS WebOC Version {{ version }}</div>
        <a
          v-if="termsComponent"
          href="#"
          class="terms-button"
          @click.prevent="routeToTerms"
          >{{ termsComponent.title }}</a
        >
      </div>
    </DialogContent>
  </Dialog>
</template>

<script lang="ts" setup>
import { useConfigStore } from '@/stores/config'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogTitle,
} from '@ui-sdk/vue/dialog'
import {
  dialogBackdropClasses,
  dialogContentClasses,
} from '@/components/ui/dialog/classes'

interface Props {
  imgUrl: string
  version?: string
}
defineProps<Props>()

const showDialog = defineModel<boolean>({ default: false })

const router = useRouter()

const termsPath = 'terms-and-conditions'
const configStore = useConfigStore()
const termsComponent = computed(() =>
  configStore
    .getComponentsByType('HtmlDisplay')
    ?.find((c) => c.path === termsPath),
)

function routeToTerms() {
  router.push({
    name: 'HtmlDisplay',
    params: {
      path: termsPath,
    },
  })
}
</script>

<style scoped>
.info-overlay {
  position: absolute;
  bottom: 12px;
  inset-inline-end: 20px;
  color: white;
  text-align: end;
  text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.8);
}

.terms-button {
  color: inherit;
  cursor: pointer;
}
</style>
