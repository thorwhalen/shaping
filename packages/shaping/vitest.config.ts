import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const trace = (file: string) => fileURLToPath(new URL(`../raster-trace/src/${file}`, import.meta.url));

export default defineConfig({
  // Tests read the sibling workspace package from source, so they need no build of it first.
  resolve: {
    alias: [
      { find: /^raster-trace$/, replacement: trace('index.ts') },
      { find: /^raster-trace\/(svg|decode)$/, replacement: trace('$1.ts') },
    ],
  },
  test: { include: ['src/**/*.test.ts'], testTimeout: 30000 },
});
