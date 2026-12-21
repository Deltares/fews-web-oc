<template>
  <UiAlert
    v-if="visible"
    type="warning"
    variant="tonal"
    data-name="jsonforms-fallback"
    :text="t('jsonForms.unsupported', { element: description })"
  />
</template>

<script setup lang="ts">
/**
 * Shown for a ui schema element that no renderer supports, so a field is not
 * silently left out of the form.
 */
import type { UISchemaElement } from '@jsonforms/core'
import {
  rendererProps,
  useJsonFormsRenderer,
  type RendererProps,
} from '@jsonforms/vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiAlert from '../alert/UiAlert.vue'

const props = defineProps(rendererProps<UISchemaElement>())

const { t } = useI18n()
const { renderer } = useJsonFormsRenderer(props as RendererProps)

const visible = computed(() => renderer.value.visible !== false)
const description = computed(() => {
  const uischema = props.uischema as UISchemaElement & { scope?: string }
  return uischema.scope ?? uischema.type
})
</script>
