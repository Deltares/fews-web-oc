import { defineComponent, h, type Component } from 'vue'
import type { ColumnDef } from '@tanstack/vue-table'
import UiTable from './UiTable.vue'
import { frame, type FrameProps } from '../storyFrame'
import { useUiTable, uiTableFeatures } from './features'

interface Station {
  id: string
  name: string
  parameter: string
  value: number
}

const stations: Station[] = [
  { id: 'a', name: 'Alphen', parameter: 'Water level', value: 1.42 },
  { id: 'b', name: 'Delft', parameter: 'Discharge', value: 24.7 },
  { id: 'c', name: 'Gouda', parameter: 'Water level', value: 0.83 },
  { id: 'd', name: 'Utrecht', parameter: 'Temperature', value: 18.2 },
]

const columns: ColumnDef<typeof uiTableFeatures, Station>[] = [
  { accessorKey: 'name', header: 'Station' },
  { accessorKey: 'parameter', header: 'Parameter' },
  { accessorKey: 'value', header: 'Latest value', sortFn: 'basic' },
]

const frameProps = {
  theme: { type: String, default: 'light' },
  density: { type: String, default: 'compact' },
}

const UiTableComponent: Component = UiTable

export const SortableSelectable = defineComponent({
  props: frameProps,
  setup(props) {
    const table = useUiTable({
      columns,
      data: stations,
      getRowId: (station) => station.id,
    })

    return () =>
      frame(props as FrameProps, () => [
        h(UiTableComponent, {
          table,
          selectable: true,
          stickyFirstColumn: true,
          'aria-label': 'Stations',
        }),
      ])
  },
})

export const Virtualized = defineComponent({
  props: frameProps,
  setup(props) {
    const data = Array.from({ length: 1000 }, (_, index) => ({
      id: String(index),
      name: `Station ${index + 1}`,
      parameter: stations[index % stations.length].parameter,
      value: (index * 17) % 100,
    }))
    const table = useUiTable({
      columns,
      data,
      getRowId: (station) => station.id,
    })

    return () =>
      frame(props as FrameProps, () => [
        h(UiTableComponent, {
          table,
          virtualized: true,
          rowHeight: 32,
          height: 320,
          stickyFirstColumn: true,
          'aria-label': 'Virtualized stations',
        }),
      ])
  },
})
