// Packs packages/raster-trace, installs the tarball into an empty project, and checks what a
// consumer gets: the installed packages are raster-trace and its decoders only, and every entry
// point imports and does its job. Run after `pnpm --filter raster-trace build`.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const pkg = join(root, 'packages', 'raster-trace');
const work = mkdtempSync(join(tmpdir(), 'raster-trace-smoke-'));
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

run('pnpm', ['pack', '--pack-destination', work], pkg);
const tarball = readdirSync(work).find((f) => f.endsWith('.tgz'));
writeFileSync(join(work, 'package.json'), JSON.stringify({ name: 'smoke', private: true, type: 'module' }));
run('npm', ['install', '--no-audit', '--no-fund', join(work, tarball)], work);

const names = run('npm', ['ls', '--all', '--parseable'], work)
  .split('\n')
  .filter((p) => p.includes('node_modules/'))
  .map((p) => p.split('node_modules/').pop());
const allowed = new Set(['raster-trace', 'fast-png', 'iobuffer', 'fflate', 'jpeg-js']);
const extra = names.filter((n) => !allowed.has(n));
if (extra.length) throw new Error(`raster-trace pulls in more than its decoders: ${extra.join(', ')}`);

const script = `
  const root = await import('raster-trace');
  const svg = await import('raster-trace/svg');
  const decode = await import('raster-trace/decode');
  const bar = { width: 40, height: 20, data: new Uint8Array(40 * 20).map((_, i) => (i % 40 > 5 && i % 40 < 35 && Math.floor(i / 40) > 6 && Math.floor(i / 40) < 13 ? 1 : 0)) };
  const polygons = root.traceRings(bar, { grow: 0, smooth: 1, simplify: 0.5 });
  const parts = svg.svgToParts('<svg width="10mm" height="10mm" viewBox="0 0 10 10"><rect width="5" height="5"/></svg>').parts;
  if (polygons.length !== 1 || parts.length !== 1 || typeof decode.decodeImage !== 'function') throw new Error('entry points do not work');
  console.log('ok');
`;
const out = execFileSync('node', ['--input-type=module', '-e', script], { cwd: work, encoding: 'utf8' }).trim();
if (out !== 'ok') throw new Error(`unexpected output: ${out}`);
console.log(`raster-trace smoke test passed (installed: ${names.join(', ')})`);
