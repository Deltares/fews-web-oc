// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { createPlot, type LegendEntry } from '@deltares/fews-web-oc-charts'
import { defaultChartSettings } from '@/lib/topology/componentSettings/chartSettings'
import type { ChartConfig } from '@/lib/charts/types/ChartConfig'
import type { ThresholdLine } from '@/lib/charts/types/ThresholdLine'
import { getV5LegendTags } from '@/lib/charts/v5/legend'
import { toPlotConfig } from '@/lib/charts/v5/toPlotConfig'

describe('v5 grouped legend tags', () => {
  it('flattens threshold groups and levels while preserving their hierarchy', () => {
    const entries: LegendEntry[] = [
      {
        id: 'group:threshold%3Awarning%3AWater%2520levels',
        markId: 'group:threshold%3Awarning%3AWater%2520levels',
        label: 'threshold:warning:Water%20levels',
        symbol: { type: 'group' },
        visibility: 'visible',
        disabled: false,
        children: [
          {
            id: 'threshold:warning:0:warning:3.2',
            markId: 'threshold:warning:0:warning:3.2',
            label: '≥ 3.20 m Warning',
            symbol: { type: 'rule', stroke: '#c00' },
            visibility: 'visible',
            disabled: false,
            children: [],
          },
          {
            id: 'threshold:warning:0:alarm:4.5',
            markId: 'threshold:warning:0:alarm:4.5',
            label: '≥ 4.50 m Alarm',
            symbol: { type: 'rule', stroke: '#900' },
            visibility: 'hidden',
            disabled: false,
            children: [],
          },
        ],
      },
    ]

    expect(getV5LegendTags(entries)).toMatchObject([
      {
        id: 'group:threshold%3Awarning%3AWater%2520levels',
        name: 'Water levels',
        level: 0,
        disabled: false,
      },
      {
        id: 'threshold:warning:0:warning:3.2',
        name: '≥ 3.20 m Warning',
        parentId: 'group:threshold%3Awarning%3AWater%2520levels',
        level: 1,
        disabled: false,
      },
      {
        id: 'threshold:warning:0:alarm:4.5',
        name: '≥ 4.50 m Alarm',
        parentId: 'group:threshold%3Awarning%3AWater%2520levels',
        level: 1,
        disabled: true,
      },
    ])
  })

  it('creates a group entry with independently toggleable threshold levels', () => {
    class Observer {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', Observer)
    vi.stubGlobal('IntersectionObserver', Observer)
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    )

    const thresholds: ThresholdLine[] = [
      {
        id: 'warning',
        x1: new Date(0),
        x2: new Date(1),
        value: 3.2,
        description: 'Warning',
        yAxisIndex: 0,
        color: '#c00',
        groupId: 'warning',
        groupName: 'Water levels',
      },
      {
        id: 'alarm',
        x1: new Date(0),
        x2: new Date(1),
        value: 4.5,
        description: 'Alarm',
        yAxisIndex: 0,
        color: '#900',
        groupId: 'warning',
        groupName: 'Water levels',
      },
    ]
    const config: ChartConfig = {
      id: 'threshold-legend',
      title: '',
      yAxis: [{ kind: 'value', position: 'left' }],
      series: [
        {
          id: 'level',
          dataResources: ['level'],
          name: 'Level',
          type: 'line',
          options: {
            x: { key: 'x', axisIndex: 0 },
            y: { key: 'y', axisIndex: 0 },
          },
          unit: 'm',
          style: { stroke: '#333' },
          thresholds,
          visibleInLegend: true,
          visibleInPlot: true,
          visibleInTable: false,
        },
      ],
    }
    const plotConfig = toPlotConfig(
      config,
      {},
      defaultChartSettings.timeSeriesChart,
    )
    const container = document.createElement('div')
    const plot = createPlot(container, plotConfig)

    try {
      const entries = plot.legend.entries.get()
      expect(entries).toHaveLength(1)
      expect(entries[0].children).toHaveLength(2)
      expect(getV5LegendTags(entries).map(({ name }) => name)).toEqual([
        'Water levels',
        '≥ 3.20 m Warning',
        '≥ 4.50 m Alarm',
      ])

      plot.legend.setVisible(entries[0].id, false)
      expect(plot.legend.entries.get()[0].visibility).toBe('hidden')
      expect(
        plot.legend.entries
          .get()[0]
          .children.map(({ visibility }) => visibility),
      ).toEqual(['hidden', 'hidden'])
    } finally {
      plot.destroy()
      vi.unstubAllGlobals()
    }
  })
})
