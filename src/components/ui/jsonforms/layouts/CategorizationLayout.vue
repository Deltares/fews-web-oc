<template>
  <div
    v-if="layout.visible && entries.length"
    data-name="jsonforms-categorization"
    :data-variant="isStepper ? 'stepper' : 'tabs'"
    class="tw:flex tw:min-w-0 tw:flex-col tw:gap-3"
  >
    <template v-if="isStepper">
      <ol
        :aria-label="layout.label || t('jsonForms.categories')"
        class="tw:m-0 tw:flex tw:list-none tw:flex-wrap tw:gap-1 tw:p-0"
      >
        <li v-for="(entry, position) in entries" :key="entry.key">
          <UiButton
            variant="text"
            size="sm"
            :active="entry.key === active"
            :aria-current="entry.key === active ? 'step' : undefined"
            data-name="jsonforms-step"
            @click="active = entry.key"
          >
            {{ position + 1 }}. {{ entry.label }}
            <UiIcon
              v-if="entry.hasErrors"
              name="mdi-alert-circle"
              size="sm"
              color="error"
              :label="t('jsonForms.categoryHasErrors')"
            />
          </UiButton>
        </li>
      </ol>
      <DispatchRenderer
        v-if="activeEntry"
        :key="activeEntry.key"
        :schema="layout.schema"
        :uischema="activeEntry.uischema"
        :path="layout.path"
        :enabled="activeEntry.enabled"
        :renderers="layout.renderers"
        :cells="layout.cells"
      />
      <div class="tw:flex tw:items-center tw:justify-between tw:gap-2">
        <UiButton
          variant="outlined"
          size="sm"
          prepend-icon="mdi-chevron-left"
          :disabled="activePosition <= 0"
          @click="move(-1)"
        >
          {{ t('jsonForms.previousStep') }}
        </UiButton>
        <span class="tw:text-(length:--ui-font-size) tw:text-(--ui-muted)">
          {{
            t('jsonForms.step', {
              index: activePosition + 1,
              count: entries.length,
            })
          }}
        </span>
        <UiButton
          variant="outlined"
          size="sm"
          append-icon="mdi-chevron-right"
          :disabled="activePosition >= entries.length - 1"
          @click="move(1)"
        >
          {{ t('jsonForms.nextStep') }}
        </UiButton>
      </div>
    </template>
    <UiTabs
      v-else
      v-model="active"
      :label="layout.label || t('jsonForms.categories')"
    >
      <template #tabs>
        <UiTab v-for="entry in entries" :key="entry.key" :value="entry.key">
          {{ entry.label }}
          <UiIcon
            v-if="entry.hasErrors"
            name="mdi-alert-circle"
            size="sm"
            color="error"
            :label="t('jsonForms.categoryHasErrors')"
          />
        </UiTab>
      </template>
      <UiTabPanel v-for="entry in entries" :key="entry.key" :value="entry.key">
        <DispatchRenderer
          :schema="layout.schema"
          :uischema="entry.uischema"
          :path="layout.path"
          :enabled="entry.enabled"
          :renderers="layout.renderers"
          :cells="layout.cells"
        />
      </UiTabPanel>
    </UiTabs>
  </div>
</template>

<script setup lang="ts">
/**
 * A categorization: its categories as tabs, or as steps with
 * `options.variant: "stepper"`. Rules hide or disable single categories; a
 * category with errors shows an error icon. Categories can contain another
 * categorization.
 */
import type { Layout, UISchemaElement } from '@jsonforms/core'
import {
  DispatchRenderer,
  rendererProps,
  useJsonForms,
  useJsonFormsCategorization,
  type LayoutProps,
} from '@jsonforms/vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import UiButton from '../../button/UiButton.vue'
import UiIcon from '../../icon/UiIcon.vue'
import UiTab from '../../tabs/UiTab.vue'
import UiTabPanel from '../../tabs/UiTabPanel.vue'
import UiTabs from '../../tabs/UiTabs.vue'
import { appliedOptions } from '../control'
import { errorPaths, hasErrorsIn } from '../layout'

const props = defineProps(rendererProps<Layout>())

const { t } = useI18n()
const { layout, categories } = useJsonFormsCategorization(props as LayoutProps)
const jsonforms = useJsonForms()

const isStepper = computed(
  () =>
    appliedOptions(layout.value.config, layout.value.uischema.options)
      .variant === 'stepper',
)

const paths = computed(() =>
  errorPaths([
    ...(jsonforms.core?.errors ?? []),
    ...(jsonforms.core?.additionalErrors ?? []),
  ]),
)

interface CategoryEntry {
  key: string
  label: string
  uischema: UISchemaElement
  enabled: boolean
  hasErrors: boolean
}

const entries = computed<CategoryEntry[]>(() =>
  categories
    .map((category, index) => ({ category: category.value, index }))
    .filter(({ category }) => category.visible)
    .map(({ category, index }) => ({
      key: String(index),
      label: category.label,
      uischema: category.uischema,
      enabled: category.enabled,
      hasErrors: hasErrorsIn(category.uischema, layout.value.path, paths.value),
    })),
)

const active = ref<string | null>(null)

// Select the first category, and another one when a rule hides the selected
watch(
  entries,
  (visible) => {
    if (!visible.some((entry) => entry.key === active.value)) {
      active.value = visible[0]?.key ?? null
    }
  },
  { immediate: true },
)

const activePosition = computed(() =>
  entries.value.findIndex((entry) => entry.key === active.value),
)
const activeEntry = computed(() => entries.value[activePosition.value])

function move(offset: number) {
  const entry = entries.value[activePosition.value + offset]
  if (entry) active.value = entry.key
}
</script>
