import {
  computed,
  inject,
  provide,
  toValue,
  type InjectionKey,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'

type PlaceTheme = 'light' | 'dark'

const PLACE_THEME: InjectionKey<Readonly<Ref<PlaceTheme | undefined>>> =
  Symbol('placeTheme')

/**
 * The theme of the nearest `UiThemeProvider` with a theme, as around the controls
 * of a map; undefined where the theme is that of the page.
 */
export const usePlaceTheme = () => inject(PLACE_THEME, undefined)

/** For the components inside this one; without a theme that of around it */
export function providePlaceTheme(
  theme: MaybeRefOrGetter<PlaceTheme | undefined>,
): void {
  const around = usePlaceTheme()
  provide(
    PLACE_THEME,
    computed(() => toValue(theme) ?? around?.value),
  )
}
