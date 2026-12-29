/*
 * The text colours on the filled colours of the Vuetify themes, the same as
 * the --ui-on-* tokens of src/styles/ui.css, so a Vuetify button next to one
 * of ours does not differ. Without them Vuetify picks white for most of them.
 * The fills are Vuetify's own. Goes away together with Vuetify.
 */
const WHITE = '#ffffff'
const BLACK = '#000000'

export const VUETIFY_THEMES = {
  light: {
    colors: {
      'on-primary': WHITE,
      'on-secondary': BLACK,
      'on-error': WHITE,
      'on-warning': BLACK,
      'on-success': BLACK,
      'on-info': BLACK,
    },
  },
  dark: {
    colors: {
      'on-primary': BLACK,
      'on-secondary': BLACK,
      'on-error': BLACK,
      'on-warning': BLACK,
      'on-success': BLACK,
      'on-info': BLACK,
    },
  },
}
