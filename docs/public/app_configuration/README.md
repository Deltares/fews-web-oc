## Application Configuration

The application configuration is stored in the `.env` or the `public/app-config.json` file. All settings are provided as a key-value pair.
Settings in the `.env` file are parsed on build time, while settings in the `app-config.json` are handled on run-time.
The following settings can be provided:

| Key                                 | Description                                                                                                           |
| ----------------------------------- |-----------------------------------------------------------------------------------------------------------------------|
| `VITE_FEWS_WEBSERVICES_URL`         | Url of the FewsWebServices, e.g. "https://my-server/FewsWebServices"                                                  |
| `VITE_REQUEST_HEADER_AUTHORIZATION` | 'Bearer': pass OIDC `access_token` as bearer for request to the FewsWebServices                                       |
|                                     | 'Off': no Authorization request header                                                                                |
| `VITE_AUTH_AUTHORITY`               | Url of the OIDC authority, e.g. "https://login.microsoftonline.com/MYTENANTID/".                                      |
|                                     | If not configured the web oc can be accessed without authentication.                                                  |
| `VITE_AUTH_METADATA_URL`            | Url of the OIDC meta data, e.g. "https://login.microsoftonline.com/MYTENANTID/v2.0/.well-known/openid-configuration". |
| `VITE_AUTH_SCOPE`                   | Scope, e.g. "openid profile email Offline_Access api://myclientid/Delft-FEWSWebServices".                             |
| `VITE_AUTH_HIDE_USER_IDENTITY`      | Set to `true` to hide the user's name and initials in the header account menu while keeping Sign out. Defaults to `false`. This only affects the display; user identifiers may still be used elsewhere. |
| `VITE_MAPBOX_TOKEN`                 | Mapbox token. Can be retrieved from: https://account.mapbox.com/access-tokens. Optional since v1.1.0.                                       |
|  `VITE_APP_NAME`                    | Set the application name shown on the Login screen and browser title. Note this setting is overruled by the `<title>` configured in the `WebOperatorClient.xml` in the FEWS configuration. This might change in the future. |
|  `VITE_APP_MANIFEST_URL`            | Use a custom PWA manifest. The manifest file and referenced assets must be placed in the web resources of the FEWS config. |  
| `VITE_LOGIN_STYLESHEET_URL`         | Use a custom stylesheet for the Login screen. The stylesheet and referenced assets must be placed in the web resources of the FEWS config.  |
| `VITE_LOGIN_BUTTON_PROPS` | An object or JSON string with login button properties. Use `text`, `prependIcon`, `appendIcon`, `color` (a CSS colour or `primary`) and `variant` (`filled`, `outlined`, `tonal` or `text`). The legacy variants `elevated` and `flat` use `filled`, and `plain` uses `text`. |
| `VITE_FEWS_WEBSERVICES_MAX_URL_LENGTH` | Maximum URL length (number) for FEWS WebServices requests. When exceeded, the request is split into multiple requests. If not set, no limit is applied, so very long URLs may fail (for example with HTTP 414 URI Too Long). |
| `VITE_FEWS_WEBSERVICES_EXPLODE_QUERY_PARAMETERS` | Controls how array query parameters are serialized (boolean). `true` uses repeated keys (for example `taskRunIds=id1&taskRunIds=id2`), `false` uses comma-separated values (for example `taskRunIds=id1,id2`). If not set, the default is `true`. |
| `VITE_FEWS_WEBOC_CONFIGURATOR_MODE_ALLOWED` | Allows users to enable the configurator mode from the user settings menu (boolean). The configurator mode shows system details, such as the shared requests side panel, that help to understand the FEWS configuration. The app bar is striped while the mode is enabled. It only changes what is shown, not what data is accessible. If not set, the default is `false`; development builds always allow it. |
| `VITE_BRANDING` | Organisation branding: app name, logo, favicon, colours, app bar, font, login background and style options, as an object (or a JSON string in a `.env` file). See [Branding](#branding). If not set, the Web OC has the Deltares look. |

## Branding

Organisations can brand the Web OC without a rebuild with `VITE_BRANDING` in `app-config.json`. The branding is read before the login page is shown, so the login page and the Web OC look the same. Every option is optional: an option that is not set keeps the Deltares default, and without `VITE_BRANDING` the Web OC looks exactly as before.

Example `app-config.json`:

```json
{
  "VITE_FEWS_WEBSERVICES_URL": "https://my-server/FewsWebServices/",
  "VITE_BRANDING": {
    "appName": "Acme Flood Forecasting",
    "showAppNameInAppBar": true,
    "logo": {
      "light": "branding/acme-logo.svg",
      "dark": "branding/acme-logo-dark.svg"
    },
    "favicon": "branding/favicon.ico",
    "colors": {
      "primary": "#0b6e4f",
      "secondary": { "light": "#9c6500", "dark": "#ffcc00" }
    },
    "appBar": "primary",
    "font": {
      "family": "\"Inter\", sans-serif",
      "url": "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700&display=swap"
    },
    "loginBackground": "branding/login-background.jpg",
    "shape": "rounded",
    "shapeLocked": false,
    "preset": "material",
    "presetLocked": false,
    "border": "normal",
    "elevation": "raised",
    "buttonText": "normal"
  }
}
```

| Option | Value | Default | Description |
| --- | --- | --- | --- |
| `appName` | string | `VITE_APP_NAME`, then "Delft-FEWS Web OC" | Browser title, login page heading and the text of the logo. Wins over `VITE_APP_NAME` and the `<title>` of `WebOperatorClient.xml`. |
| `showAppNameInAppBar` | boolean | `false` | Shows `appName` next to the logo in the app bar. |
| `logo` | image, or `{ "light": image, "dark": image }` | the logo of `WebOperatorClient.xml`, then the Deltares logo | Logo in the app bar (below 768px wide at the top of the navigation panel, in the colour of the app bar) and above the login heading. `light` is the logo **for light backgrounds** (usually dark-coloured), `dark` the logo **for dark backgrounds** (usually white). The app bar shows the one that fits the app bar colour, the login page the one that fits the page theme. See [App bar](#app-bar). Without a branding logo the login page has no logo, as before. |
| `favicon` | image | the favicon of `WebOperatorClient.xml`, then the Deltares favicon | The icon of the browser tab. |
| `colors.primary` | hex colour, or `{ "light": …, "dark": … }` | Deltares blue | The brand colour: filled buttons, links, outlined buttons, focus rings and selected items, for our components and the Vuetify components. |
| `colors.secondary` | hex colour, or `{ "light": …, "dark": … }` | Deltares teal | The secondary colour. |
| `appBar` | hex colour or `"primary"`, `{ "light": …, "dark": … }`, or `{ "color": …, "image": … }` | the colour of the custom style sheet (Deltares navy) | Background of the app bar. `"primary"` is the brand colour of `colors.primary` in each theme. `image` is a background image (an image, or `{ "light": image, "dark": image }` per theme). See [App bar](#app-bar). |
| `font` | CSS `font-family`, or `{ "family": …, "url": … }` (`family` or `url`) | Exo 2 from the custom style sheet | The font of the Web OC. `url` is a style sheet with the `@font-face` rules, e.g. from Google Fonts or the web resources. Without `family` only the style sheet is loaded and the font of the theme preset is kept. |
| `loginBackground` | image | the image of the login style sheet | Background image of the login page, scaled to cover it. |
| `shape` | `"square"`, `"rounded"`, `"pill"` | `"rounded"` | Corner shape: the default of the **Shape** user setting. |
| `shapeLocked` | boolean | `false` | `true` hides the **Shape** user setting, so everyone has `shape`. |
| `preset` | `"material"`, `"tempo"`, `"material3"`, `"fluent"`, `"flat"`, `"high-contrast"`, `"rijkshuisstijl"` | `"material"` | Theme preset: the default of the **Theme preset** user setting. |
| `presetLocked` | boolean | `false` | `true` hides the **Theme preset** user setting, so everyone has `preset`. |
| `border` | `"hairline"`, `"normal"`, `"bold"` | `"normal"` | Border weight of buttons, inputs, cards and menus. |
| `elevation` | `"raised"`, `"flat"` | `"raised"` | `"flat"` removes all shadows. |
| `buttonText` | `"normal"`, `"uppercase"` | `"normal"` | Case of button labels. |

**Images and style sheets** (`logo`, `favicon`, `loginBackground`, `font.url`): a path like `branding/logo.svg` is a file in the `WebResourceFiles` folder of the FEWS configuration, like `VITE_LOGIN_STYLESHEET_URL`. Paths that start with `/` (files on the server of the Web OC, e.g. `/images/my-logo.png`) and full URLs (`https://…`, `data:…`) are used as they are. Ensure the [Content Security Policy](https://deltares.github.io/fews-web-oc/deployments/#content-security-policy-csp-headers) allows them, e.g. `font-src` and `style-src` for a font from another domain. The web resources must be readable before the user has logged in, as for the login style sheet.

**Colours and contrast.** From one colour the Web OC makes the colours of both themes, and the text colour on them (white or black). Each colour must have a contrast of at least 4.5:1 (WCAG AA for text) with the page in that theme, because it is also used for text, like outlined buttons. A colour that does not is made darker (light theme) or lighter (dark theme), keeping its hue, and the Web OC logs a warning in the browser console with the colour that is used instead. Without a `dark` colour the dark theme colour is derived from the light one; it is normally lighter than the brand colour, with black text on it. Give a `dark` colour to choose it yourself. Use hex colours (`#0b6e4f` or `#0b6`).

### App bar

`appBar` sets the background of the app bar, for example:

```json
"appBar": "#0b6e4f"
"appBar": "primary"
"appBar": { "light": "#ffcc00", "dark": "#0d0e35" }
"appBar": { "color": "primary", "image": "branding/app-bar.jpg" }
```

Without `dark` the light colour is also used in the dark theme; `"primary"` then is the brand colour of each theme, which is lighter in the dark theme (see below). The text and icons on the app bar are white, or black when white does not have a contrast of 4.5:1 (WCAG AA) with the colour; one of the two always has, so the app bar colour itself is used as given. A background image is shown over the colour; choose a colour that matches the image, because the text colour is chosen for the colour. The colour is also the `theme-color` of the browser (the colour of the title bar of an installed Web OC).

**The logo on the app bar** follows the app bar colour, not the theme: on an app bar with white text (a dark app bar, like the Deltares navy) the app bar shows `logo.dark`, the logo for dark backgrounds, also in the light theme; on an app bar with black text `logo.light`. So with a light theme and the default navy app bar, give a white logo as `logo.dark`. The login page shows the logo for the page theme.

**Custom style sheets.** The app bar colour of the branding wins over `--weboc-app-bar-bg-color` and `--weboc-app-bar-bg-image` in the `customStyleSheet` of `WebOperatorClient.xml`. Without `appBar` (or for the part that is not set, e.g. the image) the style sheet decides, as before.

**Invalid options** are ignored with a warning in the browser console; the Web OC keeps the default for that option.

**Shape, preset and user settings.** `shape` is the default of the **Shape** user setting: users can still choose another shape, unless `shapeLocked` is `true`. The same goes for `preset` and `presetLocked` with the **Theme preset** user setting. A `ui.shape` or `ui.preset` entry in `default-user-settings.json` of the FEWS configuration wins over the branding.

**Theme presets.** A preset is a complete look: colours, corners, borders, shadows, font and the density for a mouse. `material` is the look of the Web OC (Material Design 2), `tempo` neutral greys with black primary buttons, flat bordered cards and sky blue for focus and switched-on controls (the Tempo app), `material3` Material Design 3 with pill-shaped buttons and larger corners, `fluent` Microsoft's Fluent 2 with small corners, thin borders and light shadows, `flat` square corners without shadows for busy operational screens and wall displays, and `high-contrast` black and white with thick borders, for accessibility, and `rijkshuisstijl` the style of the Dutch central government (Rijkshuisstijl Community design tokens: lintblauw, 4px corners, comfortable density). The RijksSans font is licensed and not included: with a licence, put the font files and a style sheet with their `@font-face` rules (family `RijksSansVF` or `RijksSans`) in the web resources and load it with `"font": { "url": "…/rijkssans.css" }`; without it the older RO Sans that comes with the Web OC is used when loaded with `"font": { "url": "fonts/RO/fonts.css" }`, else Fira Sans or Arial. The other branding options win over the preset: `colors` replaces its brand colours, `font` its font, and `border`, `elevation` and `buttonText` its borders, shadows and button text. The shape setting still chooses between square, rounded (the corners of the preset) and pill.

**Custom style sheets.** The `customStyleSheet` of `WebOperatorClient.xml` still applies on top of the branding, e.g. for the app bar colour (`--weboc-app-bar-bg-color`) when `appBar` is not set; `appBar` wins over it. Style sheets that set the Vuetify primary colour, for example

```css
.v-theme--light {
  --v-theme-primary: 11, 110, 79;
}
```

only change the Vuetify components, not the new components of the Web OC. Replace them with `colors.primary` (and `colors.secondary`), which sets both and checks the contrast. A style sheet that still sets them must also set the text colour on them, `--v-theme-on-primary` and `--v-theme-on-secondary`: without it that text keeps the colour that goes with the default fill (on the primary colour white in the light and black in the dark theme, on the secondary colour black in both). To set the new tokens directly in a style sheet instead, override `--ui-brand` and `--ui-brand-contrast` (the text colour on it) with the same selectors as the Web OC uses for its themes. Vuetify sets the theme again on many elements (`.v-theme--light`, `.v-theme--dark`), so a rule for `<html>` alone is not enough:

```css
:root,
.v-theme--light,
[data-theme='light'] {
  --ui-brand: #0b6e4f;
  --ui-brand-contrast: #ffffff;
}

.v-theme--dark,
[data-theme='dark'] {
  --ui-brand: #0f9a6f;
  --ui-brand-contrast: #000000;
}
```

A style sheet that sets `--ui-brand` must also set `--ui-brand-contrast`, in both themes. The Web OC does not derive it from `--ui-brand`: without it the text on the brand colour is white in the light and black in the dark theme, whatever the colour. The same goes for `--ui-secondary` and `--ui-on-secondary`, which is black by default. Such a style sheet is not checked for contrast.

## Progressive Web Application Manifest File

The standard build of the Web OC includes an `app.webmanifest` file, a Progressive Web Application (PWA) manifest file. This enables installing Web OC as a standalone application on Windows, macOS, iOS, and Android. The file can be customized to match your company style and branding. You can do this in one of two ways:

1. Edit the `app.webmanifest` file directly and add your icon files to the webserver hosting the Web OC.
2. Configure the `VITE_APP_MANIFEST_URL` and place the manifest file along with the referenced icon files in the `WebResourceFiles` folder of the FEWS configuration. Refer to the [Delft-FEWS Configuration Guide](https://publicwiki.deltares.nl/display/FEWSDOC/Configuring+Delft-FEWS+-+Configuration+Guide) for more details.

For additional information, see the [MDN Web Docs](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest). It is recommended to check browser warnings when editing the manifest file, as incorrect settings or missing icons can break the Progressive Web Application functionality. 

Ensure the correct Content Security Policy is applied. Refer to the [Content Security Policy](https://deltares.github.io/fews-web-oc/deployments/#content-security-policy-csp-headers) documentation. If the manifest file is hosted on a different domain, the `start_url` property must include the fully qualified domain name of the server hosting the Web OC.
