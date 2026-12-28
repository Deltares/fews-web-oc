import { defineConfig } from 'vite-plus'
import {
  createWebOCConfig,
  federatedModuleFederationAdapter,
} from './vite.shared.js'

export default defineConfig(({ mode }) =>
  createWebOCConfig(mode, federatedModuleFederationAdapter),
)
