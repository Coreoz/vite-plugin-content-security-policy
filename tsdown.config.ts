import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  sourcemap: true,
  treeshake: true,
  // With "type": "module", emit index.js for ESM and index.cjs for CJS (instead of index.mjs).
  fixedExtension: false,
  deps: {
    neverBundle: ['vite'],
  },
  target: false,
});
