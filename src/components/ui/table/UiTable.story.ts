import { defineComponent, h, ref } from 'vue'
import {
  rowSelectionFeature,
  sortFn_basic,
  tableFeatures,
  useTable,
} from '@tanstack/vue-table'
import UiTable from './UiTable.vue'
import { frame, type FrameProps } from '../storyFrame'
import { sortableTableFeatures } from './features'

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

const columns = [
  { accessorKey: 'name', header: 'Station' },
  { accessorKey: 'parameter', header: 'Parameter' },
  { accessorKey: 'value', header: 'Latest value', sortFn: sortFn_basic },
]

const frameProps = {
  theme: { type: String, default: 'light' },
  density: { type: String, default: 'compact' },
}

const selectableFeatures = tableFeatures({
  ...sortableTableFeatures,
  rowSelectionFeature,
})

export const Basic = defineComponent({
  props: frameProps,
  setup(props) {
    const features = tableFeatures({})
    const table = useTable<typeof features, Station>({
      features,
      columns: [
        { accessorKey: 'name', header: 'Station' },
        { accessorKey: 'parameter', header: 'Parameter' },
        { accessorKey: 'value', header: 'Latest value' },
      ],
      data: stations,
    })

    return () =>
      frame(props as FrameProps, () =>
        h(UiTable<typeof features, Station>, { table, ariaLabel: 'Stations' }),
      )
  },
})

export const SortableSelectable = defineComponent({
  props: frameProps,
  setup(props) {
    const table = useTable<typeof selectableFeatures, Station>({
      features: selectableFeatures,
      columns,
      data: stations,
      getRowId: (station) => station.id,
    })

    return () =>
      frame(props as FrameProps, () => [
        h(UiTable<typeof selectableFeatures, Station>, {
          table,
          selectable: true,
          stickyFirstColumn: true,
          ariaLabel: 'Stations',
        }),
      ])
  },
})

export const Virtualized = defineComponent({
  props: {
    ...frameProps,
    multiline: { type: Boolean, default: false },
  },
  setup(props) {
    const tableView = ref<{
      scrollToIndex: (index: number, align: 'start') => void
    } | null>(null)
    const data = ref(
      Array.from({ length: 1000 }, (_, index) => ({
        id: String(index),
        name: `Station ${index + 1}`,
        parameter: props.multiline
          ? `Water level at measuring station ${index + 1}. `.repeat(
              3 + (index % 4),
            )
          : stations[index % stations.length].parameter,
        value: (index * 17) % 100,
      })),
    )
    const table = useTable<typeof sortableTableFeatures, Station>({
      features: sortableTableFeatures,
      columns,
      data,
      getRowId: (station) => station.id,
    })

    return () =>
      frame(props as FrameProps, () => [
        h(
          'div',
          { style: 'width: 480px' },
          h(UiTable<typeof sortableTableFeatures, Station>, {
            ref: tableView,
            table,
            virtualized: true,
            height: 320,
            stickyFirstColumn: true,
            ariaLabel: 'Virtualized stations',
          }),
        ),
        h(
          'button',
          { onClick: () => tableView.value?.scrollToIndex(499, 'start') },
          'Jump to station 500',
        ),
        h(
          'button',
          {
            onClick: () => {
              data.value = data.value.slice(0, 10)
            },
          },
          'Keep first ten',
        ),
      ])
  },
})

export const VirtualizedSelection = defineComponent({
  props: frameProps,
  setup(props) {
    const data = Array.from({ length: 1000 }, (_, index) => ({
      id: String(index),
      name: `Station ${index + 1}`,
      parameter: 'Water level',
      value: index,
    }))
    const table = useTable<typeof selectableFeatures, Station>({
      features: selectableFeatures,
      columns,
      data,
      getRowId: (row) => row.id,
      enableRowSelection: (row) => row.original.id !== '2',
    })
    return () =>
      frame(props as FrameProps, () =>
        h(UiTable<typeof selectableFeatures, Station>, {
          table,
          selectable: true,
          virtualized: true,
          height: 224,
          stickyFirstColumn: true,
          ariaLabel: 'Virtualized selection',
        }),
      )
  },
})
