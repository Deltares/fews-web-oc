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
| Required CSS        | A small `ui-sdk` cascade layer (`@ui-sdk/core/layer.css` + CSS added at runtime as constructed style sheets, because of the `csp-nonce` meta tag, see `cspNonceMeta` in `vite.shared.ts`).                                                                                                                                                                     |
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
   for table state (sorting, filtering, column sizing and visibility). The
   shared ui-sdk `useVirtualizer` handles row virtualisation in lists and tables.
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
and design tokens in CSS variables; TanStack Table for table state and
ui-sdk `createVirtualizer` for row virtualisation. Pin exact ui-sdk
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
    look the same. The `--ui-on-*` colours, the text on a filled colour, are
    black or white with at least 4.5:1 (WCAG AA), also on hover; Vuetify gets
    the same ones (`src/plugins/vuetifyColors.ts`). Change a fill and its
    text colour together: `tests/unit/styles/fillContrast.test.ts` checks
    every pair of every preset. `@theme inline` maps them to Tailwind (`tw:bg-surface`,
    `tw:text-on-surface`, `tw:bg-primary`, `tw:shadow-overlay`,
    `tw:rounded-control`, `tw:rounded-container`, …). Branding = overriding `--ui-brand` and
    `--ui-brand-contrast`; primary, ring and active follow them (see
    [Branding](#branding-2416)).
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
    `--ui-control-px`, `--ui-control-gap`, `--ui-font-size` for three
    densities, selected by `data-density` on `<html>` (see
    [Density and input modality](#density-and-input-modality-2417)):
    compact (32px controls, 28px items), comfortable (40px, 36px) and touch
    (44px controls and items, 16px text to stop iOS zoom). Without
    `data-density` (before the script runs) `@media (pointer: coarse)` picks
    touch. `data-density` on an element forces a density for its subtree
    (stories, tests). Density sets only sizes; corners come from the shape
    (see [Style options](#style-options-2453)).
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
  `tests/components/ui/UiPrototypes.spec.ts` (12 tests: keyboard, pointer,
  nested menu, typeahead, pending button, disabled, both themes, both
  densities, and the `pointer: coarse` media query);
  `tests/components/ui/Theme.spec.ts` (a Vuetify and a ui component switch
  together, OS preference, nested light/dark subtrees),
  `tests/components/ui/Density.spec.ts` (sizes per density, `<html
  data-density>`, `auto` with an emulated touch screen),
  `tests/components/ui/Style.spec.ts` (shape, border weight, elevation,
  button text and focus ring, for ours and Vuetify components, plus
  screenshots of every shape in both themes; the baselines are Linux
  screenshots made in the Playwright image with
  `npm run test:component:screenshots`, so those tests are skipped on other
  platforms),
  `tests/unit/services/useTheme.test.ts`, `useDensity.test.ts`,
  `useShape.test.ts` and `useBreakpoints.test.ts`.
- Every component has a `Matrix` story (`matrixOf` in `storyFrame.ts`): light
  and dark × compact and touch. `tests/components/ui/UiA11y.spec.ts` checks
  them, and the open states of the interactive components, with axe and the
  keyboard (#2427). Usage guidelines: [`docs/ui-components.md`](../ui-components.md).

### Density and input modality (#2417)

- **One density state**, `src/services/useDensity`, built like the theme:
  module-level state, the `ui.density` user setting (`auto`, `compact`,
  `comfortable`, `touch`; default `auto`; stored with the other user settings,
  read by `useDensityFromUserSettings` in `App.vue`; unknown values fall back
  to `auto`). `auto` is touch for `(pointer: coarse)` and compact otherwise,
  and follows changes (a tablet docked to a keyboard with a trackpad).
  `syncDensity()` in `main.ts` and the gallery puts the resolved density on
  `<html data-density>`. A chosen density beats the pointer: the
  `[data-density]` rules come after the media query in `ui.css`.
- **`ui.scale` is removed (#2462).** It set CSS `zoom` on `<body>`, which
  multiplied with density: at 80% a 44px touch target was 35px on screen,
  below the 44px minimum, and blocking scales below 100% on a coarse pointer
  would have tied two settings together for little gain. Browser zoom
  (Ctrl/Cmd +/−, pinch zoom on touch) does the same job: it also scales
  charts, maps and Vuetify, is remembered per site by the browser, and keeps
  media queries such as the breakpoints and `(pointer: coarse)` consistent
  with what is on screen. Density is now the only WebOC setting for sizes. A
  `ui.scale` saved by an older version is ignored and dropped on the next
  save; one in a FEWS config `default-user-settings.json` is ignored with a
  "unknown setting id" warning.
- **Vuetify density is not changed.** Vuetify only has `default`,
  `comfortable` and `compact`, all screens use `default`, and mapping our
  `compact` (what `auto` gives on a desktop) to Vuetify's would shrink every
  `v-btn`, `v-list-item` and field on existing screens (e.g. `v-btn` 36 →
  24px). Touch would map to `default`, i.e. no change. So there is nothing to
  gain without changing the current desktop look; Vuetify screens keep their
  sizes until they are migrated, and existing `density="compact"` props stay.
- **Sizes that follow the density (#2503).** Components outside
  `src/components/ui` size from the same tokens instead of fixed pixels;
  measured per density in `tests/components/Density.spec.ts` and, for the
  list, tree and menu rows, `tests/components/ui/Density.spec.ts`:

  | Element                                   | Token                                         | Compact | Comfortable | Touch |
  | ----------------------------------------- | --------------------------------------------- | ------: | ----------: | ----: |
  | List, tree and menu rows (one line)       | `--ui-item-height`                            |    28px |        36px |  44px |
  | Search dialog input                       | `--ui-control-height`                         |    32px |        40px |  44px |
  | Search dialog rows (title and route)      | `--ui-item-height` + 0.75rem                  |    40px |        48px |  56px |
  | Date-time slider buttons (`UiIconButton`) | `--ui-control-height`                         |    32px |        40px |  44px |

  - List rows have `--ui-item-py` padding (3px compact, 4px otherwise): with
    4px, a line of 14px text (21px) made compact rows 29px instead of 28px.
  - The search dialog's virtual list gets its `item-height` from a hidden
    element that is `--search-dialog-row-height` high (`useElementSize`), so
    the estimate always equals the rendered rows, also after a density
    change. `useVirtualizer` reads the total size again after a new estimate:
    ui-sdk's virtualizer only notifies when the rows in view change, not when
    only the size of the rows out of view does, and it measures the rendered
    rows again after a new estimate (`reset()` forgets every measured size).
  - ui-sdk's virtualizer measures rows with `getBoundingClientRect`, which
    includes the transforms of their ancestors: a row measured while a dialog
    scales in came out a little smaller, and different in every frame. A row
    that then measured a different size in ui-sdk's ResizeObserver moved the
    rows and rendered new ones while the observer was still delivering:
    `ResizeObserver loop completed with undelivered notifications` (#2508).
    `useVirtualizer` gives each measured row a `getBoundingClientRect` whose
    size is the row's layout size (its border box from `getComputedStyle`,
    without transforms), so rows measure the same during an animation.
  - The date-time slider's follow-now, speed, step and play buttons are
    `UiIconButton`s (were `v-btn density="compact"`, 28px in every density),
    with an `aria-label`; the speed button is the trigger of both a
    `UiMenu` and its `UiTooltip`, and the speeds are `MenuRadioItem`s, so the
    active one is marked and announced. Follow-now is a toggle (`aria-pressed`); the
    step buttons step on click (they used `mousedown`, so the keyboard could
    not step) and stop playing. The row of buttons is `--ui-control-height`
    high with 4px below, so the slider grows from 50px to 54px (compact),
    62px (comfortable) and 66px (touch); the map controls and elevation
    slider above it in `SpatialDisplayComponent` keep clear with offsets in
    `calc(… + var(--ui-control-height))`. In touch the gaps between the
    buttons shrink and the date text may truncate, so the buttons fit a
    390px phone inside its rounded screen corners.
- **Breakpoints**: `src/services/useBreakpoints` exposes Tailwind's default
  breakpoints (`sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536 — the same
  as the `tw:sm:` … variants) with the names Vuetify's `useDisplay()` uses:
  `width`, `height`, `name`, `xs`, `smAndUp`, `mdAndUp`, `lgAndUp`,
  `xlAndUp`, `smAndDown`, `mdAndDown`, `lgAndDown`, `mobile` and
  `thresholds`, plus the input modality `coarsePointer` and `canHover`
  (`(hover: hover)`), also available as `useInputModality()`. One shared
  resize listener and media queries for the lifetime of the page.
- **`mobile` is below 768px** (`md`, `mobileBreakpoint`): phones and tablets
  in portrait get the phone layout, a tablet in landscape (1024px and up) and
  a small laptop the desktop one. Decided in #2448/#2417; < 1024 (`lg`) was
  the alternative.
- **A low window is below 500px high** (`isLow`, `lowWindowHeight`), with every
  pointer: a phone on its side, a tiled window, a laptop at 200% zoom. It does
  not become low because of the keyboard of a field that has the focus. The app
  bar is then at most 44px high, without the logo and the wide search field;
  the run line shares the row of the toolbar of the charts (`useWindowBar`);
  one chart fills the height; the legend of the map is beside the time slider.
  Displays ask `useLowLayout()`, which is never true in a dashboard: that keeps
  its grid and its panels. Full-screen dialogs use the same limit on the real
  height (`isLowHeight`), so also when a keyboard makes the window low.
- **All `useDisplay()` callers are migrated** to `useBreakpoints`; there is no
  `useDisplay` import left in `src/` or the tests. The names match, the
  pixels do not, so each caller changes at the widths below (Vuetify 4.3:
  `sm` 600, `md` 840, `lg` 1145, `xl` 1545, `xxl` 2138, `mobile` < 1145):

  | Caller                                                                              | Uses                                              | Was    | Now   | Visible effect between the two                                                                                            |
  | ----------------------------------------------------------------------------------- | ------------------------------------------------- | ------ | ----- | ------------------------------------------------------------------------------------------------------------------------- |
  | DefaultLayout                                                                       | `mobile`: "Search" label, rail, drawer            | < 1145 | < 768 | 768–1144px: "Search" label shown; main drawer is permanent (pushes content) instead of an overlay; rail allowed           |
  | DefaultLayout                                                                       | `mdAndUp`: app bar logo/title                     | ≥ 840  | ≥ 768 | 768–839px: logo and title shown                                                                                           |
  | UserSettingsDialog, general/SearchDialog, dialog/SearchDialog, NodeScreenshotDialog | `mobile`: fullscreen dialog                       | < 1145 | < 768 | 768–1144px: a centred dialog (600/900/1200px max) instead of fullscreen; dialog/SearchDialog stays open after a pick      |
  | HierarchicalMenu                                                                    | `mobile`: column or tree menu                     | < 1145 | < 768 | 768–1144px: tree instead of column (drill-down) menu, with menu style "Automatic"                                         |
  | SidePanelContent | `mdAndDown`: 100vw or 450px | < 1145 | < 1024 | 1024–1144px: 450px side panel instead of full width |
  | LogDisplayComponent | `mdAndDown`: filters drawer overlay, closed at start | < 1145 | < 1024 | 1024–1144px: filters open at start and beside the log instead of over it |
  | DashboardDisplay, SpatialDisplayComponent, DynamicReportDisplayView                 | `mobile`: hide the slider speed controls          | < 1145 | < 768 | 768–1144px: speed controls shown                                                                                          |
  | TimeControlMenu                                                                     | `mobile`: time zone label in the app bar          | < 1145 | < 768 | 768–1144px: time zone (e.g. CET) shown next to the time                                                                   |
  | TimeControlMenu                                                                     | `smAndUp`: menu or fullscreen dialog, columns     | ≥ 600  | ≥ 640 | 600–639px: fullscreen dialog with stacked columns instead of a menu                                                       |
  | LeafNodeButtons                                                                     | `xs`: fullscreen list, icon-only button           | < 600  | < 640 | 600–639px: icon-only button, fullscreen list                                                                              |
  | TimeSeriesComponent                                                                 | `xs`: elevation chart min width 100% or 50%       | < 600  | < 640 | 600–639px: elevation charts take the full width                                                                           |
  | ProductView (new) | `lgAndDown`: products drawer overlay (`:mobile`) | < 1145 (Vuetify) | < 1280 | 1145–1279px: products drawer over the product instead of beside it |
  | SchematicStatusDisplay                                                              | `thresholds.md` against its own (container) width | < 840  | < 768 | containers 768–839px: the SSD stays next to an opened time series, with the slider speed controls and the maximize button |

  SchematicStatusDisplay compares the width of its container, not of the
  window, so it imports the `breakpoints` constant instead of calling the
  composable. Vuetify's `thresholds` was a ref, ours is a plain object.
  TimeControlMenu's columns used Vuetify's grid prop `sm` (CSS, 600px); they
  now follow `smAndUp` (`:cols`), so the fullscreen dialog never shows them
  side by side.
- **Vuetify's own breakpoints follow ours.** Some Vuetify components switch
  layout from their internal `useDisplay()`: `v-navigation-drawer`
  (temporary below `mobile`), `v-slide-group`/`v-tabs` (arrows), `v-banner`,
  `v-date-input`. `createVuetify({ display })` in `src/plugins/vuetify.ts`
  sets `mobileBreakpoint` 768 and the Tailwind thresholds, so they switch at
  the same widths as `useBreakpoints`. The main drawer (DefaultLayout) also
  gets `:mobile="mobile"` explicitly. Vuetify's grid classes
  (`v-col sm="6"`) are compiled CSS and keep 600/840/1145; avoid mixing them
  with `useBreakpoints` in one component.
- **The main navigation gives way first.** `navigationMode`
  (`src/layouts/navigationMode.ts`) hides it below 1024px, where it opens
  over the page. From 1024 to 1279px it is a rail with a mouse and hidden on
  touch screens, which can't hover to read its labels. From 1280px it is
  next to the content.
- **Side panels on a laptop.** From 1024 to 1535px a side panel is at most
  380px wide by default and leaves the content 840px if it can, also when the
  user made it wider. Where the navigation is next to the content it is a rail
  while the panel is open (`useMainNavigation`), unless the user opens it. On
  touch screens it closes instead of becoming a rail, for the same reason as
  above; the menu button opens it next to the content.
  Both change in one frame, without an animation, so maps and charts resize
  once. Nothing of this is stored.
- **Time series on small screens.** `TimeSeriesSplit` measures its own space:
  in less than 840px the time series takes the place of the map, SSD or micro
  frontend. A button in each of them shows the other; a new selection shows
  the time series again. `DateTimeSlider` drops the playback speed when
  it is too narrow. The callers have no breakpoints for either.
- **Wide panels keep a wider rule.** The main drawer (320px) is permanent
  from 1280px, so panels next to it are checked together with it: the
  products drawer (650px, ProductView) is an overlay below 1280px
  (`lgAndDown`, passed as `:mobile`); the side panel (450px, or the `width` in `panels.ts`) is full width
  and the log filters drawer (350px) an overlay, closed at start, below
  1024px (`mdAndDown`). Otherwise they would leave no room for the product,
  map or log at 768–1100px. A new panel beside the main drawer needs the
  same check. Tested in `tests/components/Breakpoints.spec.ts`.
- `mobile` is about the window size; use `coarsePointer` for "is this a
  finger", e.g. a large touch screen.
- **No hover-only affordances.** Everything shown on hover must also be
  reachable by touch and keyboard focus. Tailwind v4's `tw:hover:` already
  only applies for `(hover: hover)`, so touch devices get no sticky hover
  styles.
  - **`v-tooltip`: long press.** A Vuetify default
    (`VTooltip.activatorProps`, `src/plugins/tooltipTouch.ts`) makes every
    `v-tooltip`, component and directive, open after holding a finger on its
    activator for 500ms, like Android's tooltips; the next touch closes it.
    A hold that opened a tooltip does not click (a button's action does not
    run); when no tooltip opens (disabled, or not opening on hover) the
    release clicks as usual. A drag of more than 10px or a second finger
    cancels the hold. It does not select text (`user-select` and
    `-webkit-user-select`) or open the context menu, and restores the
    activator's styles afterwards. Only `touchstart` is listened to,
    so mouse and keyboard behave as before. It opens the tooltip through the
    tooltip's own `mouseenter` listener, since Vuetify's `contextMenu`
    (long press) prop is not available on `v-tooltip`. A call site that sets
    its own `activator-props` replaces the default (none do now).
  - **Hidden until hover**: the chart maximize button (TimeSeriesChart), the
    delete button in the products table are only hidden inside
    `@media (hover: hover)`, so they are always
    visible on touch, and shown on keyboard focus.
  - **Sidebar rail**: the "minimal" sidebar style only shows the labels on
    hover, so without hover (`canHover` false) the full drawer is used, or
    the hidden one below 1280px.
  - **Date-time slider ticks** (#2461): a mouse hovering a tick shows the
    labels of all ticks. On touch, only the label of the tick nearest to the
    finger is shown while it touches or drags the slider, above the thumb
    label, and hidden 1s after release. The hover rules sit inside
    `@media (hover: hover)`, so a tap does not leave the labels on.
    The slider is a `UiSlider`: the ticks are drawn in its `track` slot and
    the date label in its `thumb` slot. `format` is a function, so screen
    readers announce the date instead of its index.
  - **Time series table flag tooltip** (#2461): a long press on a cell opens
    it, with `createLongPress`, so like `UiTooltip` the next touch closes it,
    a drag cancels it and a tap only presses. Scrolling the table closes it
    too. Hover uses pointer events and ignores touch: the emulated mouse
    events of a tap used to open it. With the keyboard it opens on the
    focused cell (`:focus-visible`) and describes it; the arrow keys move
    between cells, so there is still one tab stop. Cells being edited have no
    flag tooltip with any input, as before.
  - **Empty editable table cells** (#2461): the "value" and "comment"
    placeholders are always visible, not only on hover.
  - **With ui-sdk** (#2421, done: `UiTooltip`): tooltips use ui-sdk's `Tooltip`,
    which opens on hover and on keyboard focus. Its docs are explicit that a
    tap on a plain tooltip's trigger only presses it and the tooltip stays
    closed. So: a tooltip only repeats what is available otherwise (icon
    buttons get an `aria-label`, which `UiTooltip` can reuse as its text); a
    tip whose text matters on touch goes on a separate info button with
    `toggleable` (pressing opens and closes it, also on touch) or in a
    `Popover`/inline text. `UiTooltip` keeps the long press (`long-press`, on by default). `canHover`
    lets a component choose, e.g. to show a label next to an icon on touch.

### Style options (#2453)

Organisations (and, for the shape, users) set the overall look at runtime.
Every option is an attribute on `<html>` that selects tokens in
`src/styles/ui.css`, so one build serves every organisation. The same
attribute on an element applies to its subtree (stories, tests). Without the
attribute the default applies, which is the look from before this change.

| Option       | Attribute          | Values (default first)          | Tokens                                                   |
| ------------ | ------------------ | ------------------------------- | -------------------------------------------------------- |
| Shape        | `data-shape`       | `rounded`, `square`, `pill`     | `--ui-radius-control`, `--ui-radius-container`           |
| Border       | `data-border`      | `normal`, `hairline`, `bold`    | `--ui-border-width`, `--ui-button-border-width`          |
| Elevation    | `data-elevation`   | `raised`, `flat`                | `--ui-shadow-raised`, `--ui-shadow`, `--ui-shadow-dialog` |
| Button text  | `data-button-text` | `normal`, `uppercase`           | `--ui-button-transform`, `--ui-button-tracking`          |
| Focus ring   | –                  | –                               | `--ui-ring-width` (2px), `--ui-ring-offset` (2px)        |

- **Shape** has two radii: controls (buttons, inputs, selects, chips) and
  containers (menus, dialogs, cards). `square` sets both to 0, `rounded`
  both to 4px (Vuetify's radius), `pill` only the controls (9999px), so
  menus and cards stay rounded. Nested radii are clamped,
  `max(0px, calc(var(--ui-radius-container) - 2px))`, so they never go
  negative. The shape is state like theme and density:
  `src/services/useShape`, the `ui.shape` user setting (default `rounded`;
  unknown values fall back to it), `syncShape()` in `main.ts` and the
  gallery. Organisations pick the default, or fix it for everyone, with the
  `ui.shape` default user setting (`value`, `enabled: false`), or change the
  radii themselves by overriding the tokens in their style sheet. The
  branding config sets the default (see [Branding](#branding-2416)).
- **Density and shape are independent.** Before, `--ui-radius` was set per
  density (4px, touch 8px). Now density sets only sizes, so touch has 4px
  corners with the default shape.
- **Border, elevation and button text** are attributes only, set by the
  branding config (#2416); there is no user setting. Hairline is
  0.5px: one device pixel on high-density screens, 1px elsewhere. `flat`
  sets the shadow tokens to `none`; because each themed element sets them
  again, the rule also matches themed descendants, and `raised` inside
  `flat` is not supported. `uppercase` uses Material Design 2's letter
  spacing (0.0892857143em).
- **Button variants stay a choice per button** (`filled`, `outlined`,
  `text`): the variant shows how important an action is, so a brand cannot
  switch every button to one variant. A brand changes how a variant looks
  with `--ui-button-filled-bg`, `--ui-button-filled-text`,
  `--ui-button-outlined-text`, `--ui-button-outlined-border`,
  `--ui-button-text-text` and `--ui-button-border-width`. All variants have
  a border of the same width (transparent for filled and text), so they have
  the same size.
- **No `@custom-variant` for the shape** (e.g. `tw:square:`): every
  component so far is covered by the tokens. Add one when a component needs
  a different structure per shape, not just a radius.
- **Vuetify bridge**, `src/styles/ui-vuetify.css`, in its own cascade layer
  after Vuetify's, until Vuetify is removed. It only bridges values that
  differ from the default, because Vuetify already has the default look
  (4px corners, pill chips, round icon buttons, thin borders) and leaving it
  alone keeps every Vuetify screen unchanged:
  - `square`/`pill`: `.v-btn`, `.v-btn-group`, `.v-chip` and outlined/filled
    `.v-field` get the control radius; `.v-card`, menu content and dialog
    cards the container radius. Elements with an explicit `rounded` prop or
    class keep it.
  - `hairline`/`bold`: outlined and `border` variants of buttons, cards,
    chips, sheets and lists, and the outline of unfocused fields.
  - `flat`: sets Vuetify's `--v-shadow-key-opacity` and
    `--v-shadow-ambient-opacity` (which Vuetify never sets itself) to 0,
    which covers every component shadow and `elevation-*` class.
  - `uppercase`: `.v-btn` text.
  Vuetify global defaults were not used: they are read once when a
  component is created, so they can't follow a runtime change.
  Vuetify overlays are teleported to `<body>`, so they follow `<html>`, not
  a shape forced on a subtree.
- **Known limits of the Vuetify bridge (won't fix).** The bridge is
  temporary. These only show with a shape other than the default, and they
  go away when the Vuetify components are replaced:
  - Buttons in a `.v-btn-group` / `v-btn-toggle` get the control radius
    each, so with `pill` they show as separate pills inside the group, and
    the outer corners of a group with its own `rounded` don't match.
  - Outlined `.v-field`s with `pill` have a lopsided outline: Vuetify draws
    the left corners on `.v-field__outline__start`, which has a fixed 12px
    width. Filled fields lose their flat bottom corners.
  - `square` doesn't reach `.v-alert`, tooltips, expansion panels or
    snackbars; they keep 4px corners.
- **Rules for our own group and field components.** The same problems must
  not come back when we build them:
  - **Button group / toggle:** the group owns the outer shape (control
    radius); buttons inside get radius 0 on their inner corners and take the
    group's radius only on the outer corners of the first and last button.
  - **Text field:** draw the border on the element that has the radius (or
    give a separate outline element the same radius), so every shape
    produces one even outline. Filled fields round only the top corners,
    so the bottom indicator stays straight.
  - Test these with a screenshot for `square` and `pill`, not only with
    computed `border-radius`.

### Branding (#2416)

Organisations brand the WebOC at runtime with `VITE_BRANDING` in
`app-config.json`, the existing runtime config that is loaded before
authentication (an object, or a JSON string in a `.env` file, like
`VITE_LOGIN_BUTTON_PROPS`). It is read in `runAppBootstrap`, right after
`app-config.json`, so the login page is branded too. The options are
documented in `docs/public/app_configuration`.

- **Code**: `src/services/useBranding`, built like `useTheme` and
  `useShape`: `setBranding()` (bootstrap), `useBranding()` (components) and
  `syncBranding({ vuetifyTheme })` in `main.ts` and the gallery.
  - `config.ts`: `parseBrandingConfig`, a typed, hand-written validator.
    Invalid options are left out with one readable message each (one console
    warning), so a mistake never breaks the WebOC.
  - `palette.ts`: pure colour functions. `generateBrandPalette` makes the
    primary and secondary colour and their on-colours for both themes from
    one colour, or `{ light, dark }`. Each colour must have 4.5:1 (WCAG AA
    for text) with the theme surface (`#ffffff` light, `#212121` dark, the
    worst case of each theme), because `--ui-brand` is also text (outlined
    and text buttons) and the focus ring. A colour that fails gets the
    nearest HSL lightness that passes, keeping hue and saturation, and a
    warning. A dark colour derived from the light one is expected to change
    and gives no warning. The on-colour is white when it passes, else black
    (one of them always has at least 4.58:1). A derived dark colour normally
    gets black text: a colour that contrasts with `#212121` is too light for
    white text. A filled button gets brighter on hover; where that would take
    white text below 4.5:1 it gets darker instead (`--ui-brand-hover-*`). A
    style sheet that sets `--ui-brand` itself sets `--ui-brand-contrast` too.
- **Tokens**: the palette is a constructed style sheet (`setDocumentStyles`) in
  `@layer theme`, with the selectors of `ui.css`, setting `--ui-brand`,
  `--ui-brand-contrast`, `--ui-secondary` and `--ui-on-secondary`. Added
  after `ui.css`, it wins over the defaults; custom style sheets (not in a
  layer) still win over it, when they use the same selectors. Primary, ring, active and the button variant
  tokens follow `--ui-brand` as before.
- **Vuetify** (until it is removed): `syncBranding` sets `primary`,
  `on-primary`, `secondary` and `on-secondary` of the Vuetify light and dark
  themes, and restores the originals without a brand. Reports that use
  `rgb(var(--v-theme-primary))` follow the brand through this as well.
- **Style options (#2453)**: `border`, `elevation` and `buttonText` set
  `data-border`, `data-elevation` and `data-button-text` on `<html>`.
  `shape` is the default of the `ui.shape` user setting, merged into the
  user setting overrides (`withBrandingOverrides`); `shapeLocked` sets
  `enabled: false`. A `ui.shape` entry in `default-user-settings.json` wins
  property by property. The branded default is part of the baseline, so it
  is not stored as a choice of the user.
- **Font**: `--font-family` (custom style sheets, charts) and
  `--v-font-body` (Vuetify) as inline styles on `<html>`, so they win over
  the `--font-family` of the custom style sheet; `font.url` is a style
  sheet link.
- **App bar colour (#2459)**: `appBar` is a hex colour, `"primary"` (the
  generated brand colour of each theme), `{ light, dark }`, or
  `{ color, image }`. `appBar.ts` makes the background and the text colour
  per theme: `onColor`, white when it has 4.5:1, else black. One of them
  always has at least 4.58:1 on an opaque colour, so the bar colour is never
  adjusted and needs no contrast warning; `"primary"` without
  `colors.primary` is ignored with a warning. It is applied through the
  variables the custom style sheets already use, `--weboc-app-bar-bg-color`
  and `--weboc-app-bar-bg-image`, plus `--weboc-app-bar-color` for the text,
  in a constructed style sheet on `:root` and `:root.dark`.
  `useAppBarStyle` (used by `DefaultLayout` and the story) reads them as
  `updateAppBarStyles` did, so `<meta name="theme-color">` and the
  configurator-mode stripes (`currentColor`) follow. Without branding no text
  colour is set and Vuetify picks it from `color`, as before.
  - **Precedence**: the branding app bar wins over the custom style sheet
    (not in a layer, `!important`), unlike the brand colour tokens. The
    default style sheet (`weboc-default-style.css`) always sets
    `--weboc-app-bar-bg-color`, so otherwise `appBar` would never apply.
    Options that are not set (no image, no colour) still come from the
    style sheet.
  - **Logo by background**: `logo.light` / `logo.dark` mean "for light /
    dark backgrounds". The app bar logo (`useBranding().appBarLogo`) follows
    the colours of the bar as shown, which `useAppBarStyle` reports with
    `setAppBarColors`: the logo for dark backgrounds where the bar has light
    text. The text colour decides, not the background: without branding
    `appBar`, Vuetify picks the text colour with APCA, which gives white
    text on mid colours (e.g. `#1e88e5`) where WCAG would pick black, and
    the logo must match the icons next to it. So it also works for a bar
    colour from a custom style sheet. Without a text colour the background
    decides; a transparent or unknown bar falls back to the page theme. The login page logo (`logo`) stays on the page
    theme. No separate `appBarLogo` option: the two logos cover it.
- **App bar, login, title, favicon**: `AppBarBrand.vue` (logo for the
  app bar background, optional app name), `LoginView.vue` (logo above the
  heading, background image) and `usePageMetadata` (title and favicon). The
  branding wins over `general.title` and `general.icons` of
  `WebOperatorClient.xml`, so the login page and the WebOC agree; those
  still apply without a branding config.
- **Resources**: relative paths are WebResourceFiles of the FEWS config,
  like `VITE_LOGIN_STYLESHEET_URL`; `/…` and full URLs are used as is.
- **Deltares default**: without `VITE_BRANDING` nothing is added (no style
  element, attributes or inline styles), so the WebOC looks as before. The
  app bar and login page were compared with `origin/next` in light and dark
  (identical screenshots).
- **`--v-theme-primary` in custom style sheets** only changes Vuetify, not
  `--ui-brand`. Rather than a CSS bridge from Vuetify to our tokens, which
  would break when Vuetify is removed, organisations move the colour to
  `colors.primary` (see the migration note in the docs). A style sheet that
  sets `--ui-brand` itself must use the theme selectors of `ui.css`
  (`:root, .v-theme--light, [data-theme='light']` and
  `.v-theme--dark, [data-theme='dark']`): Vuetify puts `.v-theme--*` on
  `v-app` and many components, where `ui.css` sets the token again, so a
  rule for `<html>` alone does not reach them.
- Tests: `tests/unit/services/brandingPalette.test.ts`,
  `brandingConfig.test.ts`, `brandingAppBar.test.ts`, `useBranding.test.ts`,
  and `tests/components/Branding.spec.ts` (the `branding/Branding` stories
  `AppBar` and `Login`, with the test brand and without config, and the
  test brand with a light and a dark app bar, plus Linux screenshots in
  both themes). The `AppBar` story sets the navy of the default style sheet
  as a custom style sheet would; the screenshots without branding are
  unchanged by #2459.

### Theme presets (#2470)

A preset is a named set of token values, so the WebOC can look like another
design system without changing a component: `material` (the defaults of
`ui.css`, Material Design 2), `tempo` (the RemarkableEarth Tempo app,
ui-sdk.dev + Tailwind CSS 4), `material3`, `fluent`, `flat`,
`high-contrast` and `rijkshuisstijl` (values from
`@rijkshuisstijl-community/design-tokens` 18, theme lintblauw; the dark
theme maps its dark palette to the same roles).

- **State and setting**: `src/services/usePreset`, the `ui.preset` user
  setting (default `material`; unknown values fall back to it),
  `syncPreset()` in `main.ts` and the gallery sets `data-preset` on
  `<html>`. The branding config has `preset` and `presetLocked`, merged
  into the user setting like `shape` (`withBrandingOverrides`).
- **Definitions in TypeScript** (`presets.ts`): per preset the common
  tokens (radii, border and ring width), the tokens per theme (colours,
  shadows, button colours), a font, Vuetify variables and the density for a
  mouse (`auto` density uses it; a finger still gets `touch`). `css.ts`
  turns them into CSS that `syncPreset` adds once as
  a constructed style sheet, every preset in an
  `@scope ([data-preset='…'])` block, so a `data-preset` on a subtree works
  (the `ui/style/Style/Presets` story) and the nearest one wins.
- **Cascade**: `ui.css` is split into `theme.base` (the defaults),
  `theme.preset` and `theme.options` (`data-border`, `data-button-text`,
  `data-elevation='flat'`). Rules directly in `theme` (the branding
  palette) beat all sublayers, so: defaults < preset < style options <
  brand colours. The branding font and custom style sheets win over the
  preset font.
- **Shape**: a preset sets `--ui-preset-radius-control` and
  `--ui-preset-radius-container`, which the `rounded` shape (and the
  containers of `pill`) use; `square` and `pill` still apply. These
  variables resolve where `data-shape` is, so a preset on a subtree needs a
  `data-shape` on the same element.
  `--ui-preset-radius-item` (menu and list rows),
  `--ui-preset-radius-chip` and `--ui-preset-radius-icon-button` are
  optional.
- **Component tokens**: some design systems differ in more than colour, so
  `--ui-control-border` (inputs, selects, checkboxes; default the container
  border), `--ui-popup-border`, `--ui-card-bg`, `--ui-shadow-card`, `--ui-switch-*`,
  `--ui-segmented-*`, `--ui-toggle-*` and `--ui-button-filled-hover-*` can be set by a preset.
  Their defaults are the look of `material`.
- **Tempo** follows the source of the Tempo app (`web/src/assets/main.css` and
  `web/src/components/ui`), with the Tailwind 4 palette in hex. Only `error`
  and `success` in light are a shade darker, for 4.5:1 text on white. A
  pressed toggle has the grey fill of the checked segmented item, not the
  near-black of a filled button.
- **Vuetify**: the preset colours (hex) also set Vuetify's `--v-theme-*`
  triplets per theme, and the bridge in `ui-vuetify.css` applies the
  radii and border widths for every preset but `material`. The brand
  palette sets the Vuetify primary as well, so it wins over the preset.
- **Tables**: `--ui-table-header-bg`, `--ui-table-header-text` and
  `--ui-table-header-weight` style the header; `--ui-table-hover-bg`,
  `--ui-table-selected-bg` and `--ui-table-selected-indicator` style row
  states. `--ui-table-row-border` and `--ui-table-selected-row-border`
  keep separators visible on both normal and selected rows.
  `--ui-table-editor-bg`, `--ui-table-editor-border` and
  `--ui-table-editor-focus-bg` give inline editors a visible input surface
  and border without changing row sizes. Row surfaces must be opaque so
  pinned cells cover scrolling content. Material keeps its subtle brand
  tint, Tempo and Fluent use neutral row states, Material 3 uses tonal
  surfaces, and Flat keeps borders without elevation. High Contrast adds
  opaque separators and `--ui-table-focus-outline-style: solid`, using the
  shared ring colour and width; other presets use a thin cell underline or
  the input's border.
  Selection, navigation and editing behavior do not change between presets.
  `ui/style/Style/Presets` includes an editable table at each preset's default
  mouse density; `ui/style/Style/Matrix` compares explicit shapes and densities.
  `UiTable` owns header, cell, selection, sticky-column, toolbar and footer
  styling, including the time-series and log tables. Shared table fields in
  `ui/table/fields.css` own editor borders, sizing and focus states. Callers
  provide column metadata and content slots, not `:deep` overrides for the
  renderer. Keep caller CSS limited to domain content layout.
  `sort-locked` keeps the order of the rows and disables the sort buttons,
  as while rows are edited; turning sorting off in the TanStack table leaves
  rows that change unsorted.
- **Limits**: `data-elevation='raised'` does not bring back the shadows of
  `flat`; Roboto (`material3`) Segoe UI (`fluent`) and RijksSans
  (`rijkshuisstijl`, licensed; a branding `font.url` without `family` loads
  it) are not bundled and
  fall back to the system font; `prefers-contrast: more` does not choose
  `high-contrast` yet.
- Tests: `tests/unit/services/usePreset.test.ts` and the `presets` tests in
  `tests/components/ui/Style.spec.ts`.

### Icons (#2418)

- **Keep the MDI webfont** (`@mdi/font`), not an SVG set: FEWS configurators
  can use any `mdi-*` icon, and the WebOC builds names at runtime
  (`toCharacterIcon` → `mdi-alpha-*` / `mdi-numeric-*`), so a tree-shaken set
  of icons known at build time can't be used. The font does not depend on
  Vuetify and stays after it.
- **`UiIcon`** (`src/components/ui/icon`) is the icon component:
  - `name`: `mdi-<name>` renders `<i class="mdi mdi-<name>">` (extra MDI
    classes such as `mdi-spin` are kept); `fews:<resource>` renders an
    `<img>` of the FEWS PI webservice icons resource (`toResourceIcon`).
    Empty and unknown names (and a resource without a webservices URL)
    render an empty box of the same size, so layouts don't shift.
    `parseIconName` in `src/lib/icons` is the one parser.
  - `size`: `sm`, `md` (default) and `lg` follow the density tokens
    `--ui-icon-size-sm`, `--ui-icon-size`, `--ui-icon-size-lg` in `ui.css`
    (16/20/24px for compact and comfortable, 20/24/28px for touch); a number
    is px, another string a CSS length; `inherit` leaves the font size alone.
    The icon is a 1em square like Vuetify's `.v-icon`.
  - `color`: a token (`primary`, `secondary`, `muted`, `disabled`, `error`,
    `warning`, `success`, `info`); without it the glyph is `currentColor`.
    Data colours (series, flags, task run colours) are a `style`.
  - Decorative (`aria-hidden="true"`) unless it has a `label`, which makes
    it `role="img"` with that `aria-label`; an `aria-label` attribute on a
    decorative icon is never read. Icon buttons name the button, not the
    icon.
  - `name` is one or more `mdi-*` classes (`mdi-sync mdi-spin`) or
    `fews:<resource>`, lowercase as in the MDI font. `v-icon` accepted any
    class string; a configured `"mdi mdi-water"` or `"MDI-WATER"` now shows
    an empty box. The configuration docs use names like `mdi-earth`.
- **Migration of `v-icon`**: 128 of the 142 uses are `UiIcon` now; UiSelect
  and UiMenuSubTrigger use it too. Vuetify screens keep Vuetify's sizes
  (they don't follow our density, see above), so migrated icons pass the
  Vuetify size as an `em` length, which Vuetify also uses: `default` =
  `1.5em`, `small` = `1.25em`, `x-small` = `1em`, `large` = `1.75em`; px
  sizes stay px. Vuetify scales icons in text buttons, chips, tabs and button
  toggles by 6/7 (`--v-icon-size-multiplier`), so icons there get
  `calc(<size> * 6 / 7)`. Not in icon buttons (`.v-btn--icon`), which keep
  the full size; a slot can make a `v-btn` an icon button without an `icon`
  prop (the `#close` slot of `v-alert` sets `icon: '$close'` as a default),
  so check the rendered class, not the template. When the container is migrated, drop the size (or
  use `sm`/`lg`) so the icon follows the density. Left as `v-icon` (14):
  - clickable icons, which Vuetify renders with `role="button"` and
    `tabindex`, and icons that are a `v-menu` activator: they need a real
    button first (LogSidePanelComponent, TaskRunSummary follow bell,
    ImportExportStatusSummary info, DataDownloadDisplayComponent calendars);
  - Vuetify palette colours that have no token (`grey`,
    `yellow-darken-1`, `grey-lighten-2`, `light-green-lighten-3`):
    TaskRunItem, TaskRunSummary status, MicroFrontendOverview status;
  - `start` icons in chips, whose margins depend on the chip size
    (BoundingBoxControl, CoordinateSelectorControl, CopyUrlLink,
    SharedRequestsSidePanel);
  - the sort icons of `v-data-table` header slots, which are Vuetify aliases
    (`$sortAsc`) (ProductsBrowserTable, TimeSeriesTable). They go with the
    table (TanStack Table).
- **Vuetify bridge** (until Vuetify is removed):
  - Vuetify list items dim the `.v-icon` in their prepend and append slots
    and size the gap to the title from it. `ui-vuetify.css` gives
    `[data-name='ui-icon']` the same rules (medium emphasis, full opacity
    when active, the 32px/20px spacer). Resource icons are images and are
    not dimmed, as before. Unlike `.v-icon`, UiIcon doesn't get Vuetify's
    `forced-colors` (Windows high contrast) colour for icons in active list
    items; it keeps `currentColor`, which the forced-colors text colour
    already sets.
  - Vuetify icon props (`prepend-icon`, `append-icon`, `<v-btn icon>`, …)
    still go through Vuetify's icon sets. `mdi-*` uses Vuetify's own `mdi`
    class set (the same font). The `fews` set (`src/plugins/resourceIconSet.ts`)
    renders `UiIcon` with `size="inherit"`, so Vuetify's classes size it and
    the resource URL logic exists once; `ResourceIcon.vue` is gone. The set
    goes with Vuetify.
- **MapLibre controls** keep their CSS `::before` MDI glyphs in
  `src/assets/maplibre-override.css`. They are 22px in 29px controls, not one
  of the icon sizes, so they stay until the controls are restyled (#2429).
- **Loading**: a build plugin (`mdiFontPreload` in `vite.shared.ts`) adds a
  `<link rel="preload">` for the woff2 font, with the URL of the `@font-face`
  (including its `?v=` query, otherwise the font loads twice), to the pages
  whose style sheets use it. `font-display` stays the browser default: it
  hides the private-use glyphs for up to 3s instead of drawing fallback
  boxes, which is what `block` would do as well.
- Tests: `tests/unit/lib/icons.test.ts` (name parsing, sizes),
  `tests/unit/components/UiIcon.test.ts` (glyph class, resource URL,
  ARIA, colour), `tests/components/ui/UiIcon.spec.ts` (the `ui/icon/UiIcon`
  stories: webfont glyph, resource image, sizes per density, decorative vs
  labelled, `currentColor` in both themes).

### Locale and translations (#2419)

- **vue-i18n is the only source of the app locale and texts.** The
  `ui.locale` user setting (`App.vue`) and `VITE_I18N_LOCALE` (bootstrap)
  set `i18n.global.locale` through `setI18nLanguage`.
- **No `createVueI18nAdapter`.** Vuetify uses its own locale adapter, and
  `syncVuetifyLocale` (`src/plugins/vuetifyLocale.ts`, called in
  `src/plugins/vuetify.ts`) sets its `current` locale and messages from
  vue-i18n. The `$vuetify` messages are still loaded into vue-i18n
  (`loadLocale`), so WebResources translations (`locales/<language>.json`)
  can still override Vuetify texts. Vuetify's English messages are the
  fallback, so a missing key never shows the raw key. vue-i18n's
  `setLocaleMessage` mutates the messages object in place, so watching
  `messages` does not fire; `i18n.ts` increases `localeMessagesRevision`
  whenever it sets messages and the sync watches that. Always set messages
  through `i18n.ts`, not `i18n.global.setLocaleMessage` directly.
- Through Vuetify's locale, the remaining `v-date-picker`, `v-date-input`
  (date adapter locale, e.g. `de` → `de-DE`), `v-number-input` (decimal and
  group separators), data tables and pagination follow the app locale.
- Vuetify only translates `$vuetify.*` keys now; it no longer passes other
  strings in text props (`no-data-text`, …) through vue-i18n. Pass
  translated text with `t()`, as the app already does.
- **Ui components** have no built-in texts: labels, placeholders and
  `aria-label`s are props, translated by the caller, or come from
  `useI18n().t` inside the component. Locale-aware `@ui-sdk/vue` parts
  (`DatePicker`, `Calendar`, `DateInput`, `NumberInput`) get
  `:locale="locale"` from `useI18n()`; don't rely on their browser
  default. Format dates in the display time zone with `useDisplayDateFormat`.
- When Vuetify is removed (#2443), drop `vuetifyLocale.ts`, the `$vuetify`
  loading in `loadLocale` and `localeMessagesRevision`.
- Tests: `tests/unit/plugins/vuetifyLocale.test.ts`.

### Base primitives (#2420)

Our replacements for the most used presentational Vuetify parts, in
`src/components/ui/*`. They use the density, shape, style and theme tokens
only, so they work in both themes, every density and every shape. Stories:
`button/UiButton`, `chip/UiChip`, `badge/UiBadge`, `divider/UiDivider`,
`progress/UiProgress`, `skeleton/UiSkeleton`, `alert/UiAlert`. Tests:
`tests/components/ui/UiPrimitives.spec.ts`,
`tests/unit/components/UiPrimitives.test.ts`. Migrating the call sites is
not part of this; that happens per feature (#2411).

- **Buttons.** `UiButton` (text label, optional `prepend-icon` /
  `append-icon`) and `UiIconButton` (only an icon; `label` is required and
  is its accessible name) share `ButtonBase` on the ui-sdk.dev `Button`.
  Variants `filled`, `tonal`, `outlined`, `text` (Vuetify `flat`/`elevated`
  → `filled`, `plain` → `text`); `color` is not a prop: brands restyle a
  variant through `--ui-button-*`. Sizes: `md` follows
  `--ui-control-height`, `sm` (Vuetify `small`/`x-small`, `density="compact"`)
  `--ui-control-height-sm`. Icon buttons are round, square with the square
  shape. `loading` shows a spinner over the content (which keeps its width
  and accessible name), sets `aria-busy` and keeps the button focusable but
  inert; a Promise from `@click` does the same through `data-pending`.
  `active` tints the button (Vuetify `active`).
- **Touch targets.** Small buttons, icon buttons and interactive chips are
  drawn below 44px for touch (`--ui-control-height-sm` 32px,
  `--ui-chip-height` 32px) but get an invisible `::before` hit area of
  `--ui-target-size` (44px for touch, 0 for a mouse), so rows of them stay
  compact without missed taps. In a bar that is 44px high for touch the size
  `bar` (`--ui-control-height-bar`) is drawn as high as the bar; for a mouse
  it is the same as `sm`.
- **Groups.** `UiButtonGroup` (`role="group"`, default `outlined`) and
  `UiToggleGroup` + `UiToggle` (ui-sdk.dev `ToggleGroup`: one tab stop,
  arrow keys) set the variant and size of their buttons and own the outer
  corners; neighbours share their border. `UiToggleGroup` v-model is one
  value or null, or a list with `multiple`; `mandatory` maps to
  `deselectable: false`. A pressed toggle looks like a filled button
  (`--ui-toggle-pressed-*`; Tempo uses its grey selected fill): a
  tint alone does not tell the state at 3:1. Toggles with only an icon need a `label`.
- **Chips.** `UiChip` is static text, or a `Toggle` inside `UiChipGroup`
  (v-model like `UiToggleGroup`; `column` wraps). Pressed chips are filled
  and show a check mark, so the state does not depend on colour alone.
  Variants `tonal` (default), `filled`, `outlined`, `text`; `color` is a
  token or any CSS colour (data colours of parameters and statuses), with
  white text on a filled custom colour. Tinted text is mixed 60% with
  `--ui-contrast` to keep it readable. `square` (Vuetify `label`) uses the
  control radius instead of `--ui-radius-chip`.
- **Badge.** `UiBadge` shows `content` (`max` → `99+`), a `dot`, or
  `inline` after its content. The mark is `aria-hidden`; `label` adds the
  meaning for screen readers.
- **Divider, spacer, label.** `UiDivider` is the ui-sdk.dev `Separator`
  (`vertical`, `decorative`), `--ui-border-width` thick. `UiSpacer` is a
  `tw:grow` element; in our own markup prefer `tw:grow` / `tw:ms-auto`.
  `UiLabel` is the ui-sdk.dev `Label` (native `<label>`).
- **Progress and skeleton.** `UiProgressCircular` (sizes as `UiIcon`,
  currentColor by default) and `UiProgressLinear` (ui-sdk.dev `Progress`)
  are indeterminate without a `value`. With a `label` they are a
  `progressbar`; without one decorative, e.g. inside a busy button.
  `UiSkeleton` types `text`, `heading`, `list-item`, `list-item-two-line`,
  `image`. Animations stop for `prefers-reduced-motion`.
- **Alert.** `UiAlert` types `info`, `success`, `warning`, `error` with
  Vuetify's icons (`icon` overrides, `:icon="false"` hides); variants
  `filled` (default, as Vuetify), `tonal`, `outlined`. Errors and warnings
  are `role="alert"`, the others `role="status"`. `closable` adds a close
  button (label `common.close`), v-model hides it and `close` is emitted.
- **No component** for `v-img` (a native `<img>` with `alt`,
  `tw:object-cover`/`tw:object-contain` and `loading="lazy"`) and `v-hover`
  (CSS `:hover`/`group-hover:`; ui-sdk.dev has no image component).
- New tokens in `src/styles/ui.css`: `--ui-control-height-sm`,
  `--ui-control-px-sm`, `--ui-chip-height`, `--ui-target-size` (density),
  `--ui-radius-chip`, `--ui-radius-icon-button` (shape),
  `--ui-button-tonal-bg`, `--ui-button-tonal-text` (style), `--ui-active-text`
  (brand text on `--ui-active`, readable in both themes).
- `tests/unit/components/UiPrimitivesAgent.test.ts` drives the primitives
  through the ui-sdk.dev agent API in strict mode: every control has a name
  and can be operated without the DOM.

### Overlays (#2421)

Menus, tooltips, dialogs, popovers and toasts on the ui-sdk.dev components,
in `src/components/ui/{menu,tooltip,dialog,popover,toast}`. They open in the
top layer (`popover`/`<dialog>`), so no `z-index` or teleport is needed and
the theme tokens of the page still apply. Stories: `menu/UiMenu`
(`NestedData`), `tooltip/UiTooltip`, `dialog/UiDialog`,
`popover/UiPopover`, `toast/UiToast`. Tests:
`tests/components/ui/UiOverlays.spec.ts`,
`tests/unit/components/UiOverlays.test.ts`. Migrating the call sites is not
part of this; that happens per feature (#2411), as for #2420.

- **Positioning.** Menus, submenus, tooltips and popovers are anchored by
  ui-sdk.dev: `side`/`align`/`sideOffset`, flipped and shifted to stay
  `collision-padding` (8px) inside the window. Popups grow from their anchor
  (`--transform-origin`, shared `popupMotionClasses`); animations stop for
  `prefers-reduced-motion`.
- **Dismissal and focus.** All overlays close on Escape and return focus to
  their trigger; menus, tooltips, popovers and modal dialogs also close on a
  press outside (a `modal=false` dialog does not). Dialogs are modal (focus
  trapped, page inert, scrim `--ui-scrim`); `persistent` ignores Escape and
  outside presses (Vuetify `persistent`), `closable` shows the close button
  (`common.close`), `initial-focus` picks the first focused element. Dialogs
  nest: Escape closes the top one only. `UiDialogClose`/`UiPopoverClose`
  (`#render`) close from a button in the content; `@closed` fires after the
  closing animation.
- **Full-screen dialogs.** `fullscreen` is `true`, `false` or `auto`
  (default): full screen in windows narrower than `md` (768px), and in
  windows lower than 500px with a coarse pointer (a phone in landscape).
  The full-screen dialog uses the visual viewport height and the safe-area
  insets, so the on-screen keyboard and notches do not hide its actions;
  the header and actions stay, the body scrolls. Windowed dialogs are
  `max-width` (default 560px) wide.
- **Menus.** `UiMenu*` (prototyped in #2413) for hand-written menus;
  `UiNestedMenu` renders a tree of `UiMenuNode`s, the shape of
  `ColumnItem` of `HierarchicalMenu`, with submenus (hover, ArrowRight/Left),
  router links (`to`, a real `<a href>` so modifier clicks open a tab),
  external links (`href`, `target`) and actions (`@select`). Menus stay
  popovers on phones (ui-sdk.dev `presentation="auto"` sheets are not used
  yet). `UiMenuCheckboxItem` (`v-model:checked`) is a choice that is on or off
  by itself; the menu stays open to change several.
- **Tooltips.** `UiTooltip` opens after `delay` (500ms, Vuetify's default
  hover delay) on hover, at once on keyboard focus, closes on Escape and is
  `aria-describedby` of its trigger. On touch it keeps the long press of
  #2417 (`tooltip/longPress.ts`, the same rules as
  `plugins/tooltipTouch.ts`); `toggleable` tooltips open with a tap (an info
  button). Colours: new `--ui-surface-variant` / `--ui-on-surface-variant`
  tokens (Vuetify's `surface-variant`; in the dark theme lighter, `#a3a3a3`
  on `#121212`, for 4.5:1 contrast).
- **Popovers.** `UiPopover` is non-modal by default (focus moves into it,
  the page stays usable); `modal` traps focus. Its default slot gets `close`. Use it
  for `v-menu`s that hold forms or filters.
- **Toasts.** `toast(...)`, `toast.success/info/warning/error/loading`,
  `toast.promise` (ui-sdk.dev `createToaster`, 5s by default) and one
  `UiToastRegion` in the app layout: a labelled region
  (`common.notifications`) at the bottom start, above the on-screen keyboard
  and inside the safe area, at most 3 visible, swipe to dismiss, an
  optional action and cancel button. Types are coloured like a filled
  `UiAlert`. The `Alerts` store and `Alerts.vue` stay until the call sites
  move (#2411).
- `UiIconButton`'s `tooltip` prop (on by default, turn it off inside a
  `UiTooltip`) is still a `title`; wrapping it in
  `UiTooltip` is left to the migration, with the checkbox/radio menu items.
- **Display tabs** (`DisplayTabs`) are links in a `<nav>`, not a `tablist`:
  each one is a `RouterLink` with `buttonClasses`, named by the title of its
  display, with `aria-current="page"` on the current one.
  They show names on desktop when these fit, else only icons; on phones
  they are links in a `UiMenu` under the title of the node.

### Lists, tree and virtual scroll (#2422)

Lists, a tree, virtual scrolling and a timeline in
`src/components/ui/{list,tree,virtual,timeline}`. Stories: `list/UiList`,
`tree/UiTree`, `virtual/UiVirtualList`, `timeline/UiTimeline`. Tests:
`tests/components/ui/UiLists.spec.ts`, `tests/unit/components/UiLists.test.ts`.
Call sites move per feature (#2411), as for #2420 and #2421.

The three `UiList` variants (open risk 3):

- **Static** (`UiList` + `UiListItem`, `UiListSubheader`): a `<ul>` of rows
  with a title, subtitle and icons or slots. No behaviour; the row height
  and padding follow the density tokens, the corners the shape.
- **Navigation** (`UiList nav`): items with `to` are router links (a real
  `<a href>`, active on their route with `aria-current="page"`, `exact` for
  the exact route), `href` plain links, items with `@click` buttons. The
  list is one tab stop; the arrow keys, Home and End move between the items
  (roving focus, `list/roving.ts`, no wrap); the tab stop is the item last
  focused, else the active one. `UiListGroup` shows and hides nested items
  (`Collapsible`, `v-model:open`), indented one level.
- **Selection** (`UiListbox`): ui-sdk.dev `Listbox`, `v-model` one value or
  an array with `multiple`. Options come as `items` (with groups and
  separators) or `UiListboxItem`s; a check mark or checkbox shows the
  selection. Focus wraps and skips disabled options; typing finds an option.
  Replaces `v-list` with `v-model:selected` and `v-item-group`.

- **Virtual scroll.** `useVirtualizer` wraps ui-sdk.dev `createVirtualizer`:
  rows are measured (so they may differ in height), the focused row stays
  rendered, `onEnd` loads more. `UiVirtualList` (in place of
  `v-virtual-scroll`) renders a slot per row with `role="list"` and
  `aria-setsize`/`aria-posinset`; with `nav` it has the roving focus of a
  nav list over all rows, scrolling rows into view. `UiListbox virtual` and
  `UiTree virtual` render only the options or rows in view; they need a
  `height` or `max-height`.
- **Scroll marks.** `UiScrollMarks` (`ui/scroll-marks`) puts marks in the
  start margin of a long list, one for each of its sections: the days of a
  log, the first letters of a list of names. They are grouped halfway the
  height, not at their place along the scrollbar, so that they are easy to
  compare and to reach. Hover or keyboard focus lengthens a mark with the two
  on either side and shows its label, a press scrolls there and points out the
  row; buttons above and below, which show on hover, go to the previous and
  next section. ui-sdk.dev has no such component, and its virtualizer only
  tells the position of rendered rows: `offsetOf` of `useVirtualizer` adds up
  the measured and estimated heights. When not all marks fit, `priority` tells
  which go first. They are neutral (`muted`), and faint for sections out of
  view, deliberately below 3:1: they add to the scrollbar. A `color` on a
  section can point out a special one, such as an error. On touch the marks
  only show, as targets of 44px would cover the list; there the section at the
  top of the view is named while scrolling. A section that is `strong` has a
  longer and thicker mark, so that not only its colour tells: a day with a
  problem in the time series table. A strong mark is not dimmed while
  its section is out of view, and its colour is mixed with `--ui-contrast`:
  it has a contrast of at least 3:1 with the surface in both themes. The
  card of a mark wraps a long `detail`; keep the detail short all the same,
  it is also the name of the mark for a screen reader. `v-model:shown` tells whether there are
  marks, for a margin that is only there with them, and `inset` is the height
  of a header that stays in view over the rows. In a `UiTable` the marks go in
  its slot `marks`, with `marks-room` for the margin of 24px left of the
  table; the slot gives the `list` and the `headerHeight` for the marks, also
  for a table that is not virtualized. An `ownColor` is for a colour from the
  configuration, such as that of a threshold level: it is drawn as it is, with
  an edge. Sections are rows: to go to a
  cell, `focusCell(index, columnId)` of the table scrolls both ways.
- **Tree.** `UiTree` (ui-sdk.dev `Tree`, in place of `v-treeview` and nested
  `v-list-group`s): `v-model:value`, `v-model:expanded`, `v-model:checked`;
  `mode` none/single/multiple; `checkable` with a mixed state on branches
  (`checkStrategy`); `loadChildren` for lazy branches (`children: []`);
  items with `to`/`href` are links (modifier and middle clicks open a tab).
  `current` marks the item of the page and expands its ancestors. Slots
  `prepend`, `label`, `append` get the item and its state.
- **Timeline.** `UiTimeline` + `UiTimelineItem` (ui-sdk.dev `Timeline`, in
  place of `v-timeline`): a marker (a dot in a colour token, or an icon), a
  title that names the event, a `<time>`, a description and an `append`
  slot for actions. One tab stop, arrow keys between events; `status`
  marks steps complete, current or upcoming; `feed` for a log that loads as
  it scrolls.
- Keyboard focus draws the ring inside the row, so neighbouring rows and
  scroll containers do not clip it.

### Layout and containers (#2426)

App shell, drawer, toolbar, tabs, expansion panels, card, sheet and a theme
provider in `src/components/ui/{layout,drawer,toolbar,tabs,expansion,card,theme}`.
Stories: `layout/UiLayout`, `drawer/UiNavigationDrawer`, `toolbar/UiToolbar`,
`tabs/UiTabs`, `expansion/UiExpansionPanels`, `card/UiCard`,
`theme/UiThemeProvider`. Tests: `tests/components/ui/UiLayout.spec.ts`,
`tests/unit/components/UiLayout.test.ts`. Call sites move per feature
(#2431 and later), as for #2420–#2422. New tokens in `ui.css`:
`--ui-surface-light` (`tw:bg-surface-light`, the app bar and tonal cards)
and `--ui-toolbar-height` (40/48/56px at compact/comfortable/touch).

- **App shell.** `UiLayout` (in place of `v-app`/`v-layout`) is a flex box:
  a column with header and footer, or a row with `UiNavigationDrawer`s and
  `UiMain` (`<main>`, the scroll container). No measured layout as in
  Vuetify: the drawers take space in the flow, so nothing is positioned
  over the content and no `app` prop is needed. `UiFooter` is a `<footer>`
  bar; `UiSpacer` pushes content apart.
- **Resizable split.** `UiSplitView` puts a side next to the main content
  with a handle between them (the ui-sdk.dev `Resizable`), for the side panels
  and the time series window. It drives the library as a controlled component
  instead of with `auto-save-id`: that stores percentages, and a side panel
  must keep its width in px when the window changes size. The panes go through
  `SlotScope`, so they don't render again on each frame of a drag.
- **Navigation drawer.** `UiNavigationDrawer`: `v-model:open` (not
  `v-model`, as for the other Ui overlays), `location` start/end (logical,
  so it follows RTL), `width`, `rail` + `railWidth` with `expandOnHover`
  (expands over the content on hover and keyboard focus, without moving
  it), and `temporary` (a modal ui-sdk.dev `Drawer` with a backdrop, focus
  trap, Escape and focus return; needs a `label`). Without `temporary` the
  drawer is part of the layout and a closed drawer is `inert`. Vuetify's
  `mobile` breakpoint becomes `:temporary="isMobile"` at the call site.
  Not ported: `floating`, `scrim`, `touchless` (swipe), `permanent` (the
  default), `absolute`.
- **Toolbar.** `UiToolbar` is a bar (`v-toolbar`, `v-app-bar`) with
  `prepend`, `title`, default and `append` slots; height from the density
  token, `color` surface-light/surface/transparent, `border`; no `density`
  or `height` props. The controls in it are separate tab stops, as in
  Vuetify. `UiToolbarItems` (`v-toolbar-items`) is a ui-sdk.dev `Toolbar`:
  `role="toolbar"` with a required `label`, one tab stop, arrow keys between
  `UiToolbarButton`s, toggle groups and inputs; `orientation`, `loop`.
- **Tabs and window.** `UiTabs` (ui-sdk.dev `Tabs`) takes `items` or
  `UiTab`s in `#tabs` and `UiTabPanel`s as content: `v-model` the value
  (a `null` model is set to the first enabled tab, so a shared `UiWindow`
  shows the same item), arrow keys, Home/End, automatic or
  `activation="manual"`, `orientation`, `align`, `stacked` icons, an
  animated indicator. Panels mount lazily, `keepMounted` keeps them.
  `UiWindow` + `UiWindowItem` (`v-window`) show one item by `v-model`
  without tabs (steppers, wizards). Not ported: tab colours/variants,
  `v-slide-group` arrows (tabs wrap or scroll), window arrows and
  transitions.
- **Expansion panels.** `UiExpansionPanels` + `UiExpansionPanel` (ui-sdk.dev
  `Accordion`): `v-model` one value or null, an array with `multiple`;
  headers are buttons in a heading (`headingLevel`), with `title`, `text`,
  `prependIcon` or slots; the height animates (none with reduced motion).
  The panels look like Vuetify's `accordion` variant; no `popout` or
  `inset`. Per the APG the arrow keys do not move between headers.
- **Card and sheet.** `UiCard` (`variant` elevated/outlined/flat/tonal,
  `title`, `subtitle`, `prependIcon`, `text`, `#append`, `#actions`,
  `loading`) or composed with `UiCardTitle`, `UiCardSubtitle`, `UiCardText`,
  `UiCardActions`. A card is not interactive: no `to`, `href` or click
  ripple; put a button or link in it or wrap it. `UiSheet` is a surface
  (`variant`, `color`, `rounded`). Colours other than the surfaces are not
  ported; status colours belong to `UiAlert`/`UiChip`.
- **Theme provider.** `UiThemeProvider theme="dark"` sets `data-theme` and
  `v-theme--dark` on a wrapper, so the Ui components and Tailwind tokens in
  it use that theme (`withBackground` paints the background). Vuetify
  components take their theme from injection, not the DOM: inside the
  provider they need a `v-theme-provider` until they are migrated.
- **Grid.** No `UiContainer`/`UiRow`/`UiCol`: Tailwind grid and flex. A
  container is `tw:mx-auto tw:w-full tw:max-w-screen-xl tw:p-4`, a row
  `tw:grid tw:grid-cols-12 tw:gap-4`, a column `tw:col-span-12
  tw:md:col-span-6` (`cols="12" md="6"`); `v-col` without size is
  `tw:grow` in a `tw:flex` row. Tailwind breakpoints (sm 640, md 768,
  lg 1024, xl 1280px) differ from Vuetify's (600/960/1280/1920px). Story:
  `layout/UiLayout` Grid.

### Form inputs and validation (#2423)

Form controls, shared field wrapper and validation in
`src/components/ui/{field,select}`. Stories: `field/UiTextField`,
`field/UiFormControls`, `select/UiSelect`. Tests:
`tests/components/ui/UiField.spec.ts`, `tests/components/ui/UiSelect.spec.ts`,
`tests/unit/components/UiField.test.ts`,
`tests/unit/components/UiFieldLocale.test.ts`. Call sites move per feature
(#2411), as for #2420, #2421 and #2422.

- **Shared field wrapper.** `UiField` wraps ui-sdk.dev `Field`,
  `FieldLabel`, `FieldDescription` and `FieldError`: optional `label` (or
  `aria-label` on label-less controls), `hint`, `density`, and externally
  supplied `errors` (e.g. JSON Forms errors for #2428), trimmed and
  deduplicated with rule errors. Native `<input>`/`<textarea>`/`<button>`
  resets are explicit because Tailwind preflight is disabled.
- **Validation rules and `UiForm`.** `validation.ts` (`useFieldValidation`,
  `evaluateRules`, `normalizeErrors`) and `UiForm` (`<form novalidate>`)
  provide a Vuetify-compatible `:rules` API (`(value) => boolean | string |
  Promise<boolean | string>`), `validateOn` (`input`, `blur`, `submit`),
  `v-model` validity, and exposed `validate()`, `reset()` and
  `resetValidation()`.
- **Inputs.** `UiTextField` (`Input`/`InputGroup`/`InputClear`,
  `prependIcon`/`appendIcon`, `clearable`, `readonly`), `UiTextarea`
  (`Textarea`, `autoResize`, `clearable`), `UiNumberField` (`NumberInput`,
  keeps partially typed decimals like `0.`, `0.0`, `0.001` and `-` while
  typing per #888), `UiCheckbox` (`Checkbox`), `UiSwitch` (`Switch`),
  `UiSlider` (`Slider`, single or range, with `track` and `thumb` slots for
  ticks and labels), `UiFileInput` (`FileInput`,
  compact trigger or dropzone), `UiColorPicker` (`ColorPicker`, area,
  hue/alpha sliders, hex input, swatches).
- **Select and autocomplete.** `UiSelect` (`Select`) and `UiAutocomplete`
  (`Combobox`) support single and `multiple` selection, chips (removable in
  `UiAutocomplete`), `clearable`, filtering/search, `createAgent()` actions
  and `virtualized` option lists via `VirtualOptionList` on
  `useVirtualizer` (`createVirtualizer`). Virtual rows are positioned with
  `rowStyle` from `ui/virtual`, as in `UiListbox` and `UiTree`. Selected
  values are plain chips (`selectChipClasses`, chip tokens), not `UiChip`,
  which is a toggle button.
- **Texts and locale.** Default labels (clear, increase/decrease, file
  input texts, empty text, …) come from `t('common.…')`; props override
  them. `UiNumberField` formats in the app locale unless `locale` is set.
- **Typed numbers.** `UiNumberField` reads typed text itself, because ui-sdk
  drops characters it does not know ("12,5" becomes 125 in English) and
  rounds to the step, which is 1 without a `step`. The rule: the decimal sign
  the field shows, group separators only where the field writes them or none
  at all, and nothing else (`field/numberText.ts`). Other text stays in the
  field with an error, and the value goes back to what it was. A step is only
  for stepping. A number out of range goes to the limit when the field is
  left. A number with more digits than can be stored exactly is an error.
  ui-sdk gets every typed text, or it would write its own text over it.
  With `asTyped`, for a caller that validates (the number control of JSON
  Forms), the number is passed on as typed, and unreadable text gives `NaN`.
  Use `:format="{ maximumFractionDigits: 0 }"` for whole numbers.

### Date/time inputs and pickers (#2424)

Date, time, date-time and period/range controls in
`src/components/ui/date-time`. Stories: `date-time/UiDateTime` (`Inputs`,
`Pickers`, `DateTimePicker`, `DateTimeRangePicker`, `PeriodPicker`).
Tests: `tests/components/ui/UiDateTime.spec.ts`,
`tests/unit/components/UiDateTime.test.ts`,
`tests/unit/components/UiFieldLocale.test.ts`. Call sites move per feature
(#2411).

- **Time zones.** `conversion.ts` bridges WebOC `Date`
  instants and `src/lib/date/timeZone.ts` (`getDisplayTimeZone()`, Luxon)
  with ui-sdk.dev's zone-less ISO strings (`YYYY-MM-DD`, `HH:mm[:ss]`,
  `YYYY-MM-DDTHH:mm[:ss]`), and compares instants (`isSameInstant`) so
  programmatic updates never trigger reactivity loops.
- **Inputs and pickers.** `UiCalendar` (`Calendar`, single/multiple/range,
  month/year selects), `UiDateInput` (`DateInput`), `UiTimeInput`
  (`TimeInput`), `UiDatePicker` (`DatePicker`, single and range with
  `presets` and sheet/popover presentation), `UiDateTimePicker` (unified
  app-wide date-time picker per #1286 with `min`/`max`, `#prepend`/`#append`
  slots for What-if step buttons in #2428, `hints`, external `errors`, and
  optional time-zone badge), `UiDateTimeRangePicker` (start/end date-time
  range with calendar range + start/end time popover and presets), and
  `UiPeriodPicker` (day/month/year range selection for time-control).
- **Native pickers on touch.** `nativeOnTouch` defaults to `'auto'` and
  renders native `<input type="date" | "time" | "datetime-local">` when
  `density === 'touch'` (or global `useDensity().isTouch`).
- **Texts and locale.** Components format in the app locale
  (`useAppLocale`) unless `locale` is set. Default labels (open calendar,
  previous/next month, start/end date, …) come from `t('common.…')`; props
  override them.
- **Period grid.** `period.ts` holds the pure grid, range and keyboard logic
  of `UiPeriodPicker`, unit tested without a DOM.

### Time control and user settings (#2439)

`src/components/time-control` and `src/components/user-settings` use only
the ui library. Stories: `time-control/TimeControl` and
`user-settings/UserSettings`; tests:
`tests/components/TimeControlUserSettings.spec.ts` and
`tests/unit/components/IntervalSelector.test.ts`.

- **Popover, not a menu.** The time control and the quick settings hold
  form controls (lists, toggles, a calendar, switches), so they are a
  `UiPopover` and not a `role="menu"`. On phones (below `sm`, as before) the
  time control is a fullscreen `UiDialog`. `UiPopover` got a `maxWidth`
  prop (`--ui-popover-max-width`, default 24rem) for the 40rem time control.
- **Period picker.** `PeriodRangePicker` and `PeriodRangeGrid` are replaced
  by `UiPeriodPicker` (#2424), with ISO dates in the display time zone. In
  all three units (days, months and years) a custom period is applied after
  the second press: `UiCalendar` in range mode and the period grid only
  emit a complete range. Pressing the same cell twice gives a single day,
  month or year. Before, the first press applied that single day, month or
  year at once and a second press extended it. Restoring that is open: it
  needs `UiPeriodPicker` to report the pending start (for example a
  `pending` event), which `onPickerUpdate` in `TimeControlMenu` would apply
  as a period of one unit.
- **Typed period (#1286).** `PeriodRow` has two `UiDateInput`s, always filled
  with the period in use, and buttons that move by its length (`stepPeriod`).
  What is typed is a draft (`usePeriodDraft`) until Enter or Apply; several
  steps in a row are one choice, after a pause. The end is exclusive: whole
  days end at 00:00 of the next day and are the same period as in the
  calendar. The popover still opens at the selected entry of the list.
- **Time zone and sync status.** The time zone is a menu of radio items
  (`MenuRadioGroup`), closed on a pick. The sync status is a button with a
  `toggleable` tooltip, so its explanation is also reachable on touch.
  Visible text is part of every accessible name (axe
  `label-content-name-mismatch`), e.g. "Time control 12:34 CET".
- **Settings rows.** A setting with fewer than four options is a
  `UiToggleGroup` in the quick settings (icons named by their tooltip, short
  texts described by it), otherwise and in the dialog a `UiSelect` with the
  icon of the selected option; booleans are a `UiSwitch`; the favourite star
  is a toggle button (`aria-pressed`). Groups are `<section>`s with a heading.
- **Theme, density and branding settings.** `ui.theme` (#2415),
  `ui.density` (#2417), `ui.shape` (#2453) and `ui.preset` (#2470) are the
  user settings for the look; the branding config sets or locks their
  defaults (#2416). Border, elevation and button text stay branding-only,
  as decided in #2453.
- **Tailwind sources.** `ui.css` scans all of `src`. It used to list the
  migrated folders one by one, so classes used only in a folder that was not
  listed were not generated.
- `chipClasses` and `chipInteractiveClasses` moved from `UiChip` to
  `chip/chip.ts`, so buttons that look like a chip (the time zone and sync
  status) share them.

### JSON Forms renderers (#2428)

The What-if form (`WhatIfDisplay.vue`) renders `<json-forms>` with our own
renderer set in `src/components/ui/jsonforms` instead of
`@jsonforms/vue-vuetify`, which is removed. `@jsonforms/core` and
`@jsonforms/vue` stay. Story: `jsonforms/JsonForms` (`Nested`, `WhatIf`,
`Arrays`). Tests: `tests/components/ui/JsonForms.spec.ts`,
`tests/unit/components/JsonFormsRenderers.test.ts`,
`src/lib/whatif/dateTime.test.ts`, `src/lib/whatif/utils.test.ts`.

- **Renderers** (`uiRenderers`, ranks in `testers.ts`): string
  (`options.multi` → `UiTextarea`), number and integer (`UiNumberField`,
  #888), boolean (`UiCheckbox`, `options.toggle` → `UiSwitch`), enum and
  oneOf (`UiSelect`), multi-select enum (unique array of enum values),
  date, time, date-time (`UiDateTimePicker`, #1286), nested objects and
  arrays (list with add, move and remove); vertical, horizontal, group,
  categorization and label elements. Anything else gets a visible
  notice (`FallbackRenderer`) instead of nothing.
- **Layouts** dispatch their children with `DispatchRenderer`, so any
  nesting works. Groups and nested objects are fieldsets; their depth
  (provide/inject) sets the heading level (h3…) and the look: a frame, a
  rule at the start, then only an indent from depth 3. Horizontal layouts
  are a grid that stacks below a container width of 28rem (`@container`),
  so it also works in the narrow What-if panel. Categorizations are tabs,
  or steps with `options.variant: "stepper"`; hidden categories are left
  out and tabs of categories with errors show an error icon.
- **Validation model unchanged**: `validation-mode="NoValidation"` with
  `additional-errors` from `getErrorsForProperties`, shown through
  `UiField`. It now validates nested objects, so `instancePath` matches the
  nested data path, and puts required errors on the parent object with
  `missingProperty`, as Ajv does, so JSON Forms shows them on the control.
- **Ajv must be raw.** JSON Forms keeps `core.ajv` in reactive `data()`;
  a proxied Ajv breaks its code generation the first time a rule
  condition is compiled. Pass `createJsonFormsAjv()` (`markRaw`).
- **Date-time** keeps the What-if behaviour of the old
  `CustomDateTimeControl`: alignment to the cardinal time step, stepping
  buttons, the relative view period around `whatIfReferenceTime`, and hints.
  The pure helpers are in `src/lib/whatif/dateTime.ts`.
- Labels of required properties keep the asterisk (`uiJsonFormsConfig`,
  `hideRequiredAsterisk` hides it). Texts of the renderers are under
  `jsonForms.*` in the locales.

### Package for micro frontends (#2442)

Micro frontends no longer use Vuetify. They use our components from the npm
package `@deltares/fews-web-oc-ui`, which the WebOC also shares at runtime
through Module Federation. Usage: `packages/ui/README.md`.

- **The source stays in `src/components/ui`.** `packages/ui` has only the
  public entry (`src/index.ts`, explicit exports), the build and the tests.
  In the WebOC the package name resolves to that entry, so host and package
  can't differ. Left out for now: `jsonforms`, `layout` and `drawer`.
- **No app code in the components.** They read the locale, texts, display
  time zone, time of now (`now`), touch density and FEWS icon URL from
  `ui/config` (`configureUi`); `src/plugins/ui.ts` connects it to the WebOC. The router
  comes from the Vue app, if it has one. `build/boundary.ts` fails the
  package build, and `tests/unit/lib/uiPackage.test.ts` the unit tests, when
  the entry reaches a module of the app.
- **Texts are injected, vue-i18n is not shared.** As a peer dependency every
  remote would need vue-i18n and its plugin, only for a few labels, and
  `useI18n()` throws without them. Instead `translate` asks the app first (in
  the WebOC including the overrides of an organisation), then the package's
  own English and German texts.
- **One shared singleton.** The configuration and the toasts are module
  state, so there must be one copy in a page. ui-sdk, TanStack Table and
  Luxon come with the package and are not shared separately. The ui-sdk
  version is exact, as long as it is a beta.
- **One style sheet in the cascade layer `fews-web-oc-ui`**, which the WebOC
  declares before all other layers (`src/styles/layers.css`). A remote that
  loads it changes nothing in the WebOC, not even with an older version. It
  has no global reset: only the elements of the components get one.
  `src/styles/weboc.css` has what only the WebOC needs, such as the Vuetify
  bridge.
- **Tested as a consumer.** `packages/ui/tests` installs the packed tarball
  outside the repository, checks its types (also with `nodenext`), builds an
  app and a remote, and tests both in the browser, the remote in the WebOC.
- Costs of sharing for the WebOC: about 8 kB gzip on first load (+1%),
  because the shared module has all exports.

## Component mapping

(a) = prebuilt `@ui-sdk/vue` component, (b) = compose from `@ui-sdk/core`
behaviors, (c) = gap: other library or plain markup + Tailwind.
Counts are occurrences in `src/` on 2026-12-07.

| Vuetify                                                               | Uses | Target                                                                                     | Kind | Notes                                                                                                                          |
| --------------------------------------------------------------------- | ---: | ------------------------------------------------------------------------------------------ | :--: | ------------------------------------------------------------------------------------------------------------------------------ |
| `v-btn`                                                               |  193 | `Button` → `UiButton`, `UiIconButton` (#2420)                                              |  a   | Pending state for async handlers built in. `UiIconButton` requires a `label`.                                                 |
| `v-btn-toggle`, `v-btn-group`, `v-item-group`                         |   15 | `ToggleGroup` → `UiToggleGroup` + `UiToggle`; `UiButtonGroup` (#2420); lists: `UiListbox` (#2422) |  a   |                                                                                                                                |
| `v-icon`                                                              |  142 | Our `UiIcon` (MDI font, #2418; 128 migrated)                                               |  c   | Keep `@mdi/font`: configurators can use any `mdi-*` icon, so no build-time SVG set. `ItemIcon` parts keep icons out of accessible names. |
| `v-list`, `v-list-item(-title/-subtitle/-action)`, `v-list-subheader` |  232 | `UiList` (static), `UiList nav` (links + roving focus), `Listbox` → `UiListbox` (#2422)    |  a/b | Biggest migration surface. Decide per use between the three variants; most are side-panel/navigation lists.                   |
| `v-list-group`                                                        |    2 | `Collapsible` → `UiListGroup`, or `Tree` → `UiTree` (#2422)                                |  a   |                                                                                                                                |
| `v-tooltip`                                                           |   51 | `Tooltip` → `UiTooltip` (#2421)                                                            |  a   | Hover delay, focus, Escape; long press on touch, `toggleable` for info buttons.                                                |
| `v-menu`                                                              |   39 | `Menu` → `UiMenu*`, `UiNestedMenu` (trees, #2421); forms: `Popover` → `UiPopover`          |  a   | Some `v-menu` uses are really popovers with forms → `UiPopover`.                                                               |
| `v-chip`, `v-chip-group`                                              |   43 | `UiChip`; interactive: `Toggle`/`ToggleGroup` → `UiChipGroup` (#2420); input chips: `TokenInput` | a/c  |                                                                                                                                |
| `v-card*`, `v-sheet` | 95 | `UiCard` + `UiCardTitle`/`Subtitle`/`Text`/`Actions`, `UiSheet` (#2426) | c | Presentational only; no `to`/click. |
| `v-divider`, `v-spacer`                                               |   84 | `Separator` → `UiDivider`; `UiSpacer` / flex utilities (#2420)                             | a/c  |                                                                                                                                |
| `v-text-field`, `v-textarea`, `v-label`                               |   28 | `Input` → `UiTextField`, `Textarea` → `UiTextarea`, `Field` → `UiField` (#2423); `Label` (`UiLabel`, #2420) |  a   | `UiField` wires label, hint, external + rule errors, icons, clearable.                                                         |
| `v-number-input`                                                      |    9 | `NumberInput` → `UiNumberField` (#2423)                                                    |  a   | Keeps partially typed values (`0.`, `0.0`, `-`) while typing (#888).                                                           |
| `v-select`                                                            |   18 | `Select` → `UiSelect` (#2423)                                                              |  a   | Single/multiple, chips, clearable, searchable, virtualized (`useVirtualizer`).                                                 |
| `v-autocomplete`                                                      |    5 | `Combobox` → `UiAutocomplete` (#2423)                                                      |  a   | Single/multiple, removable chips, filtering, clearable, virtualized (`useVirtualizer`).                                        |
| `v-checkbox`, `v-checkbox-btn`, `v-switch`                            |   19 | `Checkbox` → `UiCheckbox`, `Switch` → `UiSwitch` (#2423)                                   |  a   |                                                                                                                                |
| `v-slider`                                                            |    3 | `Slider` → `UiSlider` (#2423)                                                              |  a   | Done: `DateTimeSlider` and `ElevationSlider` use it.                                                                           |
| `v-dialog`                                                            |   15 | `Dialog` → `UiDialog` (#2421); `AlertDialog`                                               |  a   | Focus trap/return, nested dialogs, full screen on phones (`fullscreen="auto"`). Dirty-form guard per feature.                  |
| `v-navigation-drawer` | 4 | `UiNavigationDrawer` (#2426): layout (rail, expand on hover) or `temporary` → `Drawer` | a/c | Persistent side panels are layout, not overlays. `v-model:open`. |
| `v-date-input`, `v-date-picker`                                       |    7 | `DateInput` → `UiDateInput`, `DatePicker` → `UiDatePicker`/`UiDateTimePicker`/`UiDateTimeRangePicker`, `Calendar` → `UiCalendar` (#2424) |  a   | Values are zone-less ISO strings; convert with Luxon for FEWS time zone.                                                       |
| `VTimePicker` (labs)                                                  |    0 | `TimeInput` → `UiTimeInput` (#2424)                                                        |  a   | Only aliased in the Vite configs, not used in `src/`. Segmented input, no clock face.                                                                                                |
| `v-data-table`, `v-data-table-virtual`, `v-data-table-footer`         |    5 | **TanStack Table** + `createGridFocus`, `createCellRange`, `createInlineEdit`, `createVirtualizer`; `Pagination` |  b/c | No prebuilt table. Highest-risk item: time-series table with inline edit (`TableCellEdit`).                                    |
| `v-virtual-scroll`                                                    |   10 | `createVirtualizer` → `UiVirtualList`, `useVirtualizer` (#2422)                            |  b   | Rows are measured; the focused row stays rendered.                                                                             |
| `v-treeview`                                                          |    1 | `Tree` → `UiTree` (virtualized, lazy children, checkboxes, links; #2422)                   |  a   |                                                                                                                                |
| `v-tabs`, `v-tab`, `v-window(-item)` | 10 | `Tabs` → `UiTabs`, `UiTab`, `UiTabPanel`; `UiWindow`, `UiWindowItem` (#2426) | a | |
| `v-expansion-panel*`, `v-expand-transition` | 5 | `Accordion` → `UiExpansionPanels` + `UiExpansionPanel` (#2426); `Collapsible` | a | |
| `v-toolbar`, `v-toolbar-items` | 23 | `UiToolbar` (bar); `Toolbar` → `UiToolbarItems`, `UiToolbarButton` (#2426) | a/c | Roving focus between controls in `UiToolbarItems`. |
| `v-app`, `v-app-bar(-nav-icon)`, `v-main`, `v-layout`, `v-footer`, `v-container`, `v-row`, `v-col` | 35 | `UiLayout`, `UiToolbar`, `UiMain`, `UiFooter` (#2426); Tailwind grid/flex | c | No grid components; see Layout and containers. |
| `v-alert`                                                             |   15 | `UiAlert` (`role="alert"`/`status`, #2420); transient: `toast()` + `UiToastRegion` (#2421) |  c   |                                                                                                                                |
| `v-progress-circular`, `v-progress-linear`, `v-skeleton-loader`       |    9 | `Progress` → `UiProgressCircular`, `UiProgressLinear`; `UiSkeleton` (#2420)                | a/c  |                                                                                                                                |
| `v-badge`, `v-avatar`, `v-img`                                        |    6 | `UiBadge` (#2420); `Avatar`; native `<img>`                                                | a/c  | ui-sdk.dev has no image component.                                                                                             |
| `v-color-picker`                                                      |    2 | `ColorPicker` → `UiColorPicker` (#2423)                                                    |  a   |                                                                                                                                |
| `v-file-input`                                                        |    1 | `FileInput` → `UiFileInput` (#2423)                                                        |  a   |                                                                                                                                |
| `v-timeline(-item)`                                                   |    2 | `Timeline` → `UiTimeline` + `UiTimelineItem` (#2422)                                       |  a   |                                                                                                                                |
| `v-form`                                                              |    3 | `UiForm` + `Field` + `validation.ts` (#2423)                                               |  a/b | Vuetify-compatible `:rules`, `validate()`, `reset()`, `resetValidation()`.                                                     |
| `v-hover`, `v-theme-provider`, `v-defaults-provider` | 5 | CSS `:hover`; `UiThemeProvider` (`data-theme`, #2426); props/CSS variables | c | |
| `@jsonforms/vue-vuetify` | – | Own renderer set in `ui/jsonforms` on `UiField`/`UiTextField`/`UiSelect`/… (#2428) | c | See JSON Forms renderers. `@jsonforms/core` and `@jsonforms/vue` stay. |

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
3. **Lists.** 232 `v-list*` usages need a per-case decision. Three variants
   are agreed in #2422: static `UiList`, `UiList nav` and `UiListbox` (see
   [Lists, tree and virtual scroll](#lists-tree-and-virtual-scroll-2422)).
4. **Icons.** Decided in #2418: keep the MDI webfont, because FEWS configurators can use any `mdi-*` icon. Done in #2418 with `UiIcon` (see [Icons](#icons-2418)); 14 `v-icon` uses wait for their container.
5. **Date/time and time zones.** Resolved in #2424: `src/components/ui/date-time/conversion.ts` converts between WebOC `Date` instants in the reactive `getDisplayTimeZone()` (Luxon) and ui-sdk's zone-less ISO strings.
6. **Screen readers.** Not tested with NVDA/VoiceOver yet.
7. **Theme switch.** Done in #2415: `data-theme` on `<html>`, driven by the
   user setting, with Vuetify kept in step. The `tw:dark:` variant follows
   the nearest themed ancestor, so a light subtree in a dark one is light;
   this is spelled out in selectors up to dark > light > dark nesting.
   Remaining: popups teleported to `body` in old browsers (see above) only
   get the `<html>` theme, not one forced on a subtree. Organisation style
   sheets that override `--v-theme-primary` do not change `--ui-brand`; they
   move to `colors.primary` of the branding config (#2416).
8. **Pre-existing test failures** unrelated to this ADR: two
   `TableCellEdit` "selected date floats at the correct date-column edge"
   tests fail on `origin/next` as well.
