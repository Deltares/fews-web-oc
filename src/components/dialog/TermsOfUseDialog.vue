<template>
  <UiDialog
    v-model:open="showTermsDialog"
    title="Terms and Conditions"
    persistent
    :closable="false"
    :max-width="900"
  >
    <HtmlDisplay :url="url" />
    <template #actions>
      <UiCheckbox
        v-model="isInAgreement"
        label="I have read and agree to the Terms and Conditions"
      />
      <UiSpacer />
      <UiButton
        variant="filled"
        :disabled="!isInAgreement"
        @click="onAgreeClick"
      >
        Accept
      </UiButton>
    </template>
  </UiDialog>
</template>

<script lang="ts" setup>
import { useConfigStore } from '@/stores/config'
import { computed, ref } from 'vue'
import HtmlDisplay from '@/components/general/HtmlDisplay.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiCheckbox from '@/components/ui/field/UiCheckbox.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import { UiDialog } from '@/components/ui/dialog'
import { getResourcesStaticUrl } from '@/lib/fews-config'

const showTermsDialog = defineModel<boolean>({ default: false })
const isInAgreement = ref<boolean | 'indeterminate'>(false)

const termsPath = 'terms-and-conditions'
const configStore = useConfigStore()
const url = computed(() => {
  const matchingComponent = configStore
    .getComponentsByType('HtmlDisplay')
    ?.find((c) => c.path === termsPath)

  const componentUrl = matchingComponent?.url
  return componentUrl ? getResourcesStaticUrl(componentUrl) : componentUrl
})

function onAgreeClick() {
  if (isInAgreement.value === true) {
    showTermsDialog.value = false
  }
}
</script>
