import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite-plus'
import { packageBoundary, repositoryRoot } from './build/boundary.ts'
import { layeredStyleSheet } from './build/css.ts'

const entry = resolve(import.meta.dirname, 'src/index.ts')

export default defineConfig({
  plugins: [packageBoundary(), tailwindcss(), vue(), layeredStyleSheet(entry)],
  resolve: {
    alias: { '@': resolve(repositoryRoot, 'src') },
  },
  build: {
    lib: {
      entry,
      formats: ['es'],
      fileName: 'index',
      cssFileName: 'style',
    },
    // The app that uses the package minifies
    minify: false,
    target: 'es2022',
  },
})
