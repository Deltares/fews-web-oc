import { federation } from '@module-federation/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// `build` is an app of its own, `build:remote` a micro frontend for the WebOC
export default defineConfig(({ mode }) => {
  const isRemote = mode === 'remote'
  return {
    base: isRemote ? process.env.REMOTE_BASE : '/',
    plugins: [
      vue(),
      isRemote &&
        federation({
          name: 'ui-fixture',
          filename: 'remoteEntry.js',
          manifest: true,
          dts: false,
          exposes: { './demo': './src/remote.ts' },
          shared: {
            vue: { singleton: true },
            '@deltares/fews-web-oc-ui': { singleton: true },
          },
        }),
    ],
    build: {
      outDir: isRemote ? 'dist-remote' : 'dist',
      target: 'es2022',
    },
  }
})
