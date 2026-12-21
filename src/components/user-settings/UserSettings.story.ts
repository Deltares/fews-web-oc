import { defineComponent, h, ref } from 'vue'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import type {
  UserSettingsItemBoolean,
  UserSettingsItemOneOf,
} from '@/stores/userSettings'
import UserSettings from './UserSettings.vue'
import UserSettingsBoolean from './UserSettingsBoolean.vue'
import UserSettingsFavorite from './UserSettingsFavorite.vue'
import UserSettingsMenu from './UserSettingsMenu.vue'
import UserSettingsOneOfMultiple from './UserSettingsOneOfMultiple.vue'

const theme: UserSettingsItemOneOf = {
  id: 'story.theme',
  type: 'oneOfMultiple',
  label: 'Theme',
  value: 'auto',
  favorite: true,
  group: 'UI',
  items: [
    { value: 'auto', title: 'Automatic', icon: 'mdi-theme-light-dark' },
    { value: 'light', title: 'Light', icon: 'mdi-weather-sunny' },
    { value: 'dark', title: 'Dark', icon: 'mdi-weather-night' },
  ],
}

const language: UserSettingsItemOneOf = {
  id: 'story.language',
  type: 'oneOfMultiple',
  label: 'Language',
  value: 'en',
  favorite: false,
  group: 'UI',
  items: [
    { value: 'en', title: 'English', abbreviation: 'EN' },
    { value: 'nl', title: 'Dutch', abbreviation: 'NL' },
  ],
}

const density: UserSettingsItemOneOf = {
  id: 'story.density',
  type: 'oneOfMultiple',
  label: 'Density',
  value: 'auto',
  favorite: false,
  group: 'UI',
  items: [
    { value: 'auto', title: 'Automatic', icon: 'mdi-devices' },
    { value: 'compact', title: 'Compact', icon: 'mdi-view-headline' },
    { value: 'comfortable', title: 'Comfortable' },
    { value: 'touch', title: 'Touch', icon: 'mdi-gesture-tap' },
  ],
}

const locale: UserSettingsItemOneOf = {
  id: 'story.locale',
  type: 'oneOfMultiple',
  label: 'Language',
  value: 'en',
  favorite: true,
  group: 'UI',
  items: [
    { value: 'en', title: 'English', abbreviation: 'EN' },
    { value: 'de', title: 'German', abbreviation: 'DE' },
    { value: 'nl', title: 'Dutch', abbreviation: 'NL' },
    { value: 'fr', title: 'French', abbreviation: 'FR' },
  ],
}

const names: UserSettingsItemBoolean = {
  id: 'story.names',
  type: 'boolean',
  label: 'Show location names',
  value: true,
  favorite: false,
  group: 'Map',
}

/** The controls of a setting, as in the settings menu and dialog */
export const Rows = defineComponent({
  props: frameProps,
  setup(props) {
    const themeValue = ref(theme.value)
    const languageValue = ref(language.value)
    const densityValue = ref(density.value)
    const namesValue = ref(names.value)
    const favorite = ref(false)
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'max-width: 360px' }, [
          h(UserSettingsOneOfMultiple, {
            setting: theme,
            modelValue: themeValue.value,
            'onUpdate:modelValue': (value: string) =>
              (themeValue.value = value),
          }),
          h(UserSettingsOneOfMultiple, {
            setting: language,
            modelValue: languageValue.value,
            'onUpdate:modelValue': (value: string) =>
              (languageValue.value = value),
          }),
          h(
            UserSettingsOneOfMultiple,
            {
              setting: density,
              modelValue: densityValue.value,
              'onUpdate:modelValue': (value: string) =>
                (densityValue.value = value),
              inline: true,
            },
            {
              append: () =>
                h(UserSettingsFavorite, {
                  label: density.label,
                  modelValue: favorite.value,
                  'onUpdate:modelValue': (value: boolean) =>
                    (favorite.value = value),
                }),
            },
          ),
          h(UserSettingsBoolean, {
            setting: names,
            modelValue: namesValue.value,
            'onUpdate:modelValue': (value: boolean) =>
              (namesValue.value = value),
          }),
        ]),
        h(
          'output',
          { 'data-testid': 'values' },
          [
            themeValue.value,
            languageValue.value,
            densityValue.value,
            String(namesValue.value),
            String(favorite.value),
          ].join(','),
        ),
      ])
  },
})

/** Settings with four or more options in the quick settings: a labelled select */
export const QuickSelect = defineComponent({
  props: frameProps,
  setup(props) {
    const densityValue = ref(density.value)
    const localeValue = ref(locale.value)
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'max-width: 288px' }, [
          h(UserSettingsOneOfMultiple, {
            setting: density,
            modelValue: densityValue.value,
            'onUpdate:modelValue': (value: string) =>
              (densityValue.value = value),
          }),
          h(UserSettingsOneOfMultiple, {
            setting: locale,
            modelValue: localeValue.value,
            'onUpdate:modelValue': (value: string) =>
              (localeValue.value = value),
          }),
        ]),
        h(
          'output',
          { 'data-testid': 'values' },
          [densityValue.value, localeValue.value].join(','),
        ),
      ])
  },
})

/** All settings, grouped, as in the settings dialog */
export const Settings = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'max-width: 600px' }, [h(UserSettings)]),
      ])
  },
})

export const Menu = defineComponent({
  props: frameProps,
  setup(props) {
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: 'display: flex; justify-content: flex-end' }, [
          h(UserSettingsMenu),
        ]),
      ])
  },
})

export const Matrix = matrixOf(Rows, QuickSelect, Menu)
