# @deltares/fews-web-oc-ui

The UI components of the [Delft-FEWS Web OC](https://github.com/Deltares/fews-web-oc), for micro frontends in the Web OC and for other Vue 3 apps. No Vuetify, no Tailwind setup and no router or i18n plugin needed.

> **Alpha.** Exports and props can change in any version. Pin the exact version.

## Install

```sh
npm install --save-exact @deltares/fews-web-oc-ui@alpha
# Optional: the icons (`mdi-*`)
npm install @mdi/font
```

`vue` 3.5 or later is a peer dependency. The package is ESM only, with type declarations.

## Use

```ts
// main.ts
import { createApp } from 'vue'
import { configureUi } from '@deltares/fews-web-oc-ui'
import '@mdi/font/css/materialdesignicons.css'
import '@deltares/fews-web-oc-ui/style.css'
import App from './App.vue'

document.documentElement.dataset.theme = 'light' // or 'dark'
configureUi({ locale: 'en' })

createApp(App).mount('#app')
```

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { UiButton, UiSelect } from '@deltares/fews-web-oc-ui'

const region = ref(null)
const regions = [
  { value: 'north', label: 'North' },
  { value: 'south', label: 'South' },
]
</script>

<template>
  <UiSelect v-model="region" label="Region" :items="regions" />
  <UiButton variant="filled" @click="region = null">Reset</UiButton>
</template>
```

What there is to import is in [`src/index.ts`](https://github.com/Deltares/fews-web-oc/blob/main/packages/ui/src/index.ts). [`fixture/src/Demo.vue`](https://github.com/Deltares/fews-web-oc/blob/main/packages/ui/fixture/src/Demo.vue) is a working example with a table, a dialog and a vertical slider.

- **Tables.** `UiTable` shows a [TanStack Table](https://tanstack.com/table) instance. `useTable`, `createColumnHelper` and `sortableTableFeatures` are exported here: import them from this package, so there is one copy.
- **Toasts.** `toast()` shows in a `<UiToastRegion />`, which your app must have once.
- **Router.** `to` on list items, tree items and menus uses `vue-router` when your app has it installed. The package does not depend on it.
- **Icons.** `UiIcon` and `icon` props take the names of the MDI webfont. Without `@mdi/font` they are empty, also those the components show themselves, such as the clear button.

## Theme

Set these attributes on `<html>`, or on an element for a part of the page:

| Attribute        | Values                                       | Default   |
| ---------------- | -------------------------------------------- | --------- |
| `data-theme`     | `light`, `dark`                              | `light`   |
| `data-density`   | `compact`, `comfortable`, `touch`            | `compact`, `touch` for a finger |
| `data-shape`     | `rounded`, `square`, `pill`                  | `rounded` |

`UiThemeProvider` does the same for its content. Also set `color-scheme` in your CSS, so scroll bars and native controls follow.

Style your own elements with the tokens. They follow the theme, the density and, in the Web OC, the branding of the organisation:

| Tokens                                                                     | For                                    |
| -------------------------------------------------------------------------- | -------------------------------------- |
| `--ui-background`, `--ui-surface`, `--ui-surface-raised`, `--ui-surface-light` | page, panels, overlays, toolbars   |
| `--ui-on-surface`, `--ui-muted`, `--ui-disabled`                           | text                                   |
| `--ui-border`, `--ui-hover`, `--ui-active`, `--ui-active-text`, `--ui-ring` | lines and states                      |
| `--ui-brand`, `--ui-brand-contrast`                                        | the brand colour and the text on it    |
| `--ui-primary`, `--ui-secondary`, `--ui-error`, `--ui-warning`, `--ui-success`, `--ui-info` | colours, each with `--ui-on-*` for the text on it |
| `--ui-shadow-raised`, `--ui-shadow`, `--ui-shadow-dialog`                  | `box-shadow` of cards, menus, dialogs  |
| `--ui-radius-control`, `--ui-radius-container`                             | `border-radius`                        |
| `--ui-control-height`, `--ui-item-height`, `--ui-font-size`, `--ui-icon-size` | sizes per density                   |

These names are public. Other `--ui-*` variables can change without notice. The tokens are complete CSS values: write `color: var(--ui-primary)`, not `rgb(var(…))`, and `color-mix(in srgb, var(--ui-primary) 20%, transparent)` for a tint.

To use your own brand colour in a standalone app:

```css
:root,
[data-theme] {
  --ui-brand: #0b6e4f;
  --ui-brand-contrast: #ffffff;
}
```

The style sheet has no reset or styles for elements that are not from this package. All of it is in the cascade layer `fews-web-oc-ui` (and ui-sdk's own `ui-sdk`), so your unlayered CSS wins.

## Language, time zone and icons

The components have English and German texts of their own. `configureUi` connects them to your app; every option is optional and takes a ref or getter where the value can change:

```ts
configureUi({
  // Texts, dates and numbers; default: `lang` of <html>, then the browser
  locale: i18n.global.locale,
  // Your text for a key, or undefined for the default
  translate: (key, params) =>
    i18n.global.te(key) ? i18n.global.t(key, params ?? {}) : undefined,
  // Default texts for more languages
  messages: { nl: { 'common.clear': 'Wissen' } },
  // Of the date and time pickers; default: the browser
  timeZone: 'UTC',
  // Today in the calendars; default: the clock of the computer
  now: () => fewsTime(),
})
```

## In a micro frontend

Share the package and Vue as singletons, so your components use the copy of the Web OC:

```ts
federation({
  name: 'my-micro-frontend',
  filename: 'remoteEntry.js',
  manifest: true,
  exposes: { './my-panel': './src/MyPanel.vue' },
  shared: {
    vue: { singleton: true },
    '@deltares/fews-web-oc-ui': { singleton: true },
  },
})
```

Your components then follow the theme, density, branding, language, display time zone and FEWS time of the Web OC.

- **Do not call `configureUi`** in an exposed component, only in the `main.ts` of your standalone page: the configuration is shared, so the call would change the Web OC.
- **Import `style.css` only in `main.ts`** as well. The Web OC has the styles. Importing it in an exposed component does no harm, but is an extra download.
- **Do not share** `@ui-sdk/vue`, `@tanstack/vue-table` or `luxon` for this package; they come with it.
- **Versions.** The Web OC provides the version in its [`packages/ui/package.json`](https://github.com/Deltares/fews-web-oc/blob/main/packages/ui/package.json). With an incompatible version, Module Federation gives a warning in the console.
- **Toasts.** The Web OC has a `UiToastRegion` and the list of toasts is shared, so `toast()` in your component shows there. Do not put a region in an exposed component: each message would appear twice. Your standalone page needs one of its own. A Web OC from before its region shows nothing. For messages of the Web OC itself, use `useHostNotifications` from `@deltares/fews-web-oc-composables`.
- **Content Security Policy.** The Web OC must allow your origin in `style-src` for your own style sheets, next to `script-src` and `connect-src`. Load your styles from a style sheet: the policy can block `<style>` elements that are added at runtime.

## Licence

[AGPL-3.0-only](https://github.com/Deltares/fews-web-oc/blob/main/LICENSE), as the Web OC.

---

## For maintainers

The source is `src/components/ui` in the Web OC; this folder has only the public entry, the build and the tests.

### Add an export

Add one line to `src/index.ts`. The build fails when the component reaches code of the app (stores, router, Vuetify, `vue-i18n`, …) and names the import; read what it needs from `src/components/ui/config` instead.

### Build and test

From the root of the repository:

```sh
npm run build:ui                                   # dist, with types and licence
npm run test:install -w @deltares/fews-web-oc-ui   # packs, installs and builds fixture/
npm run build                                      # the Web OC, for the next step
npm test -w @deltares/fews-web-oc-ui               # fixture on its own and in the Web OC
```

`.npmrc` turns off npm scripts, so nothing builds by itself before `npm pack` or `npm publish`.

### Publishing

Nothing publishes by itself. Set up once:

1. Decide that AGPL-3.0-only is the intended licence for a package that others build their micro frontends with.
2. Publish the first version by hand, as a member of the `@deltares` organisation on npm with the right to create packages: npm accepts a trusted publisher only for a package that exists. Run the build and tests above, then `npm publish -w @deltares/fews-web-oc-ui`.
3. On npmjs.com, in the settings of the package, add a trusted publisher: GitHub Actions, `Deltares/fews-web-oc`, workflow `ui-package-publish.yml`, environment `npm`.
4. In the settings of the GitHub repository, create the environment `npm` with required reviewers.

For each version after that:

1. Change `version` in `packages/ui/package.json`, run `npm install --package-lock-only`, and merge.
2. Run the workflow **Publish UI package**: first as it is, a dry run, then with `publish` ticked.

Versions get the npm tag `alpha` (`publishConfig` in `package.json`); change it for a stable release.
