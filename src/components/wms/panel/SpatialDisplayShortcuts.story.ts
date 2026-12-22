import '@/assets/maplibre-override.css'
import { createAgent } from '@ui-sdk/vue/agent'
import { defineComponent, h, ref, useTemplateRef } from 'vue'
import type { Ensemble } from '@deltares/fews-wms-requests'
import type { AggregationItem } from '@/lib/aggregation'
import type { EnsembleSelection } from '@/lib/ensemble'
import { useSpatialDisplayShortcuts } from '@/services/useShortcut/spatialDisplay'
import ShortcutBadge from '@/components/shortcuts/ShortcutBadge.vue'
import { setupShortcutStory } from '@/components/shortcuts/storySetup'
import UiButton from '@/components/ui/button/UiButton.vue'
import ControlChip from '@/components/wms/ControlChip.vue'
import AggregationPanel from './AggregationPanel.vue'
import AggregationSelect from './AggregationSelect.vue'
import EnsemblesPanel from './EnsemblesPanel.vue'
import EnsembleMemberPicker from './EnsembleMemberPicker.vue'

const aggregations: AggregationItem[] = ['1h', '3h', '6h'].map((id) => ({
  id,
  type: 'Sum',
  label: id,
  shortLabel: id,
  startDate: new Date('2026-01-01T00:00:00Z'),
  endDate: new Date('2026-01-01T06:00:00Z'),
}))

const ensembles: Ensemble[] = [
  {
    ensembleId: 'members',
    ensembleMemberIds: Array.from({ length: 20 }, (_, index) => `${index}`),
  } as Ensemble,
]

/**
 * The aggregation select and ensemble member picker in a map control chip,
 * with the spatial display shortcuts: A, E and Escape. The selections are
 * shown below them.
 * `singleKeyShortcuts` sets the user setting of that name.
 */
export const Default = defineComponent({
  props: {
    density: { type: String, default: 'compact' },
    singleKeyShortcuts: { type: Boolean, default: true },
  },
  setup(props) {
    setupShortcutStory(props.singleKeyShortcuts)
    Object.assign(window, { spatialAgent: createAgent() })

    const aggregation = ref<string | null>('1h')
    const ensemble = ref<EnsembleSelection | null>({
      ensembleId: 'members',
      ensembleMemberId: '0',
    })

    useSpatialDisplayShortcuts({
      aggregation: useTemplateRef('aggregationSelect'),
      ensemble: useTemplateRef('ensembleMemberPicker'),
      layerSelects: useTemplateRef<HTMLElement>('layerSelects'),
    })

    return () =>
      h(
        'div',
        {
          class: 'spatial-map-header',
          'data-density': props.density,
          style: 'padding: 32px',
        },
        [
          h(UiButton, null, () => 'Focus target'),
          h(ControlChip, null, () =>
            h('div', { ref: 'layerSelects', style: 'display: flex' }, [
              h('span', { style: 'display: inline-flex' }, [
                h(AggregationSelect, {
                  ref: 'aggregationSelect',
                  aggregations,
                  modelValue: aggregation.value,
                  'onUpdate:modelValue': (value: string | null) =>
                    (aggregation.value = value),
                }),
                h(ShortcutBadge, { shortcut: 'spatialDisplay.aggregation' }),
              ]),
              h('span', { style: 'display: inline-flex' }, [
                h(EnsembleMemberPicker, {
                  ref: 'ensembleMemberPicker',
                  ensembles,
                  modelValue: ensemble.value,
                  'onUpdate:modelValue': (value: EnsembleSelection | null) =>
                    (ensemble.value = value),
                }),
                h(ShortcutBadge, { shortcut: 'spatialDisplay.ensemble' }),
              ]),
            ]),
          ),
          h(
            'p',
            { 'data-test-id': 'selection', style: 'margin-top: 240px' },
            `${aggregation.value} #${ensemble.value?.ensembleMemberId}`,
          ),
        ],
      )
  },
})

export const NamedMembers = defineComponent({
  setup() {
    const selection = ref<EnsembleSelection | null>({
      ensembleId: 'Regional forecast',
      ensembleMemberId: 'Control',
    })
    const ensembles = ['Regional forecast', 'Global forecast'].map(
      (ensembleId) => ({
        ensembleId,
        ensembleMemberIds: ['Control', 'High precipitation'],
      }),
    )
    return () =>
      h('div', { style: 'width: 320px' }, [
        h(EnsemblesPanel, {
          ensembles,
          modelValue: selection.value,
          'onUpdate:modelValue': (value: EnsembleSelection | null) =>
            (selection.value = value),
        }),
        h('output', selection.value?.ensembleMemberId),
      ])
  },
})

export const LayerOptions = defineComponent({
  setup() {
    const active = ref(true)
    const aggregation = ref<string | null>('1h')
    const selection = ref<EnsembleSelection | null>({
      ensembleId: 'members',
      ensembleMemberId: '0',
    })
    return () =>
      h('div', { style: 'width: 320px', 'data-density': 'compact' }, [
        h(AggregationPanel, {
          items: aggregations,
          modelValue: aggregation.value,
          active: active.value,
          'onUpdate:active': (value: boolean) => (active.value = value),
          'onUpdate:modelValue': (value: string | null) =>
            (aggregation.value = value),
        }),
        h(EnsemblesPanel, {
          ensembles,
          modelValue: selection.value,
          'onUpdate:modelValue': (value: EnsembleSelection | null) =>
            (selection.value = value),
        }),
      ])
  },
})
