<template>
  <RouterLink
    :to="routeForProduct(product)"
    class="tw:block tw:no-underline tw:text-inherit"
  >
    <UiCard variant="outlined">
      <UiCardText class="tw:py-2 tw:h-full">
        <div>
          {{ product.attributes.author ?? t('products.unknownAuthor') }}
        </div>
        <UiCardSubtitle class="tw:self-end">
          {{ product.attributes.name ?? product.key }}
        </UiCardSubtitle>
        <small class="tw:mb-1">
          {{ formatDisplayDateOrText(product.timeZero, 'dateTime') }}
        </small>
      </UiCardText>
    </UiCard></RouterLink
  >
</template>
<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatDisplayDateOrText } from '@/lib/date/formatDisplayDate'
import UiCardText from '@/components/ui/card/UiCardText.vue'
import UiCardSubtitle from '@/components/ui/card/UiCardSubtitle.vue'
import UiCard from '@/components/ui/card/UiCard.vue'
import type { ProductMetaDataType } from '@/services/useProducts/types'

interface Props {
  product: ProductMetaDataType
}

defineProps<Props>()
const { t } = useI18n()

function routeForProduct(product: ProductMetaDataType) {
  return {
    name: 'TopologyDocumentDisplay',
    params: {
      productKey: product.key,
    },
  }
}
</script>
