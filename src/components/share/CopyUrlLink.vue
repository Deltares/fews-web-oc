<template>
  <div class="copy-url-link tw:w-full">
    <div class="tw:flex tw:items-center tw:gap-1">
      <a
        :href="url"
        target="_blank"
        rel="noopener noreferrer"
        class="copy-url-link__anchor tw:flex tw:items-center tw:gap-1"
        :class="{ 'copy-url-link__anchor--disabled': !url }"
      >
        <UiChip variant="filled" color="primary" square>FEWS PI</UiChip>
        <UiChip square class="tw:min-w-0 tw:shrink">
          <span class="tw:truncate">{{ pathChipLabel }}</span>
        </UiChip>
      </a>
      <!-- Next to the link, not in it: a button inside a link is invalid -->
      <button
        type="button"
        class="copy-url-link__query-toggle"
        :aria-expanded="expanded ? 'true' : 'false'"
        :aria-label="t('share.queryParameters', { count: queryParams.length })"
        :disabled="!url"
        @click="expanded = !expanded"
      >
        <UiChip square>
          <UiIcon name="mdi-filter-variant" size="sm" />
          <UiBadge
            v-if="queryParams.length"
            :content="queryParams.length"
            inline
          />
          <UiIcon
            :name="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'"
            size="sm"
          />
        </UiChip>
      </button>

      <UiSpacer />
      <CopyUrlButton :url="url" :disabled="!url" />
    </div>
    <table v-if="expanded" class="copy-url-link__query-table tw:text-xs">
      <thead>
        <tr>
          <th class="tw:sr-only">{{ t('share.parameterKey') }}</th>
          <th class="tw:sr-only">{{ t('share.parameterValue') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="param in queryParams" :key="param.name">
          <td class="copy-url-link__query-name">{{ param.name }}</td>
          <td class="copy-url-link__query-value">{{ param.value }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiBadge from '@/components/ui/badge/UiBadge.vue'
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import CopyUrlButton from './CopyUrlButton.vue'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

interface Props {
  url: string
}
const props = defineProps<Props>()

const expanded = ref(false)

const parsedUrl = computed(() => {
  try {
    return new URL(props.url)
  } catch {
    return null
  }
})

// Show only the path segments after the "v1" service version, e.g. /timeseries/grid
const pathChipLabel = computed(() => {
  if (!parsedUrl.value) return '/'
  const segments = parsedUrl.value.pathname.split('/').filter(Boolean)
  const versionIndex = segments.indexOf('v1')
  const relevantSegments =
    versionIndex >= 0 ? segments.slice(versionIndex + 1) : segments
  return `/${relevantSegments.join('/')}`
})

const queryParams = computed(() => {
  if (!parsedUrl.value) return []
  return [...parsedUrl.value.searchParams.entries()].map(([name, value]) => ({
    name,
    value,
  }))
})
</script>

<style scoped>
.copy-url-link__anchor {
  min-width: 0;
  overflow: hidden;
  text-decoration: none;
}

.copy-url-link__anchor--disabled {
  pointer-events: none;
  opacity: 0.5;
}

.copy-url-link__query-toggle {
  flex-shrink: 0;
  padding: 0;
  border: 0;
  border-radius: var(--ui-radius-control);
  color: inherit;
  background: transparent;
  font: inherit;
  cursor: pointer;
}

.copy-url-link__query-toggle:focus-visible {
  outline: var(--ui-ring-width) solid var(--ui-ring);
  outline-offset: var(--ui-ring-offset);
}

.copy-url-link__query-toggle:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.copy-url-link__query-table {
  width: 100%;
  border-collapse: collapse;
}

.copy-url-link__query-table td {
  padding: 2px 8px;
  vertical-align: top;
  border-top: var(--ui-border-width) solid var(--ui-border);
}

.copy-url-link__query-name {
  color: var(--ui-muted);
  white-space: nowrap;
}

.copy-url-link__query-value {
  word-break: break-all;
}
</style>
