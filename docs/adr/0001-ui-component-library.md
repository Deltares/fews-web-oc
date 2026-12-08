# ADR 0001: UI component library for the Vuetify replacement

- Status: Proposed
- Date: 2026-12-07
- Issue: [#2413](https://github.com/Deltares/fews-web-oc/issues/2413), part of epic [#2411](https://github.com/Deltares/fews-web-oc/issues/2411)
- Branch: `next`

ADRs live in `docs/adr/`, numbered `NNNN-title.md`. This is the first one.

## Context

WebOC is a Vue 3 + Vite + TypeScript app built on Vuetify 4. We want to move to
our own component library on top of [ui-sdk.dev](https://ui-sdk.dev) and
Tailwind CSS, to get:

- a more compact UI for desktop users with a mouse,
- a touch-friendly UI for a mobile app,
- light and dark themes,
- more branding options for each organisation.

Vuetify is used heavily: about 70 distinct `v-*` components in 161 files under
`src/`. The most used are `v-btn` (193), `v-icon` (142), `v-list-item` (107),
`v-tooltip` (51), `v-spacer` (48), `v-list` (42), `v-chip` (40), `v-menu` (39),
`v-card` (39), `v-divider` (36), `v-text-field` (24) and `v-select` (18).
Complex ones include `v-data-table(-virtual)`, `v-virtual-scroll`,
`v-treeview`, `v-date-input`, `v-date-picker`, `v-autocomplete`,
`v-navigation-drawer` and `v-dialog`.

### What ui-sdk.dev is (verified 2026-12-07)

Verified against the source (github.com/vercel-labs/ui), the npm registry and
the docs that ship in the package (`node_modules/@ui-sdk/vue/docs`).

| Question            | Finding                                                                                                                                                                                                                                                                          |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Packages            | `@ui-sdk/vue` (components) with peer `@ui-sdk/core` (behaviors). Vue >= 3.5. Optional Nuxt module. Adapters also exist for React, Svelte, Solid, Angular and Web Components.                                                                                                     |
| Install             | `npm install @ui-sdk/vue @ui-sdk/core`, then import per entry, e.g. `import { Menu } from '@ui-sdk/vue/menu'`. No plugin or provider.                                                                                                                                            |
| Maturity            | **Beta.** `0.1.0-beta.24` (2026-12-03). First npm publish 2026-11-12; repo created 2026-10-26. Published under the [Vercel public beta terms](https://vercel.com/docs/release-phases/public-beta-agreement): "APIs, documentation, and behavior may change before general availability". |
| Release cadence     | 20 beta releases in ~3 weeks (often daily), managed with changesets. `CHANGELOG.md` per package. Most recent entries are additive (new props/parts) plus fixes.                                                                                                                 |
| Licence             | Apache-2.0 (repo `LICENSE` and both `package.json` files).                                                                                                                                                                                                                      |
| Bundle size         | The repo enforces gzip budgets per entry (`size-budget.json`): Vue `button` 9.8 kB, `menu` 43.2 kB, `select` 49.7 kB, `dialog` 31.9 kB, `tooltip` ~29 kB, `combobox` 52.9 kB; much of it is shared core. Our measurement (rolldown, minified, Vue external, **all** exports of the entry): button+menu+select together 243.8 kB min / **82.6 kB gzip**. Entries are tree-shakable (`sideEffects: false`). |
| Styling model       | **Unstyled (headless).** Parts render with `data-slot` and state attributes (`data-open`, `data-highlighted`, `data-selected`, `data-disabled`, `data-pending`, …) and CSS variables (`--anchor-width`, `--available-height`, `--transform-origin`). Style with any CSS; docs use Tailwind. Optional starter stylesheet `@ui-sdk/core/web.css`. |
| Required CSS        | A small `ui-sdk` cascade layer (`@ui-sdk/core/layer.css` + CSS injected at runtime, with CSP nonce support).                                                                                                                                                                     |
| Theming / dark mode | No theme system: theming is our CSS. Core offers `createColorScheme` (light/dark/system preference, persisted) and `createPointerKind` (finger vs mouse).                                                                                                                         |
| Popups              | Render in place and use the browser top layer (`popover`), so they inherit CSS variables from where they are used. `container` can move them. **Caveat:** without top-layer/popover support (e.g. Safari 16, Firefox 124) `portalTarget()` teleports them to `document.body`, where they lose theme and density tokens set on an ancestor.                                                                                                                                    |
| Accessibility       | Follows WAI-ARIA APG patterns: roles, names, states, keyboard (arrows, Home/End, typeahead), focus trap and return for modal dialogs/drawers, Escape dismissal, RTL. Every component page has an Accessibility + "Tested Behavior" section. `@ui-sdk/core/testing` checks a rendered widget against its pattern. |
| Mobile              | `bindViewport` (on-screen keyboard, safe areas), drawers with snap points/swipe, long-press context menus, touch tooltips.                                                                                                                                                       |

**Correction to the issue text.** #2413 lists button, menu, dialog, tooltip,
select, combobox/autocomplete, date input and navigation drawer as "not
prebuilt". That is no longer true: `@ui-sdk/vue` exports headless components
for all of them (`button`, `menu` incl. submenus and context menus, `dialog`,
`alert-dialog`, `tooltip`, `select`, `combobox`, `autocomplete`, `date-input`,
`date-picker` (incl. ranges), `time-input`, `drawer`, `tree`, `listbox`,
`popover`, `toast`, …: 55 component pages). What is **not** prebuilt is a data
table/grid and a generic virtual list; for those core has behaviors
(`createGridFocus`, `createCellRange`, `createInlineEdit`,
`createVirtualizer`, `createListbox`, `createRovingFocus`, `createSelection`,
`createTypeahead`, `createPopup`).

### Not verified

- Screen reader behaviour of the prototypes was not tested with real assistive
  technology (NVDA/VoiceOver); only ARIA attributes and keyboard behaviour were
  checked in Playwright.
- No long-term support or GA date is published. Who maintains it (Vercel Labs,
  npm maintainer `shadcn`) is known; a maintenance commitment is not.
- Browser support matrix was not checked. Top-layer popovers need recent
  browsers (Baseline 2024).
- Whether the `date-input`/`time-input` segments fit our time-zone handling
  (FEWS system time zone vs browser): its values are plain local ISO strings
  without zone, which we would convert with Luxon ourselves.

## Options considered

1. **ui-sdk.dev only.** Build everything from its components and behaviors,
   including the table.
2. **ui-sdk.dev + targeted complements (recommended).** ui-sdk.dev for all
   interactive primitives; TanStack Table (`@tanstack/vue-table`, MIT, 9.3.1)
   for table state (sorting, filtering, column sizing/visibility); TanStack
   Virtual (`@tanstack/vue-virtual`, MIT, 3.13.x) if `createVirtualizer` falls
   short for very large tables (variable heights, two-axis virtualisation).
3. **Reka UI** (`reka-ui`, MIT, 2.12.0, Vue-only, stable, successor to Radix
   Vue) as the base instead of ui-sdk.dev. Mature and widely used, but it is
   another API family, has no mobile/viewport helpers or grid behaviors on the
   level of ui-sdk.dev, and the epic already chose ui-sdk.dev. Keep as fallback.
4. **Stay on Vuetify** and restyle with density/theme settings. Does not reach
   the compactness and branding goals without fighting Material Design.

Mixing ui-sdk.dev and Reka UI component-by-component is **not** recommended:
two focus/dismissal stacks would need to cooperate for nested popups (a menu
in a dialog), and that is where a11y bugs come from.

## Decision

Adopt **option 2**: `@ui-sdk/vue` + `@ui-sdk/core` as the behavior layer for
our own component library in `src/components/ui`, styled with Tailwind CSS v4
and design tokens in CSS variables; TanStack Table for table state, TanStack
Virtual only where `createVirtualizer` is not enough. Pin exact ui-sdk
versions while it is in beta. Re-evaluate at GA, or switch to Reka UI if the
beta stalls (see risks).

### How it is applied (prototype on this branch)

- `src/styles/ui.css`, imported after Vuetify in `src/main.ts` and in the
  component gallery:
  - imports `@ui-sdk/core/layer.css`, Tailwind's `theme` and `utilities`
    layers with **`prefix(tw)`** and **without preflight**. Vuetify 4 puts all
    its CSS in `vuetify-*` layers; ours come later, and the prefix avoids
    class clashes (`.rounded`, `.border`, `.text-center` exist in both). Both
    can go when Vuetify is removed; then import `layer.css` first. Until
    then the `ui-sdk` layer comes after Vuetify's, so its
    `[data-slot][hidden]` and `[data-mirror]` rules beat Vuetify's; this only
    matters for elements that mix both.
  - defines semantic tokens (#2415) for light (`:root`, `.v-theme--light`,
    `[data-theme=light]`) and dark (`.v-theme--dark`, `[data-theme=dark]`):
    `--ui-background`, `--ui-surface`, `--ui-surface-raised`,
    `--ui-on-surface`, `--ui-contrast`, `--ui-muted`, `--ui-disabled`,
    `--ui-border`, `--ui-hover`, `--ui-active`, `--ui-ring`,
    `--ui-primary`/`--ui-on-primary`, `--ui-secondary`, `--ui-error`,
    `--ui-warning`, `--ui-success`, `--ui-info` (each with `--ui-on-*`) and
    the shadows `--ui-shadow-raised`, `--ui-shadow`, `--ui-shadow-dialog`.
    Their values are those of the Vuetify light and dark themes, so both
    look the same. `@theme inline` maps them to Tailwind (`tw:bg-surface`,
    `tw:text-on-surface`, `tw:bg-primary`, `tw:shadow-overlay`,
    `tw:rounded-ui`, …). Branding = overriding `--ui-brand` and
    `--ui-brand-contrast`; primary, ring and active follow them.
  - The theme has one source of truth, `src/services/useTheme`: the
    `ui.theme` user setting (`auto`, `light`, `dark`, stored with the other
    user settings) and `prefers-color-scheme` for `auto`, including changes
    of the OS setting. `syncTheme` (in `main.ts` and the gallery) puts
    `data-theme` and the `dark` class on `<html>` and calls
    `vuetify.theme.change`, so Vuetify screens and the new components always
    show the same theme. `useDark()` reads it and no longer imports Vuetify.
    ui-sdk's `createColorScheme` was not used: it is experimental and keeps
    the choice in its own storage, next to our user settings.
  - density tokens `--ui-control-height`, `--ui-item-height`,
    `--ui-control-px`, `--ui-font-size`, `--ui-radius`: compact (32px controls,
    28px items) by default and for `pointer: fine`, touch (44px, 16px text to
    stop iOS zoom) under `@media (pointer: coarse)`; `[data-density=compact|touch]`
    forces either (user setting, tests).
- Components use only tokens, never colours: `tw:h-(--ui-control-height)`,
  `tw:bg-(--ui-surface-raised)`, `tw:data-highlighted:bg-(--ui-hover)`.
- Two wrapper styles were tried:
  - **Styled parts** (`ui/menu`): `UiMenu`, `UiMenuTrigger`, `UiMenuContent`,
    `UiMenuItem`, `UiMenuSub*`, `UiMenuSeparator` re-export or wrap ui-sdk
    parts with classes. Flexible, keeps ui-sdk's composition API.
  - **Opinionated component** (`ui/select/UiSelect.vue`): `items`, `label`,
    `placeholder`, `v-model`, close to `v-select`, so call sites migrate
    mechanically.
  - Recommendation: styled parts as the base, plus opinionated components for
    the high-volume cases (`UiSelect`, `UiButton`, `UiTooltip`).
- Stories: `src/components/ui/**/*.story.ts`; tests:
  `tests/components/UiPrototypes.spec.ts` (12 tests: keyboard, pointer,
  nested menu, typeahead, pending button, disabled, both themes, both
  densities, and the `pointer: coarse` media query);
  `tests/components/Theme.spec.ts` (a Vuetify and a ui component switch
  together, OS preference, nested light/dark subtrees) and
  `tests/unit/services/useTheme.test.ts`.

## Component mapping

(a) = prebuilt `@ui-sdk/vue` component, (b) = compose from `@ui-sdk/core`
behaviors, (c) = gap: other library or plain markup + Tailwind.
Counts are occurrences in `src/` on 2026-12-07.

| Vuetify                                                               | Uses | Target                                                                                     | Kind | Notes                                                                                                                          |
| --------------------------------------------------------------------- | ---: | ------------------------------------------------------------------------------------------ | :--: | ------------------------------------------------------------------------------------------------------------------------------ |
| `v-btn`                                                               |  193 | `Button` → `UiButton` (prototyped)                                                         |  a   | Pending state for async handlers built in. Icon buttons need `aria-label`.                                                    |
| `v-btn-toggle`, `v-btn-group`, `v-item-group`                         |   15 | `ToggleGroup` (`toggle`) / `SegmentedControl`                                              |  a   |                                                                                                                                |
| `v-icon`                                                              |  142 | Our `UiIcon` (MDI font, #2418)                                                             |  c   | Keep `@mdi/font`: configurators can use any `mdi-*` icon, so no build-time SVG set. `ItemIcon` parts keep icons out of accessible names. |
| `v-list`, `v-list-item(-title/-subtitle/-action)`, `v-list-subheader` |  232 | Static: markup + Tailwind. Selectable: `Listbox`. Navigation: links + `createRovingFocus`. |  a/b | Biggest migration surface. Decide per use; most are side-panel/navigation lists.                                               |
| `v-list-group`                                                        |    2 | `Collapsible` or `Tree`                                                                    |  a   |                                                                                                                                |
| `v-tooltip`                                                           |   51 | `Tooltip`                                                                                  |  a   | Delay grouping, touch, disabled-button support. Wrap as `UiTooltip`.                                                           |
| `v-menu`                                                              |   39 | `Menu` (incl. submenus, checkbox/radio items, context menu) → `UiMenu*` (prototyped)       |  a   | Some `v-menu` uses are really popovers with forms → `Popover`.                                                                 |
| `v-chip`, `v-chip-group`                                              |   43 | Markup + Tailwind; interactive: `Toggle`/`ToggleGroup`; input chips: `TokenInput`          | a/c  |                                                                                                                                |
| `v-card*`, `v-sheet`                                                  |   95 | Markup + Tailwind (`UiCard`)                                                               |  c   | Presentational only.                                                                                                           |
| `v-divider`, `v-spacer`                                               |   84 | `Separator` / flex utilities                                                               | a/c  |                                                                                                                                |
| `v-text-field`, `v-textarea`, `v-label`                               |   28 | `Input`, `Textarea`, `Field`, `Label`                                                      |  a   | `Field` wires label, description, errors.                                                                                      |
| `v-number-input`                                                      |    9 | `NumberInput`                                                                              |  a   |                                                                                                                                |
| `v-select`                                                            |   18 | `Select` → `UiSelect` (prototyped)                                                         |  a   | Multiple, groups, search, async, virtualized supported.                                                                        |
| `v-autocomplete`                                                      |    5 | `Combobox` / `Autocomplete`                                                                |  a   |                                                                                                                                |
| `v-checkbox`, `v-checkbox-btn`, `v-switch`                            |   19 | `Checkbox`, `Switch`                                                                       |  a   |                                                                                                                                |
| `v-slider`                                                            |    3 | `Slider`                                                                                   |  a   | `DateTimeSlider`/`ElevationSlider` may keep custom behavior.                                                                   |
| `v-dialog`                                                            |   15 | `Dialog`, `AlertDialog`                                                                    |  a   | Focus trap/return, nested dialogs, dirty-form guard.                                                                           |
| `v-navigation-drawer`                                                 |    4 | Desktop: layout + `Resizable`; mobile: `Drawer`                                            | a/c  | Persistent side panels are layout, not overlays.                                                                               |
| `v-date-input`, `v-date-picker`                                       |    7 | `DateInput`, `DatePicker` (single/range), `Calendar`                                       |  a   | Values are zone-less ISO strings; convert with Luxon for FEWS time zone.                                                       |
| `VTimePicker` (labs)                                                  |    0 | `TimeInput`                                                                                |  a   | Only aliased in the Vite configs, not used in `src/`. Segmented input, no clock face.                                                                                                |
| `v-data-table`, `v-data-table-virtual`, `v-data-table-footer`         |    5 | **TanStack Table** + `createGridFocus`, `createCellRange`, `createInlineEdit`, `createVirtualizer`; `Pagination` |  b/c | No prebuilt table. Highest-risk item: time-series table with inline edit (`TableCellEdit`).                                    |
| `v-virtual-scroll`                                                    |   10 | `createVirtualizer` (TanStack Virtual as fallback)                                         |  b   |                                                                                                                                |
| `v-treeview`                                                          |    1 | `Tree` (virtualized, lazy children, checkboxes)                                            |  a   |                                                                                                                                |
| `v-tabs`, `v-tab`, `v-window(-item)`                                  |   10 | `Tabs`                                                                                     |  a   |                                                                                                                                |
| `v-expansion-panel*`, `v-expand-transition`                           |    5 | `Accordion` / `Collapsible`                                                                |  a   |                                                                                                                                |
| `v-toolbar`, `v-toolbar-items`                                        |   23 | `Toolbar`                                                                                  |  a   | Roving focus between controls.                                                                                                 |
| `v-app`, `v-app-bar(-nav-icon)`, `v-main`, `v-layout`, `v-footer`, `v-container`, `v-row`, `v-col` | 35 | Layout markup + Tailwind grid/flex | c | |
| `v-alert`                                                             |   15 | Markup + Tailwind (`role="alert"`/`status`); transient: `Toast`                            |  c   |                                                                                                                                |
| `v-progress-circular`, `v-progress-linear`, `v-skeleton-loader`       |    9 | `Progress`; skeleton as markup                                                             | a/c  |                                                                                                                                |
| `v-badge`, `v-avatar`, `v-img`                                        |    6 | Markup; `Avatar`, `Image`                                                                  | a/c  |                                                                                                                                |
| `v-color-picker`                                                      |    2 | `ColorPicker`                                                                              |  a   |                                                                                                                                |
| `v-file-input`                                                        |    1 | `FileInput`                                                                                |  a   |                                                                                                                                |
| `v-timeline(-item)`                                                   |    2 | `Timeline`                                                                                 |  a   |                                                                                                                                |
| `v-form`                                                              |    3 | Native `<form>` + `Field`                                                                  |  a   |                                                                                                                                |
| `v-hover`, `v-theme-provider`, `v-defaults-provider`                  |    5 | CSS `:hover`; `data-theme`; props/CSS variables                                            |  c   |                                                                                                                                |
| `@jsonforms/vue-vuetify`                                              |    – | Own renderer set on `Field`/`Input`/`Select`/…                                              |  c   | Separate phase (#2411).                                                                                                        |

## Consequences

Positive

- Behavior and ARIA come from a library that tests them per APG pattern; we
  own only the look. Compact/touch density and branding become token changes.
- Per-entry imports and tree shaking; no global plugin.
- Vuetify screens keep working unchanged during the migration (layers +
  prefix + no preflight); verified by the full component test suite and a
  production build.
- Mobile helpers (drawer gestures, viewport/keyboard, pointer kind) suit the
  planned mobile app.

Negative

- Beta dependency with frequent releases: pin exact versions, read changelogs
  on upgrade, and keep ui-sdk imports inside `src/components/ui` so a breaking
  change or a switch to Reka UI touches one folder.
- We write and maintain all styling, and the presentational components
  Vuetify gave us for free (card, alert, list, layout, chip).
- The data table must be assembled (TanStack Table + ui-sdk behaviors).
- The `tw:` prefix and missing preflight are temporary and need a cleanup
  pass in phase 6.
- Bundle: ~80 kB gzip for button+menu+select with all exports. Comparable
  order to the Vuetify components it replaces, but both libraries ship
  together until Vuetify is removed.

## Open risks and questions

1. **Beta API churn / abandonment.** ~daily releases, Vercel beta terms, no GA
   date. Mitigation: exact pins, wrapper folder, Reka UI as fallback.
2. **Data table.** No prebuilt grid. `TimeSeriesTable` (inline edit,
   virtualised, sticky date column) is the riskiest screen; spike it early
   with TanStack Table + `createGridFocus`/`createInlineEdit`.
3. **Lists.** 232 `v-list*` usages need a per-case decision (static, listbox,
   navigation). Agree on 2–3 `UiList` variants before phase 4.
4. **Icons.** Decided in #2418: keep the MDI webfont, because FEWS configurators can use any `mdi-*` icon; the prototypes use it.
5. **Date/time and time zones.** ui-sdk date values are zone-less; confirm
   conversion rules with the FEWS time zone setting.
6. **Screen readers.** Not tested with NVDA/VoiceOver yet.
7. **Theme switch.** Done in #2415: `data-theme` on `<html>`, driven by the
   user setting, with Vuetify kept in step. The `tw:dark:` variant follows
   the nearest themed ancestor, so a light subtree in a dark one is light;
   this is spelled out in selectors up to dark > light > dark nesting.
   Remaining: popups teleported to `body` in old browsers (see above) only
   get the `<html>` theme, not one forced on a subtree; organisation style
   sheets that override `--v-theme-primary` do not change `--ui-brand` yet
   (#2416).
8. **Pre-existing test failures** unrelated to this ADR: two
   `TableCellEdit` "selected date floats at the correct date-column edge"
   tests fail on `origin/next` as well.
