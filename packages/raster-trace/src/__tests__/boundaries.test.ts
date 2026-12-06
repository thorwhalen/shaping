import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = new URL('..', import.meta.url).pathname;
const sources = readdirSync(src).filter((f) => f.endsWith('.ts'));
const text = (file: string) => readFileSync(src + file, 'utf8');
const imports = (file: string) => [
  ...[...text(file).matchAll(/^(?:import|export)\s[^;]*?from\s*['"]([^'"]+)['"]/gms)].map((m) => m[1]),
  ...[...text(file).matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]),
];
/** Imports that survive compilation: `import type` is erased. */
const runtimeImports = (file: string) => [...text(file).matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s*['"]([^'"]+)['"]/gms)].map((m) => m[1]);

describe('what this package may depend on', () => {
  it('imports only its own files and the two decoders', () => {
    for (const f of sources) for (const i of imports(f)) expect(i.startsWith('./') || ['fast-png', 'jpeg-js'].includes(i), `${f} imports ${i}`).toBe(true);
  });

  it('declares only the two decoders as dependencies', () => {
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    expect(Object.keys(pkg.dependencies).sort()).toEqual(['fast-png', 'jpeg-js']);
  });

  it('keeps the SVG reader free of the decoders, so `raster-trace/svg` loads without them', () => {
    const reachable = (file: string, seen = new Set<string>()): Set<string> => {
      if (seen.has(file)) return seen;
      seen.add(file);
      for (const i of runtimeImports(file)) if (i.startsWith('./')) reachable(i.slice(2).replace(/\.js$/, '.ts'), seen);
      return seen;
    };
    const files = reachable('svg.ts');
    expect(files.has('decode.ts')).toBe(false);
    for (const f of files) for (const i of runtimeImports(f)) expect(i.startsWith('./'), `${f} imports ${i}`).toBe(true);
  });
});
