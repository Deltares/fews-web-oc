
# Developer documentation

This project is created using the Vite project template for Vue 3 and TypeScript in Vite. The template uses Vue 3 `<script setup>` SFCs, check out the [script setup docs](https://v3.vuejs.org/api/sfc-script-setup.html#sfc-script-setup) to learn more.

## Recommended IDE Setup

- [VS Code](https://code.visualstudio.com/) + [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur) + [TypeScript Vue Plugin (Volar)](https://marketplace.visualstudio.com/items?itemName=Vue.vscode-typescript-vue-plugin).

## Toolchain

[Vite+](https://viteplus.dev) (the npm package `vite-plus`) brings Vite,
Vitest, Oxlint and Oxfmt in one version. Use the npm scripts, or its command
`vp` from the project: `npx vp build`, `npx vp test`, not `npx vite` or
`npx vitest`. A global `vp` is not needed. Use Node 22.18+, 24.11+ or 26+.

| Task                      | Command                                                |
| ------------------------- | ------------------------------------------------------ |
| Dev server                | `npm run dev`                                          |
| Unit tests, one file      | `npm run test:unit -- src/lib/date/index.test.ts`      |
| Unit tests in watch mode  | `npm run test:dev`                                     |
| Check format and lint     | `npm run lint`                                         |
| Only the `.vue` files     | `npm run lint:vue`                                     |
| Oxlint, fix what it can   | `npm run lint:oxlint -- --fix`, only `.ts` files       |
| Format with Oxfmt         | `npm run format`                                       |

- Import from `vite-plus` instead of `vite` and `vitest/config`, and from
  `vite-plus/test` instead of `vitest`.
- Oxfmt formats the code, with the settings in `lint/format.ts`. `npm run
  prettier` only checks the format; the name is from before.
- Vite runs one `dev`, one `build` and one `preview` at a time for each checkout,
  configuration and mode. A second one stops with a message; add
  `-- --bypass-lock` if you need both.
- The rules of Oxlint are in `lint/`. Oxlint reads the `<script>` of a `.vue`
  file, not its `<template>`. So `npm run lint:vue` gives it the template as
  script, for the same rules. The editor does not show the problems in a
  template: run `npm run lint`.
- To allow something in a template, put a comment before the tag. It is about the
  next line or, if the tag has more lines, about the whole opening tag:
  `<!-- oxlint-disable-next-line weboc/no-computer-clock -- why -->`. In an
  expression, `// oxlint-disable-next-line` works too.
- In the script of a `.vue` file, write `<T,>(a: T) => a` and `a as B`, not
  `<T>(a: T) => a` and `<B>a`: `lint:vue` reads those as JSX and fails.
- On a branch from before Vite+, change `eslint-disable-next-line
  no-restricted-syntax` to `oxlint-disable-next-line weboc/no-computer-clock`.
- To update, set the version of `vite-plus` in `package.json`, and those of
  `vite` (twice) and `vitest` to what `npx vp toolchain` shows. Then run
  `npm install --ignore-scripts`. `npm audit` does not see Vite, because it is
  installed under another name: compare the Vite version of `npx vp toolchain`
  with its [advisories](https://github.com/vitejs/vite/security/advisories).

In VS Code, install the recommended extensions: Oxc
(`oxc.oxc-vscode`) replaces ESLint and Prettier. Disable those two for this
workspace and choose Oxc as the formatter. In WebStorm, install the Oxc plugin
and turn off ESLint and Prettier.

## Type Support For `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [TypeScript Vue Plugin (Volar)](https://marketplace.visualstudio.com/items?itemName=Vue.vscode-typescript-vue-plugin) to make the TypeScript language service aware of `.vue` types.

If the standalone TypeScript plugin doesn't feel fast enough to you, Volar has also implemented a [Take Over Mode](https://github.com/johnsoncodehk/volar/discussions/471#discussioncomment-1361669) that is more performant. You can enable it by the following steps:

1. Disable the built-in TypeScript Extension
   1. Run `Extensions: Show Built-in Extensions` from VSCode's command palette
   2. Find `TypeScript and JavaScript Language Features`, right click and select `Disable (Workspace)`
2. Reload the VSCode window by running `Developer: Reload Window` from the command palette.



## CSS overrides

Vuetify declares its component, override, utility, and final cascade layers.
WebOC component styles are unlayered, so normal declarations in those styles
override Vuetify without `!important` or additional selector specificity.
The shared focus outline in `public/vuetify-overrule.css` is unlayered and uses
`:not(#focus-outline)` to get ID-level specificity, so it wins over class-based
`outline` rules in components and third-party CSS without `!important`. A
component that replaces the focus treatment, such as the log editor, must add the
same `:not(#focus-outline)` to its selector. Preserve visible keyboard focus
when doing so.

MapLibre and the schematic status display also include unlayered styles.
Keep overrides scoped to their owning component and use a selector specific
enough to win regardless of stylesheet load order.

Honor `prefers-reduced-motion: reduce` for decorative animation. The system-time
status remains visible without blinking or sync pulses, and the startup error
page disables its entrance animation and retry-button movement.

## Search data

The search context stores its item tree in a `shallowRef`. Replace locations
and routes through `setLocations` and `setTopologyNodes` rather than mutating
nested search items. These setters cache lowercase labels and IDs for each
item; the search dialog normalizes the query once and uses the cached text
for matching. Original labels and IDs remain unchanged for highlighting and
navigation.

Location-tree construction tracks included IDs as items are created instead
of collecting and copying descendant-ID arrays afterward. Missing-parent
locations become orphan roots; their descendants stay nested and are not
duplicated as extra roots, even when they precede their parents in the input.
Normal roots remain first, with input ordering preserved among roots and siblings.

For each query, `matchSearchTree` computes each node's own and descendant
matches in one traversal, together with the default expanded ancestors.
The dialog reuses those results when flattening visible rows; expanding or
collapsing a branch does not rerun text matching. A matching parent still
includes all children when expanded.

The dialog height is applied to Vuetify's overlay content via the `height`
prop. Its virtual list is the only scroll container and fills the remaining
card space with a zero flex basis, keeping the rendered row count bounded
by the viewport. Keyboard navigation uses the virtual list's `scrollToIndex`
API rather than scrolling a wrapper.

## Build variants

The default commands (`npm run dev`, `npm run build`, and `npm run preview`)
produce the Module Federation host build. WebOC acts as the host that loads
microfrontend remotes, not as a remote itself.

The startup splash shows `Micro Frontends` with the `mdi-puzzle-check` icon for
the Module Federation host build. The About page shows the microfrontend remotes
overview whenever the build supports microfrontends, even without configured
remotes. The build without Module Federation hides both. This identifies the compiled capability,
regardless of whether a federation manifest is configured or remotes are loaded
at runtime.

For the build without Module Federation (using `standalone` as command shorthand):

```sh
npm run dev:standalone
npm run build:standalone
npm run preview:standalone
```

The build without Module Federation writes to `dist-standalone`, leaving the host output
in `dist` untouched. It uses a separate Vite configuration that does not import
or install the federation plugin. A build guard rejects federation package
imports and generated federation modules, including transitive imports.
Federation dependencies remain installed for the host build.

Both variants share the same Vue, Vuetify, proxy, CSP, entry point, and dependency
optimization settings. Vite arguments can be passed through as usual:

```sh
npm run build:standalone -- --base=/weboc/ --mode e2e
```

The build without Module Federation never fetches a federation manifest, registers remotes, or
requests microfrontend configuration. If `VITE_FEWS_WEBOC_MF_MANIFEST_URL` is
configured, startup logs a warning and ignores it. Microfrontend-only topology
nodes, display tabs, and remote status panels are hidden; opening a microfrontend
display URL shows an explicit unsupported-feature error. Other displays and
authentication remain available.

Application code imports `@weboc/module-federation`, which Vite resolves to the
appropriate adapter. Keep all federation package imports in the host
adapter or the default Vite configuration, not shared application code.
The component-test configuration uses the standalone adapter.

Targeted adapter and exclusion tests:

```sh
npm run test:unit -- tests/unit/lib/moduleFederation.standalone.test.ts tests/unit/lib/moduleFederation.federated.test.ts tests/unit/lib/moduleFederation.build.test.ts
npm run test:unit -- --config vite.config.standalone.ts tests/unit/lib/moduleFederation.standalone.test.ts tests/unit/lib/moduleFederation.build.test.ts
```

The host adapter test intentionally imports the federation runtime and
therefore runs only with the default configuration, not the standalone guard.

### Release artifacts

Publishing a GitHub release builds both variants for both deployment paths:

| Release asset                                     | Base path | Module Federation |
| ------------------------------------------------- | --------- | ----------------- |
| `deltares-fews-weboc-<tag>.zip`                     | `/`       | Enabled           |
| `deltares-fews-weboc-weboc-<tag>.zip`               | `/weboc/` | Enabled           |
| `deltares-fews-weboc-standalone-<tag>.zip`           | `/`       | Disabled          |
| `deltares-fews-weboc-weboc-standalone-<tag>.zip`     | `/weboc/` | Disabled          |

Archive names include the `deltares` prefix, package name, and published release
tag, for example `deltares-fews-weboc-v1.5.1.zip`. The `weboc` suffix identifies
the `/weboc/` base path.

Each archive contains a `dist/` directory for consistent deployment across
variants. The release workflow overrides the standalone output directory only
for packaging; local standalone builds still write to `dist-standalone`.
The `standalone` filename suffix denotes the build without Module Federation.
Archives are uploaded as workflow artifacts using `actions/upload-artifact`
and attached to the published release using `gh release upload`.
Rerunning the workflow replaces release assets with matching names.

## E2E testing

For end-to-end testing we use [Playwright](https://playwright.dev/).

To run end-to-end tests, you have two options:

**Option 1: Build and test with preview server (default)**

```
npm run build:e2e
npm run test:e2e
```

`npm run test:e2e` will automatically start a preview server, or reuse an existing preview or dev server if one is already running.

**Option 2: Use the dev server**

```
npm run dev:e2e
npm run test:e2e
```

If the dev server is running, `npm run test:e2e` will reuse it automatically.

Use one of these `e2e`-mode commands rather than a regular dev or preview server. The location zoom test uses a test-only hook to inspect the map's canvas-backed location source.

> [!WARNING]
> The dev server might time out for certain tests.

## Creating a release

Before creating a release make sure that all changes are merged to the main branch.

1. Update the version number to X.Y.Z

npm:
```
git checkout main
git pull
npm version X.Y.Z
```
The last command updates the version in `package.json` and `package-lock.json` and creates a git tag `vX.Y.Z`

lerna:
```
git checkout main
git pull
lerna version prerelease
    or
lerna version release
```
The last command updates all packages with the version in `package.json` and `package-lock.json` and creates a git tag `vX.Y.Z`

2. Push the changes to GitHub

```
git push
git push origin vX.Y.Z
```

3. Create a release on GitHub

Creating a release on GitHub is a manual step. For more information see: https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository
Create the release from the existing tag we just created. For the title of the release use `vX.Y.Z`. Use the `Generate releasenotes` button to list all pull request that are included in this release. When the release is created the Github workflow '.github/workflows/npm-publish' will run automatically to deploy the new version to https://www.npmjs.com/package/@deltares/fews-....
