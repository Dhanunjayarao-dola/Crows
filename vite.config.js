import { defineConfig, loadEnv } from 'vite';
import { runtimeConfig } from './src/lib/runtimeConfig.js';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode, command }) => ({
  // Never pass through arbitrary VITE_* values. Tests always use isolated seeds.
  envPrefix: [],
  define: {
    __CROW_RUNTIME__: JSON.stringify(runtimeConfig(
      process.env.VITEST ? {} : loadEnv(mode, process.cwd(), 'VITE_'),
      command === 'serve' && mode !== 'production'
    )),
  },
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: false,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    css: false,
  },
}));
