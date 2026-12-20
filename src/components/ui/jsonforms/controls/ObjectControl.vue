<template>
  <template v-if="control.visible">
    <DispatchRenderer
      v-if="isRoot"
      :schema="control.schema"
      :uischema="detailUiSchema"
      :path="control.path"
      :enabled="control.enabled"
      :renderers="control.renderers"
      :cells="control.cells"
    />
    <GroupFrame v-else :label="control.label" :disabled="!control.enabled">
      <DispatchRenderer
        :schema="control.schema"
        :uischema="detailUiSchema"
        :path="control.path"
        :enabled="control.enabled"
        :renderers="control.renderers"
        :cells="control.cells"
      />
    </GroupFrame>
  </template>
</template>

<script setup lang="ts">
/**
 * A nested object in a group. Its properties are laid out by the `detail`
 * of the control, a registered ui schema, or a generated vertical layout;
 * their scopes resolve to paths inside the object.
 */
import {
  findUISchema,
  Generate,
  type ControlElement,
  type UISchemaElement,
} from '@jsonforms/core'
import {
  DispatchRenderer,
  rendererProps,
  useJsonFormsControlWithDetail,
  type ControlProps,
} from '@jsonforms/vue'
import { computed } from 'vue'
import GroupFrame from '../layouts/GroupFrame.vue'

const props = defineProps(rendererProps<ControlElement>())

const { control } = useJsonFormsControlWithDetail(props as ControlProps)

const isRoot = computed(() => control.value.path === '')

const detailUiSchema = computed<UISchemaElement>(() =>
  findUISchema(
    control.value.uischemas,
    control.value.schema,
    control.value.uischema.scope,
    control.value.path,
    () =>
      Generate.uiSchema(
        control.value.schema,
        'VerticalLayout',
        undefined,
        control.value.rootSchema,
      ),
    control.value.uischema,
    control.value.rootSchema,
  ),
)
</script>
