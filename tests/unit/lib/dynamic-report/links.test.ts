// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import {
  classifyHref,
  isPlainClick,
  resolveLinkNode,
} from '@/lib/dynamic-report/links'
import { sanitizeDynamicReport } from '@/lib/dynamic-report/sanitize'
import { findDynamicReportNodes } from '@/lib/dynamic-report/nodes'

const context = { topologyId: 'topo', nodeId: 'node1' }

describe('resolveLinkNode', () => {
  it('resolves a topology link', () => {
    expect(
      resolveLinkNode({ linkType: 'topology', linkNode: 'n2' }, context),
    ).toEqual({
      kind: 'route',
      to: {
        name: 'TopologyDisplay',
        params: { topologyId: 'topo', nodeId: 'n2' },
      },
    })
  })

  it('uses the current node for an ssd link without node', () => {
    expect(
      resolveLinkNode({ linkType: 'ssd', linkPanel: 'p1' }, context),
    ).toEqual({
      kind: 'route',
      to: {
        name: 'TopologySchematicStatusDisplay',
        params: { topologyId: 'topo', nodeId: 'node1', panelId: 'p1' },
      },
    })
  })

  it('resolves a time series link', () => {
    expect(
      resolveLinkNode(
        { linkType: 'timeseries', linkTimeSeriesIndex: 'a|b' },
        context,
      ),
    ).toEqual({ kind: 'timeseries', timeSeriesIndex: 'a|b' })
  })

  it('ignores links with missing attributes', () => {
    expect(resolveLinkNode({ linkType: 'topology' }, context)).toBeUndefined()
    expect(resolveLinkNode({}, context)).toBeUndefined()
  })
})

describe('classifyHref', () => {
  const origin = 'https://oc.example.com'
  it('classifies hrefs', () => {
    expect(classifyHref('/topology/a?x=1#h', origin)).toEqual({
      kind: 'internal',
      path: '/topology/a?x=1#h',
    })
    expect(classifyHref('https://www.deltares.nl', origin).kind).toBe(
      'external',
    )
    expect(classifyHref('mailto:a@b.c', origin).kind).toBe('other')
  })
})

describe('isPlainClick', () => {
  it('rejects modified and non-primary clicks', () => {
    const base = {
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      defaultPrevented: false,
    }
    expect(isPlainClick(base)).toBe(true)
    expect(isPlainClick({ ...base, ctrlKey: true })).toBe(false)
    expect(isPlainClick({ ...base, button: 1 })).toBe(false)
  })
})

describe('link nodes in a report', () => {
  it('keeps data-link attributes and does not turn links into input nodes', () => {
    const { fragment } = sanitizeDynamicReport(
      '<a data-input-type="link" data-link-type="topology" data-link-node="n2"><svg><circle r="1"></circle></svg></a>',
    )
    const container = document.createElement('div')
    container.appendChild(fragment)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(findDynamicReportNodes(container)).toEqual([])
    expect(warn).not.toHaveBeenCalled()
    const link = container.querySelector<HTMLElement>('a')!
    expect(link.dataset.linkNode).toBe('n2')
    expect(link.querySelector('circle')).not.toBeNull()
    warn.mockRestore()
  })
})
