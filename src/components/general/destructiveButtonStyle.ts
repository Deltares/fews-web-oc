/**
 * The filled button in the error colours. Hover darkens the fill under the
 * text, as in a filled alert: brightness would take contrast from white text.
 */
export const destructiveButtonStyle = {
  '--ui-button-filled-bg': 'var(--ui-error)',
  '--ui-button-filled-hover-bg': 'color-mix(in srgb, #000 6%, var(--ui-error))',
  '--ui-button-filled-hover-brightness': '100%',
  '--ui-button-filled-text': 'var(--ui-on-error)',
}
