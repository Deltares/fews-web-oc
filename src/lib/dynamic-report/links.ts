import type { RouteLocationRaw } from 'vue-router'

export const DYNAMIC_REPORT_LINK_SELECTOR = 'a[href], [data-input-type="link"]'

export type DynamicReportLinkAction =
  | { kind: 'route'; to: RouteLocationRaw }
  | { kind: 'timeseries'; timeSeriesIndex: string }

export interface DynamicReportLinkContext {
  topologyId?: string
  nodeId?: string
}

/**
 * Resolve a declarative link node.
 *
 * <a data-input-type="link" data-link-type="topology" data-link-node="id">
 * <a data-input-type="link" data-link-type="ssd" data-link-panel="id"
 *    data-link-node="optional id">
 * <a data-input-type="link" data-link-type="timeseries"
 *    data-link-time-series-index="id">
 *
 * Returns undefined when the type or its required attribute is missing.
 */
export function resolveLinkNode(
  dataset: DOMStringMap,
  context: DynamicReportLinkContext,
): DynamicReportLinkAction | undefined {
  const { linkType, linkNode, linkPanel, linkTimeSeriesIndex } = dataset
  const params = { topologyId: context.topologyId }
  switch (linkType) {
    case 'timeseries':
      return linkTimeSeriesIndex
        ? { kind: 'timeseries', timeSeriesIndex: linkTimeSeriesIndex }
        : undefined
    case 'topology':
      return linkNode
        ? {
            kind: 'route',
            to: {
              name: 'TopologyDisplay',
              params: { ...params, nodeId: linkNode },
            },
          }
        : undefined
    case 'ssd': {
      const nodeId = linkNode || context.nodeId
      return linkPanel && nodeId
        ? {
            kind: 'route',
            to: {
              name: 'TopologySchematicStatusDisplay',
              params: { ...params, nodeId, panelId: linkPanel },
            },
          }
        : undefined
    }
    default:
      return undefined
  }
}

/** Plain left clicks only, so open in new tab and similar keep working. */
export function isPlainClick(
  event: Pick<
    MouseEvent,
    | 'button'
    | 'metaKey'
    | 'ctrlKey'
    | 'shiftKey'
    | 'altKey'
    | 'defaultPrevented'
  >,
): boolean {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  )
}

/**
 * Classify the href of an anchor: a same-origin path is handled by the
 * router, anything else is external and opens in a new tab.
 */
export function classifyHref(
  href: string,
  origin: string,
  base: string = origin,
):
  | { kind: 'internal'; path: string }
  | { kind: 'external'; url: string }
  | { kind: 'other' } {
  let url: URL
  try {
    url = new URL(href, base)
  } catch {
    return { kind: 'other' }
  }
  if (url.protocol === 'http:' || url.protocol === 'https:') {
    return url.origin === origin
      ? { kind: 'internal', path: url.pathname + url.search + url.hash }
      : { kind: 'external', url: url.href }
  }
  return { kind: 'other' }
}
