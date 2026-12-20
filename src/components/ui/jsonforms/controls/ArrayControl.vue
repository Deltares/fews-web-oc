<template>
  <GroupFrame
    v-if="control.visible"
    :label="label"
    :disabled="disabled"
    data-name="jsonforms-array"
  >
    <p v-if="hint" :class="fieldHintClasses">{{ hint }}</p>
    <p v-if="items.length === 0" :class="fieldHintClasses">
      {{ t('jsonForms.noItems') }}
    </p>
    <ol
      v-if="items.length"
      class="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-2 tw:p-0"
    >
      <li
        v-for="(_, index) in items"
        :key="index"
        data-name="jsonforms-array-item"
        class="tw:flex tw:items-start tw:gap-(--ui-control-gap)"
      >
        <div class="tw:min-w-0 tw:flex-1">
          <DispatchRenderer
            :schema="control.schema"
            :uischema="itemUiSchema(index)"
            :path="composePaths(control.path, `${index}`)"
            :enabled="control.enabled"
            :renderers="control.renderers"
            :cells="control.cells"
          />
        </div>
        <div v-if="!disabled" class="tw:flex tw:shrink-0 tw:gap-1">
          <UiIconButton
            icon="mdi-arrow-up"
            :label="t('jsonForms.moveItemUp', { index: index + 1 })"
            variant="text"
            size="sm"
            :disabled="index === 0"
            @click="moveUp?.(control.path, index)()"
          />
          <UiIconButton
            icon="mdi-arrow-down"
            :label="t('jsonForms.moveItemDown', { index: index + 1 })"
            variant="text"
            size="sm"
            :disabled="index === items.length - 1"
            @click="moveDown?.(control.path, index)()"
          />
          <UiIconButton
            icon="mdi-delete-outline"
            :label="t('jsonForms.removeItem', { index: index + 1 })"
            variant="text"
            size="sm"
            @click="removeItems?.(control.path, [index])()"
          />
        </div>
      </li>
    </ol>
    <p v-for="error in errors" :key="error" :class="fieldErrorClasses">
      {{ error }}
    </p>
    <div v-if="!disabled">
      <UiButton
        prepend-icon="mdi-plus"
        variant="tonal"
        size="sm"
        data-name="jsonforms-array-add"
        @click="add"
      >
        {{
          t('jsonForms.addItem', {
            label:
              control.label || t('jsonForms.item', { index: items.length + 1 }),
          })
        }}
      </UiButton>
    </div>
  </GroupFrame>
</template>

<script setup lang="ts">
/**
 * An array as a list: each item is rendered with the `detail` ui schema of
 * the control (or a generated one) and can be moved and removed; a button
 * adds an item with the default value of the item schema.
 */
import {
  composePaths,
  createDefaultValue,
  findUISchema,
  isControl,
  type ControlElement,
  type UISchemaElement,
} from '@jsonforms/core'
import {
  DispatchRenderer,
  rendererProps,
  useJsonFormsArrayControl,
  type ControlProps,
} from '@jsonforms/vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiButton from '../../button/UiButton.vue'
import UiIconButton from '../../button/UiIconButton.vue'
import { fieldErrorClasses, fieldHintClasses } from '../../field/classes'
import { useControlField } from '../control'
import GroupFrame from '../layouts/GroupFrame.vue'

const props = defineProps(rendererProps<ControlElement>())

const { t } = useI18n()
const { control, addItem, removeItems, moveUp, moveDown } =
  useJsonFormsArrayControl(props as ControlProps)
const { label, hint, errors, disabled } = useControlField(control)

const items = computed<unknown[]>(() =>
  Array.isArray(control.value.data) ? control.value.data : [],
)

const childUiSchema = computed<UISchemaElement>(() =>
  findUISchema(
    control.value.uischemas,
    control.value.schema,
    control.value.uischema.scope,
    control.value.path,
    undefined,
    control.value.uischema,
    control.value.rootSchema,
  ),
)

/**
 * A primitive item is a control with the root scope and no label, alone or
 * in a generated layout; name it after the array and its index.
 */
function itemUiSchema(index: number): UISchemaElement {
  return withItemLabel(
    childUiSchema.value,
    `${control.value.label} ${index + 1}`.trim(),
  )
}

function withItemLabel(
  uischema: UISchemaElement,
  label: string,
): UISchemaElement {
  if (isControl(uischema)) {
    const hasLabel = typeof uischema.label === 'string' && uischema.label !== ''
    return uischema.scope === '#' && !hasLabel
      ? ({ ...uischema, label } as ControlElement)
      : uischema
  }
  const elements = (uischema as { elements?: UISchemaElement[] }).elements
  if (elements?.length !== 1) return uischema
  return {
    ...uischema,
    elements: [withItemLabel(elements[0], label)],
  } as UISchemaElement
}

function add() {
  addItem(
    control.value.path,
    createDefaultValue(control.value.schema, control.value.rootSchema),
  )()
}
</script>
