import type { OxfmtConfig } from 'vite-plus/fmt'

/** The format of `vp fmt`, the same as Prettier had */
export const formatConfig: OxfmtConfig = {
  semi: false,
  singleQuote: true,
  endOfLine: 'lf',
  printWidth: 80,
  sortPackageJson: false,
  ignorePatterns: ['**/*.md', 'public', '.worktrees'],
}
