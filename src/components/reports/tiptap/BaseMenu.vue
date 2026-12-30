<template>
  <span class="tw:inline-flex tw:flex-wrap tw:gap-5">
    <span class="tw:inline-flex tw:items-center">
      <UiIconButton
        size="sm"
        :label="t('reports.editor.undo')"
        :disabled="disableUndo"
        @click="editor.chain().undo().run()"
        icon="mdi-undo-variant"
      />

      <UiIconButton
        size="sm"
        :label="t('reports.editor.redo')"
        :disabled="disableRedo"
        @click="editor.chain().redo().run()"
        icon="mdi-redo-variant"
      />
    </span>

    <span class="tw:inline-flex tw:items-center">
      <UiIconButton
        size="sm"
        :label="t('reports.editor.bold')"
        @click="editor.chain().focus().toggleBold().run()"
        :active="editor.isActive('bold')"
        icon="mdi-format-bold"
      />

      <UiIconButton
        size="sm"
        :label="t('reports.editor.italic')"
        @click="editor.chain().focus().toggleItalic().run()"
        :active="editor.isActive('italic')"
        icon="mdi-format-italic"
      />

      <UiIconButton
        size="sm"
        :label="t('reports.editor.underline')"
        :active="editor.isActive('underline')"
        @click="editor.chain().focus().toggleUnderline().run()"
        icon="mdi-format-underline"
      />
    </span>

    <span class="tw:inline-flex tw:items-center">
      <UiIconButton
        size="sm"
        :label="t('reports.editor.mark')"
        @click="editor.chain().focus().toggleHighlight().run()"
        :active="editor.isActive('highlight')"
        :icon="
          editor.isActive('highlight')
            ? 'mdi-format-color-marker-cancel'
            : 'mdi-format-color-highlight'
        "
      />
      <UiPopover :label="t('reports.editor.textColor')">
        <template #activator="{ props }"
          ><UiIconButton
            v-bind="props"
            icon="mdi-format-color-text"
            :label="t('reports.editor.textColor')"
            size="sm"
        /></template>
        <template #default="{ close }">
          <div class="tw:grid tw:grid-cols-10 tw:gap-1">
            <div
              v-for="(column, index) in swatches"
              :key="index"
              class="tw:flex tw:flex-col tw:gap-1"
            >
              <button
                v-for="color in column"
                :key="color"
                type="button"
                class="tw:size-6 tw:cursor-pointer tw:border tw:border-solid tw:border-(--ui-border)"
                :style="{ backgroundColor: color }"
                :aria-label="color"
                :aria-pressed="editor.isActive('textStyle', { color })"
                @click="setColor(color, close)"
              />
            </div>
          </div> </template
      ></UiPopover>
    </span>

    <span class="tw:inline-flex tw:items-center">
      <UiIconButton
        size="sm"
        :label="t('reports.editor.alignLeft')"
        @click="editor.chain().focus().setTextAlign('left').run()"
        :active="textAlign === 'left'"
        icon="mdi-format-align-left"
      />
      <UiIconButton
        size="sm"
        :label="t('reports.editor.center')"
        @click="editor.chain().focus().setTextAlign('center').run()"
        :active="textAlign === 'center'"
        icon="mdi-format-align-center"
      />
      <UiIconButton
        size="sm"
        :label="t('reports.editor.alignRight')"
        @click="editor.chain().focus().setTextAlign('right').run()"
        :active="textAlign === 'right'"
        icon="mdi-format-align-right"
      />
      <UiIconButton
        size="sm"
        :label="t('reports.editor.justify')"
        @click="editor.chain().focus().setTextAlign('justify').run()"
        :active="textAlign === 'justify'"
        icon="mdi-format-align-justify"
      />
    </span>
  </span>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { computed } from 'vue'
import { Editor } from '@tiptap/vue-3'

interface Props {
  editor: Editor
}

const props = defineProps<Props>()
const { t } = useI18n()

function setColor(color: string, close: () => void) {
  props.editor.chain().focus().setColor(color).run()
  close()
}

const swatches = [
  ['#000000', '#7F7F7F', '#FFFFFF'],
  ['#D52B1E', '#E17000', '#F9E11E'],
  ['#39870B', '#007BC7', '#673327'],
  ['#42135F', '#C5B8CF', '#E3DCE7'],
  ['#A90161', '#E5B2CF', '#F2D9E7'],
  ['#CA005D', '#EFB2CE', '#F7D9E7'],
  ['#F092CD', '#FADEF0', '#FDEFF8'],
  ['#D52B1E', '#F2BFBB', '#F9DFDD'],
  ['#E17000', '#F6D4B2', '#FBEAD9'],
  ['#FFB611', '#FFE9B7', '#FFF4DC'],
  ['#F9E11E', '#FDF6BB', '#FEFBDD'],
  ['#673327', '#D1C1BE', '#E8E1DF'],
  ['#94710B', '#DFD4B5', '#EFEADA'],
  ['#275937', '#BECDC3', '#DFE6E1'],
  ['#39870B', '#C3DBB6', '#E1EDDB'],
  ['#777C01', '#D6D7B2', '#EBEBD9'],
  ['#76D2B6', '#D6F1E9', '#EBF8F4'],
  ['#02689B', '#CCE0F1', '#E5F0F9'],
  ['#007BC7', '#B3D7EE', '#D9EBF7'],
  ['#8ECAE7', '#DDEFF8', '#EEF7FB'],
]

const textAlign = computed(() => {
  const active = ['left', 'center', 'right', 'justify'].find((format) =>
    props.editor.isActive({ textAlign: format }),
  )
  return active
})

const disableUndo = computed(() => !props.editor.can().undo())
const disableRedo = computed(() => !props.editor.can().redo())
</script>
