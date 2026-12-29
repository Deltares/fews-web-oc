/** Of a file name or path, not of a URL: a name can have a `#` or `?` */
export function getFileExtension(path: string | undefined): string {
  if (!path) return ''
  const fileName = path.slice(path.lastIndexOf('/') + 1)
  const extensionIndex = fileName.lastIndexOf('.')
  return extensionIndex > 0
    ? fileName.slice(extensionIndex + 1).toLowerCase()
    : ''
}

export type ViewMode = 'html' | 'iframe' | 'img' | 'pdf'
export function getViewMode(extension: string): ViewMode {
  switch (extension) {
    case 'html':
      return 'html'
    case 'png':
    case 'jpg':
    case 'jpeg':
      return 'img'
    case 'pdf':
      return 'pdf'
    default:
      return 'iframe'
  }
}

/**
 * Above 0 when `a` is the later one. Versions are numbers as text, so 10 is
 * later than 9. Other text is compared too, by the numbers in it: v10 and v9.
 * A missing version comes before all others.
 */
export function compareVersions(a?: string, b?: string): number {
  return String(a ?? '').localeCompare(String(b ?? ''), 'en', { numeric: true })
}
