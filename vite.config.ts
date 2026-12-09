import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import pkg from './package.json' with { type: 'json' };

/** Short commit id of this build, so a player can tell which build their phone is running. */
function buildId(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD').toString().trim();
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  base: './',
  // The version shown on the main menu comes straight from package.json.
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __APP_BUILD__: JSON.stringify(buildId()) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Call for Independence',
        short_name: 'Independence',
        description: 'Lead a rebellion against the Crown of Valdren.',
        theme_color: '#1f2328',
        background_color: '#1f2328',
        display: 'standalone',
        orientation: 'portrait',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
  // Run on older phones too (iOS Safari 14+, Android Chrome 87+).
  build: { target: ['es2020', 'safari14', 'chrome87', 'firefox78', 'edge88'] },
  test: { environment: 'node' },
});
