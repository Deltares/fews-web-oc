import { readonly, ref } from 'vue'

const active = ref(false)

function onKeydown(event: KeyboardEvent) {
  // Modifiers alone can start a shortcut; the shortcut itself ends the hints.
  if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return
  if (event.key === 'Escape') event.preventDefault()
  hideShortcutHints()
}

function onPointerdown() {
  hideShortcutHints()
}

/**
 * Shows the shortcut badges on the page (`ShortcutBadge`) until a key other
 * than a modifier is pressed, or the pointer goes down. A shortcut still runs
 * when its keys end the hints.
 */
export function showShortcutHints(): void {
  if (active.value) return
  active.value = true
  document.addEventListener('keydown', onKeydown, true)
  document.addEventListener('pointerdown', onPointerdown, true)
}

export function hideShortcutHints(): void {
  if (!active.value) return
  active.value = false
  document.removeEventListener('keydown', onKeydown, true)
  document.removeEventListener('pointerdown', onPointerdown, true)
}

/** Whether the shortcut badges are shown on the page */
export const shortcutHintsActive = readonly(active)
