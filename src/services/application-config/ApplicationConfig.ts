export enum RequestHeaderAuthorization {
  BEARER = 'Bearer',
  OFF = 'Off',
}

export type ApplicationConfig = {
  VITE_APP_NAME: string
  VITE_APP_MANIFEST_URL: string
  VITE_AUTH_AUTHORITY: string
  VITE_AUTH_ID: string
  VITE_AUTH_HIDE_USER_IDENTITY: boolean | string
  VITE_AUTH_METADATA_URL: string
  VITE_AUTH_SCOPE: string
  VITE_FEWS_ARCHIVE_WEBSERVICES_URL: string
  VITE_FEWS_WEBSERVICES_URL: string
  VITE_FEWS_WEBSERVICES_MAX_URL_LENGTH: number
  VITE_FEWS_WEBSERVICES_EXPLODE_QUERY_PARAMETERS: boolean
  VITE_LOGIN_BUTTON_PROPS: string | Record<string, unknown>
  VITE_LOGIN_STYLESHEET_URL: string
  VITE_REQUEST_HEADER_AUTHORIZATION: RequestHeaderAuthorization
  VITE_I18N_LOCALE: string
  VITE_FEWS_WEBOC_MF_MANIFEST_URL: string
  VITE_FEWS_WEBOC_CONFIGURATOR_MODE_ALLOWED: boolean | string
  /** Organisation branding, see src/services/useBranding/config.ts */
  VITE_BRANDING: string | Record<string, unknown>
}
