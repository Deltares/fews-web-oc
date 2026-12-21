import { defineComponent, h, ref, useTemplateRef } from 'vue'
import type { Ensemble } from '@deltares/fews-wms-requests'
import type { AggregationItem } from '@/lib/aggregation'
import type { EnsembleSelection } from '@/lib/ensemble'
import { useSpatialDisplayShortcuts } from '@/services/useShortcut/spatialDisplay'
import ShortcutBadge from '@/components/shortcuts/ShortcutBadge.vue'
import { setupShortcutStory } from '@/components/shortcuts/storySetup'
import UiButton from '@/components/ui/button/UiButton.vue'
import AggregationExtension from './AggregationExtension.vue'
import EnsemblesExtension from './EnsemblesExtension.vue'

const aggregations: AggregationItem[] = ['1h', '3h', '6h'].map((id) => ({
  id,
  type: 'Sum',
  label: id,
  shortLabel: id,
}))

const ensembles: Ensemble[] = [
  {
    ensembleId: 'members',
    ensembleMemberIds: Array.from({ length: 20 }, (_, index) => `${index}`),
  } as Ensemble,
]

/**
 * The aggregation and ensemble extensions with the spatial display shortcuts:
 * A, E and Escape. The selections are shown below them.
 * `singleKeyShortcuts` sets the user setting of that name.
 */
export const Default = defineComponent({
  props: {
    singleKeyShortcuts: { type: Boolean, default: true },
  },
  setup(props) {
    setupShortcutStory(props.singleKeyShortcuts)

    const aggregation = ref<string | null>('1h')
    const ensemble = ref<EnsembleSelection | null>({
      ensembleId: 'members',
      ensembleMemberId: '0',
    })

    useSpatialDisplayShortcuts({
      aggregation: useTemplateRef('aggregationExtension'),
      ensemble: useTemplateRef('ensemblesExtension'),
      extensions: useTemplateRef<HTMLElement>('extensions'),
    })

    return () =>
      h('div', { style: 'padding: 32px' }, [
        h(UiButton, null, () => 'Focus target'),
        h(
          'div',
          {
            ref: 'extensions',
            style: 'display: flex; gap: 4px; margin-top: 16px',
          },
          [
            h('span', { style: 'display: inline-flex' }, [
              h(AggregationExtension, {
                ref: 'aggregationExtension',
                aggregations,
                selectedAggregationLabel: aggregation.value,
                'onUpdate:selectedAggregationLabel': (value: string | null) =>
                  (aggregation.value = value),
              }),
              h(ShortcutBadge, { shortcut: 'spatialDisplay.aggregation' }),
            ]),
            h('span', { style: 'display: inline-flex' }, [
              h(EnsemblesExtension, {
                ref: 'ensemblesExtension',
                ensembles,
                modelValue: ensemble.value,
                'onUpdate:modelValue': (value: EnsembleSelection | null) =>
                  (ensemble.value = value),
              }),
              h(ShortcutBadge, { shortcut: 'spatialDisplay.ensemble' }),
            ]),
          ],
        ),
        h(
          'p',
          { 'data-test-id': 'selection', style: 'margin-top: 240px' },
          `${aggregation.value} #${ensemble.value?.ensembleMemberId}`,
        ),
      ])
  },
})
