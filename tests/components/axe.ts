import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

type Violations = Awaited<ReturnType<AxeBuilder['analyze']>>['violations']
type Violation = Violations[number]
type Node = Violation['nodes'][number]

/**
 * Text that is below 4.5:1: coloured text on a surface in the Vuetify themes'
 * colours (see docs/adr/0001-ui-component-library.md); changing it is a design
 * decision. Text on filled controls has enough contrast. Each entry is
 * `foreground on background`, as axe reports them.
 */
const knownContrastIssues = new Set<string>([
  // white on the pink of the chip stories
  '#ffffff on #e91e63',
  // primary text of an open or selected item in the dark theme (4.38:1)
  '#2196f3 on #212f3a',
  // error text in the dark theme (4.47:1)
  '#cf6679 on #212121',
])

function isKnownIssue(rule: string, node: Node) {
  if (rule === 'color-contrast') {
    const data = node.any[0]?.data as
      | { fgColor?: string; bgColor?: string }
      | undefined
    return knownContrastIssues.has(`${data?.fgColor} on ${data?.bgColor}`)
  }
  // An expanded tree item holds the items of its group, so its text is more
  // than its name, which is only its own label (WAI-ARIA APG tree pattern).
  if (rule === 'label-content-name-mismatch') {
    return /role="treeitem"[^>]*aria-expanded="true"/.test(node.html)
  }
  return false
}

/**
 * Runs axe on the elements that match `include`, with the WCAG 2.2 A and AA
 * rules, and returns the violations that are not known issues. Open overlays
 * are in the top layer but stay in the DOM of their activator, so they are
 * checked with it.
 *
 * `target-size` is off: small controls get their 44px touch target from a
 * `::before` (see `touchTargetClasses`), which axe does not measure. The
 * sizes per density are checked in the Density and Ui*.spec.ts files of ./ui.
 */
export async function analyze(page: Page, include = '#root') {
  // Overlays fade and scale in; colours halfway are not the real ones
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          a.playState !== 'running' ||
          a.effect?.getTiming().iterations === Infinity,
      ),
  )
  const results = await new AxeBuilder({ page })
    .include(include)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .disableRules(['target-size'])
    .analyze()
  return results.violations
    .map((v) => ({
      ...v,
      nodes: v.nodes.filter((n) => !isKnownIssue(v.id, n)),
    }))
    .filter((v) => v.nodes.length > 0)
}

/** A readable summary of the violations, for the message of a failed test */
export function formatViolations(violations: Violations) {
  return violations
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help}\n` +
        v.nodes
          .slice(0, 5)
          .map(
            (n) =>
              `  ${n.target.join(' ')}\n    ${n.failureSummary?.replace(/\n/g, '\n    ')}`,
          )
          .join('\n'),
    )
    .join('\n\n')
}

/** Fails with a readable message when axe finds a violation */
export async function expectNoViolations(page: Page, include = '#root') {
  const violations = await analyze(page, include)
  if (violations.length) throw new Error(formatViolations(violations))
}
