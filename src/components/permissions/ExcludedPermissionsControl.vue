<template>
  <div>
    <div class="tw:flex tw:items-center tw:px-4 tw:py-3">
      <UiIcon name="mdi-shield-off-outline" size="1.5em" class="tw:me-3" />

      <div>
        <div>
          {{ t('userSettings.permissions') }}
        </div>
        <div class="tw:text-xs tw:text-(--ui-muted)">
          {{ subtitle }}
        </div>
      </div>
    </div>

    <div v-if="canExcludePermissions" class="tw:ps-12 tw:pe-4 tw:pb-3">
      <div
        class="tw:grid tw:grid-cols-1 tw:sm:grid-cols-3 tw:gap-x-4 tw:gap-y-1"
      >
        <UiCheckbox
          v-for="permissionId in permissionsStore.assignedPermissionIds"
          :key="permissionId"
          :model-value="isActive[permissionId]"
          :label="permissionsStore.getPermissionName(permissionId)"
          @update:model-value="isActive[permissionId] = $event === true"
        />
      </div>

      <div class="tw:flex tw:justify-end tw:gap-2 tw:pt-2">
        <UiButton
          size="sm"
          :disabled="!hasExcludedPermissions"
          @click="resetPermissions()"
        >
          {{ t('common.reset') }}
        </UiButton>

        <UiButton
          variant="filled"
          size="sm"
          :disabled="!hasPendingChanges"
          @click="applyPendingChanges()"
        >
          {{ t('common.apply') }}
        </UiButton>
      </div>
    </div>

    <UiDivider />
  </div>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiCheckbox from '@/components/ui/field/UiCheckbox.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { usePermissionsStore } from '@/stores/permissions'

const { t } = useI18n()

const permissionsStore = usePermissionsStore()

const canExcludePermissions = computed<boolean>(
  () => permissionsStore.excludingPermissionsIsAllowed,
)
const hasExcludedPermissions = computed<boolean>(
  () => permissionsStore.excludedPermissionIds.length > 0,
)

const subtitle = computed<string | undefined>(() =>
  !canExcludePermissions.value
    ? t('userSettings.excludingPermissionsDisallowed')
    : undefined,
)

const isActive = ref<Record<string, boolean>>({})
watch(
  () => permissionsStore.assignedPermissionIds,
  () => initialiseCheckboxes(),
  { immediate: true },
)

const hasPendingChanges = computed<boolean>(() =>
  Object.entries(isActive.value).some(([permissionId, isPermissionActive]) => {
    const isActiveInStore =
      !permissionsStore.excludedPermissionIds.includes(permissionId)
    return isPermissionActive !== isActiveInStore
  }),
)

function resetPermissions(): void {
  permissionsStore.resetPermissions()
  initialiseCheckboxes()
}

function applyPendingChanges(): void {
  permissionsStore.setPermissions(isActive.value)
}

function initialiseCheckboxes(): void {
  const newIsActive: Record<string, boolean> = {}
  permissionsStore.assignedPermissionIds.forEach((permissionId) => {
    newIsActive[permissionId] =
      permissionsStore.isActivePermission(permissionId)
  })
  isActive.value = newIsActive
}
</script>
