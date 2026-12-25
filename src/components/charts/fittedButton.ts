export function getWidth(element: Element): number {
  return element.getBoundingClientRect().width
}

/**
 * The width of a button with its text, which is in `[data-fitted]`, also while
 * that text is hidden because it does not fit
 */
export function getFullButtonWidth(
  button: HTMLElement,
  isCompact: boolean,
): number {
  const text = button.querySelector<HTMLElement>('[data-fitted]')
  if (!isCompact || !text) return getWidth(button)
  const gap = Number.parseFloat(getComputedStyle(button).columnGap) || 0
  // scrollWidth is rounded, so take the most it can stand for
  return getWidth(button) + text.scrollWidth + 0.5 + gap
}
