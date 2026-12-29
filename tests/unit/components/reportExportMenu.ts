import { expect, vi } from 'vite-plus/test'

// jsdom has none, and a menu scrolls to its first item
HTMLElement.prototype.scrollIntoView ??= vi.fn()

/** The dots button of the export menu, by the text of `dynamicReport.export` */
export function findExportButton(label: string) {
  return [...document.querySelectorAll('button')].find(
    (button) => button.getAttribute('aria-label') === label,
  )
}

/** Opens the export menu of a dynamic report and returns its items by text */
export async function openExportMenu(label: string) {
  findExportButton(label)!.click()
  const getItems = () => [
    ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
  ]
  await vi.waitFor(() => expect(getItems()).not.toHaveLength(0))
  return new Map(getItems().map((item) => [item.textContent?.trim(), item]))
}
