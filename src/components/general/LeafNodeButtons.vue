<template>
  <DefineActivator v-slot="{ triggerProps }">
    <BtnGroup class="leaf-node-buttons">
      <button
        v-bind="triggerProps"
        type="button"
        class="last-btn leaf-node-buttons__button"
        :aria-label="`Leaf node: ${activeName}`"
      >
        <UiIcon name="mdi-filter-variant" size="1.5em" />
        <!-- Only the icon on phones, the dialog shows the active name -->
        <template v-if="!isPhone">
          <span class="leaf-node-buttons__label">{{ activeName }}</span>
          <UiIcon
            :name="isOpen ? 'mdi-chevron-up' : 'mdi-chevron-down'"
            size="1.5em"
          />
        </template>
      </button>
    </BtnGroup>
  </DefineActivator>

  <DefineList>
    <UiList nav :aria-label="activeName">
      <template v-for="item in items" :key="item.id">
        <UiListItem
          v-if="item.href"
          :href="item.href"
          target="_blank"
          @click="isOpen = false"
        >
          <span class="tw:truncate">{{ item.name }}</span>
          <template #append>
            <UiIcon :name="item.icon" size="1em" />
          </template>
        </UiListItem>
        <UiListItem
          v-else
          :to="item.to"
          :active="item.id === activeNodeId"
          :class="{
            'leaf-node-buttons__item--active': item.id === activeNodeId,
          }"
          @click="selectItem(item.id)"
        >
          <span class="tw:truncate">{{ item.name }}</span>
          <template #append>
            <UiIcon v-if="item.icon" :name="item.icon" size="1em" />
            <ThresholdSummaryChip
              :icon="item.thresholdIcon"
              :count="item.thresholdCount"
            />
          </template>
        </UiListItem>
      </template>
    </UiList>
  </DefineList>

  <template v-if="items.length > 1">
    <!-- A fullscreen dialog on phones -->
    <template v-if="isPhone">
      <ReuseActivator :trigger-props="{ onClick: () => (isOpen = true) }" />
      <UiDialog v-model:open="isOpen" :title="activeName" fullscreen>
        <ReuseList />
      </UiDialog>
    </template>
    <UiPopover v-else v-model:open="isOpen" align="start">
      <template #activator="{ props: triggerProps }">
        <ReuseActivator :trigger-props="triggerProps" />
      </template>
      <div class="tw:-m-2 tw:max-h-[60vh] tw:overflow-y-auto">
        <ReuseList />
      </div>
    </UiPopover>
  </template>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { createReusableTemplate } from '@vueuse/core'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { UiDialog } from '@/components/ui/dialog'
import { UiList, UiListItem } from '@/components/ui/list'
import { UiPopover } from '@/components/ui/popover'
import { useBreakpoints } from '@/services/useBreakpoints'
import type { ColumnItem } from '@/components/general/ColumnItem'
import BtnGroup from '@/components/general/BtnGroup.vue'
import ThresholdSummaryChip from '@/components/thresholds/ThresholdSummaryChip.vue'

interface Props {
  items?: ColumnItem[]
}

const props = withDefaults(defineProps<Props>(), {
  items: () => [],
})

const activeNodeId = defineModel<string>('activeNodeId', { required: true })

const [DefineActivator, ReuseActivator] = createReusableTemplate<{
  triggerProps: Record<string, unknown>
}>()
const [DefineList, ReuseList] = createReusableTemplate()

const { xs } = useBreakpoints()

const isOpen = ref(false)
// On phones the app bar is too narrow for the label, so only show the icon
// and open the list fullscreen
const isPhone = computed(() => xs.value)

const activeName = computed(() => {
  const activeNode = props.items.find((item) => item.id === activeNodeId.value)
  return activeNode?.name ?? 'All'
})

function selectItem(id: string) {
  activeNodeId.value = id
  isOpen.value = false
}
</script>

<style scoped>
.leaf-node-buttons {
  min-width: 0;
}

.leaf-node-buttons__button > :not(.leaf-node-buttons__label) {
  flex: none;
}

.leaf-node-buttons__button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  height: 40px;
  padding-inline: 10px 8px;
  border: 0;
  border-radius: inherit;
  color: inherit;
  background: transparent;
  font: inherit;
  cursor: pointer;
}

.leaf-node-buttons__label {
  min-width: 0;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
