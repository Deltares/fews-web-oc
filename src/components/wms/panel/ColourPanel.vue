<template>
  <InformationPanelRow
    v-if="currentScale && currentScales"
    icon="mdi-palette"
    icon-class="colour-panel__icon"
  >
    <ColourItem
      v-if="currentScales.length === 1"
      :item="currentScale"
      class="colour-panel__item"
    />
    <UiMenu v-else>
      <UiMenuTrigger
        class="colour-panel__trigger"
        :aria-label="`${t('wms.colourScale')}: ${currentScale.title}`"
      >
        <ColourItem :item="currentScale" class="tw:flex-1">
          <template #append>
            <UiIcon name="mdi-chevron-down" />
          </template>
        </ColourItem>
      </UiMenuTrigger>
      <UiMenuContent>
        <UiMenuRadioGroup
          :value="currentScale.id"
          @value-change="(id) => selectScale(String(id))"
        >
          <UiMenuRadioItem
            v-for="item in currentScales"
            :key="item.id"
            :value="item.id"
            :label="item.title"
          >
            <ColourItem :item="item" class="tw:flex-1" />
          </UiMenuRadioItem>
        </UiMenuRadioGroup>
      </UiMenuContent>
    </UiMenu>
    <div
      v-if="currentScale.useGradients !== false && currentScale.range"
      class="tw:flex tw:items-start tw:gap-2 tw:pt-2"
    >
      <UiTextField
        v-model="minText"
        :label="t('wms.scaleMin')"
        inputmode="decimal"
        :errors="minErrors"
        class="tw:min-w-0 tw:flex-1"
        @keydown.enter.stop="changeCurrentColourScaleRange"
        @blur="changeCurrentColourScaleRange"
      />
      <UiTextField
        v-model="maxText"
        :label="t('wms.scaleMax')"
        inputmode="decimal"
        :errors="maxErrors"
        class="tw:min-w-0 tw:flex-1"
        @keydown.enter.stop="changeCurrentColourScaleRange"
        @blur="changeCurrentColourScaleRange"
      />
      <div class="colour-panel__reset">
        <UiIconButton
          icon="mdi-restore"
          :label="t('wms.resetColourScaleRange')"
          :disabled="currentScale?.isInitialRange"
          @click="resetCurrentScaleRange"
        />
      </div>
    </div>
  </InformationPanelRow>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ColourItem from '@/components/wms/panel/ColourItem.vue'
import InformationPanelRow from './InformationPanelRow.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiTextField from '@/components/ui/field/UiTextField.vue'
import {
  UiMenu,
  UiMenuContent,
  UiMenuRadioGroup,
  UiMenuRadioItem,
  UiMenuTrigger,
} from '@/components/ui/menu'
import {
  useScopedColourScalesStore,
  type ColourScale,
} from '@/stores/colourScales'

interface Props {
  items: ColourScale[]
}

const props = defineProps<Props>()
const modelValue = defineModel<ColourScale | undefined>()

const { t } = useI18n()
const colourScalesStore = useScopedColourScalesStore()

const currentScale = computed(() => modelValue.value)
const currentScales = computed(() => props.items)

// The entered range, as text while it is edited
const minText = ref('')
const maxText = ref('')
watch(
  () => currentScale.value?.range,
  (range) => {
    minText.value = range ? String(range.min) : ''
    maxText.value = range ? String(range.max) : ''
  },
  { immediate: true, deep: true },
)

function toNumber(text: string): number | undefined {
  if (text.trim() === '') return undefined
  const value = Number(text)
  return Number.isFinite(value) ? value : undefined
}

const enteredMin = computed(() => toNumber(minText.value))
const enteredMax = computed(() => toNumber(maxText.value))

const minErrors = computed(() => {
  if (enteredMin.value === undefined) return [t('wms.fieldRequired')]
  if (enteredMax.value !== undefined && enteredMin.value >= enteredMax.value) {
    return [t('wms.smallerThanMax')]
  }
  return []
})

const maxErrors = computed(() => {
  if (enteredMax.value === undefined) return [t('wms.fieldRequired')]
  if (enteredMin.value !== undefined && enteredMax.value <= enteredMin.value) {
    return [t('wms.biggerThanMin')]
  }
  return []
})

function changeCurrentColourScaleRange() {
  if (currentScale.value === undefined) return
  if (enteredMin.value === undefined || enteredMax.value === undefined) return

  colourScalesStore.setRange(currentScale.value.id, {
    min: enteredMin.value,
    max: enteredMax.value,
  })
}

function resetCurrentScaleRange() {
  if (!currentScale.value) return
  colourScalesStore.resetRange(currentScale.value.id)
}

function selectScale(id: string) {
  const scale = currentScales.value.find((item) => item.id === id)
  if (scale) modelValue.value = scale
}
</script>

<style scoped>
/* Centred on the colour scale, which is higher than a line of text */
.information-panel-row :deep(.colour-panel__icon) {
  margin-block: 8px;
}

.colour-panel__item {
  padding-block: 4px;
}

.colour-panel__trigger {
  width: 100%;
  height: auto;
  min-height: var(--ui-item-height);
  justify-content: flex-start;
  padding: 4px;
  margin-inline-start: -4px;
  font-weight: normal;
  text-transform: none;
  letter-spacing: normal;
}

/* Next to the inputs, below the height of their labels. Not aligned to the end,
   as an error message below an input would move it. It is not on the button,
   which has another line height than the labels. */
.colour-panel__reset {
  font-size: var(--ui-font-size);
  margin-top: calc(1lh + 4px);
}
</style>
