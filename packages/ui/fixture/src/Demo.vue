<template>
  <main data-testid="demo">
    <UiToolbar title="Stations">
      <template #append>
        <UiTooltip text="Reload the stations">
          <template #activator="{ props: activator }">
            <UiIconButton
              v-bind="activator"
              icon="mdi-refresh"
              label="Refresh"
              @click="refreshed++"
            />
          </template>
        </UiTooltip>
        <UiButton variant="filled" @click="toast('Hello from the fixture')">
          Notify
        </UiButton>
      </template>
    </UiToolbar>
    <UiProgressLinear :value="40" label="Progress" />

    <div class="controls">
      <UiChipGroup v-model="parameters" multiple aria-label="Parameters">
        <UiChip value="level" color="info">Level</UiChip>
        <UiChip value="flow" color="#8e24aa">Flow</UiChip>
      </UiChipGroup>
      <UiTextField
        v-model="search"
        label="Search"
        prepend-icon="mdi-magnify"
        clearable
      />
      <UiSelect v-model="region" label="Region" :items="regions" />
      <UiDateInput v-model="date" label="Date" />
      <UiDateTimePicker v-model="moment" label="Moment" />
      <UiSwitch v-model="details" label="Details" />
      <UiDialog title="About" description="A dialog of the package">
        <template #activator="{ props: activator }">
          <UiButton v-bind="activator" variant="outlined">Open dialog</UiButton>
        </template>
        <p>Content</p>
        <template #actions>
          <UiDialogClose>Done</UiDialogClose>
        </template>
      </UiDialog>
    </div>

    <UiAlert type="warning" text="Sample data" />
    <UiDivider />

    <div class="panels">
      <UiCard title="Table" class="table-card">
        <UiTable
          :table="table"
          aria-label="Stations"
          height="120px"
          @row-click="(station) => (clicked = station.name)"
        >
          <template #cell-status="{ row }">
            <UiIcon
              name="mdi-circle"
              size="sm"
              :style="{ color: row.color }"
              :label="row.status"
            />
          </template>
        </UiTable>
      </UiCard>
      <UiCard title="Zoom">
        <UiSlider
          v-model="zoom"
          orientation="vertical"
          aria-label="Zoom level"
          :max="32"
        />
      </UiCard>
    </div>

    <output data-testid="state">{{
      JSON.stringify({
        clicked,
        date,
        parameters,
        refreshed,
        region,
        search,
        zoom,
      })
    }}</output>
    <UiToastRegion />
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  createColumnHelper,
  sortableTableFeatures,
  toast,
  UiAlert,
  UiButton,
  UiCard,
  UiChip,
  UiChipGroup,
  UiDateInput,
  UiDateTimePicker,
  UiDialog,
  UiDialogClose,
  UiDivider,
  UiIcon,
  UiIconButton,
  UiProgressLinear,
  UiSelect,
  UiSlider,
  UiSwitch,
  UiTable,
  UiTextField,
  UiToastRegion,
  UiToolbar,
  UiTooltip,
  useTable,
  type UiSelectItem,
  type UiSelectValue,
  type UiToggleValue,
} from '@deltares/fews-web-oc-ui'

interface Station {
  name: string
  value: number
  status: string
  color: string
}

const stations: Station[] = [
  { name: 'Delft', value: 24.7, status: 'Alarm', color: 'red' },
  { name: 'Alphen', value: 1.42, status: 'Normal', color: 'green' },
  { name: 'Utrecht', value: 18.2, status: 'Warning', color: 'orange' },
  { name: 'Gouda', value: 0.83, status: 'Normal', color: 'green' },
]

const refreshed = ref(0)
const parameters = ref<UiToggleValue>([])
const search = ref<string>()
const region = ref<UiSelectValue>(null)
const date = ref<string | null>('2024-03-15')
const moment = ref<Date | null>(new Date('2024-03-15T12:00:00Z'))
const details = ref(false)
const zoom = ref<number | number[]>(16)
const clicked = ref('')

const regions: UiSelectItem[] = [
  { value: 'north', label: 'North' },
  { value: 'south', label: 'South' },
]

const rows = computed(() =>
  stations.filter((station) =>
    station.name.toLowerCase().includes((search.value ?? '').toLowerCase()),
  ),
)

const column = createColumnHelper<typeof sortableTableFeatures, Station>()
const table = useTable({
  features: sortableTableFeatures,
  columns: column.columns([
    column.accessor('status', { header: 'Status', enableSorting: false }),
    column.accessor('name', { header: 'Station' }),
    column.accessor('value', { header: 'Value' }),
  ]),
  data: rows,
})
</script>

<style scoped>
.controls,
.panels {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 12px;
  padding: 12px;
}

.table-card {
  width: 420px;
}
</style>
