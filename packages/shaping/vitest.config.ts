import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Tests read the sibling workspace package from source, so they need no build of it first.
  resolve: { alias: { 'raster-trace': fileURLToPath(new URL('../raster-trace/src/index.ts', import.meta.url)) } },
  test: { include: ['src/**/*.test.ts'], testTimeout: 30000 },
});
