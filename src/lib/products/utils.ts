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
