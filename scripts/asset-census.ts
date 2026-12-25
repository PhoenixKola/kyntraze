/** Runtime visual-asset census (Node only, never imported by the game). Scans public/ for images and art JSON, reads image headers (PNG, WebP, JPEG),
 *  hashes bytes (sha256), follows every manifest/JSON reference to an image, and flags exact duplicates, case collisions, broken references and
 *  undecodable headers. Optional --trace <dir> joins Phase 06 production traces (which files a real session fetched).
 *  npx tsx scripts/asset-census.ts --out test-results/p06/<run> [--trace test-results/p06/<trace-run>] */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, relative, resolve, sep } from 'node:path';

const args = process.argv.slice(2),
  arg = (k: string) => {
    const i = args.indexOf(k);
    return i >= 0 ? args[i + 1] : undefined;
  };
const ROOT = resolve('public'),
  OUT = resolve(arg('--out') ?? 'test-results/p06/census'),
  TRACE = arg('--trace');
if (!OUT.startsWith(resolve('test-results') + sep)) throw new Error('--out must stay inside test-results/');

type Img = { w: number; h: number; fmt: string; alpha: boolean } | null;
export function imageHeader(b: Buffer): Img {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) {
    const ct = b[25];
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), fmt: 'png', alpha: ct === 4 || ct === 6 || b.includes('tRNS') };
  }
  if (b.length > 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3), fmt: 'webp', alpha: (b[20] & 0x10) !== 0 };
    if (kind === 'VP8L') {
      const v = b.readUInt32LE(21);
      return { w: 1 + (v & 0x3fff), h: 1 + ((v >> 14) & 0x3fff), fmt: 'webp-lossless', alpha: ((v >> 28) & 1) === 1 };
    }
    if (kind === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff, fmt: 'webp-lossy', alpha: false };
    return null;
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) {
        i++;
        continue;
      }
      const m = b[i + 1],
        len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc)
        return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5), fmt: 'jpeg', alpha: false };
      i += 2 + len;
    }
    return null;
  }
  return null;
}
const IMG = /\.(png|webp|jpe?g|gif|avif)$/i;
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    const s = statSync(p);
    if (s.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

type Row = {
  path: string;
  bytes: number;
  fmt: string;
  w: number;
  h: number;
  decoded: number;
  alpha: boolean;
  sha: string;
  group: string;
  refs: number;
  traced: number;
};
const groupOf = (rel: string) => {
  const p = rel.split('/');
  if (p[0] !== 'art') return p[0];
  if (p.length === 2) return 'art/(root)';
  return ['fx', 'outfits', 'fam', 'legends', 'nexus', 'tactics', 'beasts', 'convergence', 'arena'].includes(p[1]) && p.length > 3
    ? `art/${p[1]}/${p[2]}`
    : `art/${p[1]}`;
};

const files = walk(ROOT).map(f => relative(ROOT, f).split(sep).join('/'));
const rows = new Map<string, Row>();
const problems: { kind: string; path: string; detail: string }[] = [];
const lower = new Map<string, string>();
for (const rel of files) {
  const lc = rel.toLowerCase();
  if (lower.has(lc)) problems.push({ kind: 'case-collision', path: rel, detail: lower.get(lc)! });
  lower.set(lc, rel);
  if (!IMG.test(rel)) continue;
  const b = readFileSync(join(ROOT, rel)),
    hd = imageHeader(b);
  if (!hd) problems.push({ kind: 'undecodable-header', path: rel, detail: `${b.length} bytes` });
  const ext = rel.split('.').pop()!.toLowerCase();
  if (hd && !hd.fmt.startsWith(ext === 'jpg' ? 'jpeg' : ext)) problems.push({ kind: 'extension-mismatch', path: rel, detail: hd.fmt });
  rows.set(rel, {
    path: rel,
    bytes: b.length,
    fmt: hd?.fmt ?? '?',
    w: hd?.w ?? 0,
    h: hd?.h ?? 0,
    decoded: (hd?.w ?? 0) * (hd?.h ?? 0) * 4,
    alpha: hd?.alpha ?? false,
    sha: createHash('sha256').update(b).digest('hex').slice(0, 20),
    group: groupOf(rel),
    refs: 0,
    traced: 0,
  });
}
/* Manifest / JSON graph: any string value that names an image, resolved against the JSON's folder (and the public root for absolute or art/ paths). */
const edges: { from: string; to: string; ok: boolean }[] = [];
/** provenance fields (source art, prompts, notes) name authoring inputs, not runtime files */
const PROVENANCE = /^(source|sources|prompt|provenance|ref|refs|reference|note|notes|input|inputs|origin_file|generated_from)$/i;
function strings(v: unknown, out: string[]) {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach(x => strings(x, out));
  else if (v && typeof v === 'object')
    Object.entries(v).forEach(([k, x]) => {
      if (!PROVENANCE.test(k)) strings(x, out);
    });
  return out;
}
for (const rel of files.filter(f => f.endsWith('.json') && f.startsWith('art/'))) {
  let j: unknown;
  try {
    j = JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
  } catch {
    problems.push({ kind: 'invalid-json', path: rel, detail: '' });
    continue;
  }
  for (const s of strings(j, [])) {
    if (!IMG.test(s) || /^https?:/.test(s)) continue;
    const cands = s.startsWith('/')
      ? [s.slice(1)]
      : s.startsWith('art/')
        ? [s, posix.join(dirname(rel), s)]
        : [posix.join(dirname(rel), s)];
    const hit = cands.map(c => posix.normalize(c)).find(c => rows.has(c));
    if (hit) {
      rows.get(hit)!.refs++;
      edges.push({ from: rel, to: hit, ok: true });
    } else {
      const n = posix.normalize(cands[cands.length - 1]);
      if (n.startsWith('..')) problems.push({ kind: 'path-escape', path: rel, detail: s });
      else edges.push({ from: rel, to: n, ok: false });
    }
  }
}
/* Production traces: which runtime files a real session fetched (cold critical + deferred). */
let traced = 0;
if (TRACE && existsSync(TRACE))
  for (const f of readdirSync(TRACE).filter(n => n.startsWith('trace-') && n.endsWith('.json'))) {
    const t = JSON.parse(readFileSync(join(TRACE, f), 'utf8')) as { urls: { u: string }[] };
    for (const { u } of t.urls) {
      const rel = decodeURIComponent(u).replace(/^\/+/, '');
      const r = rows.get(rel);
      if (r) {
        r.traced++;
        traced++;
      }
    }
  }
const dups = new Map<string, Row[]>();
for (const r of rows.values()) (dups.get(r.sha) ?? dups.set(r.sha, []).get(r.sha)!).push(r);
const dupSets = [...dups.values()].filter(s => s.length > 1).sort((a, b) => b[0].bytes * (b.length - 1) - a[0].bytes * (a.length - 1));
const groups: Record<
  string,
  { files: number; mb: number; decodedMb: number; png: number; webp: number; smallUnder16k: number; traced: number }
> = {};
for (const r of rows.values()) {
  const g = (groups[r.group] ??= { files: 0, mb: 0, decodedMb: 0, png: 0, webp: 0, smallUnder16k: 0, traced: 0 });
  g.files++;
  g.mb += r.bytes / 1048576;
  g.decodedMb += r.decoded / 1048576;
  if (r.fmt === 'png') g.png++;
  else if (r.fmt.startsWith('webp')) g.webp++;
  if (r.bytes < 16384) g.smallUnder16k++;
  if (r.traced) g.traced++;
}
for (const g of Object.values(groups)) {
  g.mb = Math.round(g.mb * 10) / 10;
  g.decodedMb = Math.round(g.decodedMb);
}
const all = [...rows.values()],
  mb = (n: number) => Math.round((n / 1048576) * 10) / 10;
const totals = {
  publicFiles: files.length,
  images: all.length,
  imageMB: mb(all.reduce((a, r) => a + r.bytes, 0)),
  decodedMB: mb(all.reduce((a, r) => a + r.decoded, 0)),
  json: files.filter(f => f.endsWith('.json')).length,
  byFormat: all.reduce<Record<string, number>>((m, r) => {
    m[r.fmt] = (m[r.fmt] ?? 0) + 1;
    return m;
  }, {}),
  under16k: all.filter(r => r.bytes < 16384).length,
  duplicateSets: dupSets.length,
  duplicateExtraFiles: dupSets.reduce((a, s) => a + s.length - 1, 0),
  duplicateExtraMB: mb(dupSets.reduce((a, s) => a + s[0].bytes * (s.length - 1), 0)),
  manifestEdges: edges.length,
  brokenRefs: edges.filter(e => !e.ok).length,
  imagesWithoutJsonRef: all.filter(r => !r.refs).length,
  tracedFetches: traced,
  tracedDistinct: all.filter(r => r.traced).length,
  problems: problems.length,
};
mkdirSync(OUT, { recursive: true });
writeFileSync(
  join(OUT, 'census.json'),
  JSON.stringify(
    {
      totals,
      groups,
      problems,
      brokenRefs: edges.filter(e => !e.ok),
      duplicates: dupSets.map(s => ({ bytes: s[0].bytes, paths: s.map(r => r.path) })),
    },
    null,
    1,
  ),
);
writeFileSync(
  join(OUT, 'census.csv'),
  'path,group,fmt,w,h,bytes,decoded,alpha,sha,jsonRefs,traced\n' +
    all.map(r => [r.path, r.group, r.fmt, r.w, r.h, r.bytes, r.decoded, r.alpha, r.sha, r.refs, r.traced].join(',')).join('\n'),
);
const top = Object.entries(groups)
  .sort((a, b) => b[1].files - a[1].files)
  .slice(0, 40);
writeFileSync(
  join(OUT, 'census.md'),
  `# Visual asset census\n\n${Object.entries(totals)
    .map(([k, v]) => `- ${k}: ${JSON.stringify(v)}`)
    .join(
      '\n',
    )}\n\n| group | files | MB | decoded MB | png | webp | <16 KB | traced |\n|---|---|---|---|---|---|---|---|\n${top.map(([g, s]) => `| ${g} | ${s.files} | ${s.mb} | ${s.decodedMb} | ${s.png} | ${s.webp} | ${s.smallUnder16k} | ${s.traced} |`).join('\n')}\n`,
);
console.log(JSON.stringify(totals, null, 1));
