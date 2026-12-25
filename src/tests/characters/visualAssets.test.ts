import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { PRODUCTION } from '../../characters/catalog';
import { formatIssue, verifyCompanions, verifyVisualAssets, type VisualIssue } from '../../characters/visualAssets.node';
import { decodePng } from '../../characters/png.node';
import { clipGeometry } from '../../presentation/clipContract';
import { OUTFITS } from '../../b22/cosmetics';
import { outfitCovers } from '../../assets/skin';
import type { CharacterDef } from '../../characters/model';

/** RGBA PNG writer for fixtures: `fill(x, y)` gives the alpha of each pixel (colour is a fixed grey). */
function png(w: number, h: number, fill: (x: number, y: number) => number): Buffer {
  const crcT = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (t: string, d: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(d.length);
    const td = Buffer.concat([Buffer.from(t, 'ascii'), d]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = y * (w * 4 + 1) + 1 + x * 4;
      raw[o] = raw[o + 1] = raw[o + 2] = 128;
      raw[o + 3] = fill(x, y);
    }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const body = (x: number, y: number) => (x % 20 > 4 && x % 20 < 16 && y > 4 ? 255 : 0); // something drawn in every 20-px cell
const CLIPS = ['Idle', 'Run', 'Walk', 'Hurt', 'Death', 'Dash'];
type Clip = Record<string, unknown>;
function fixture(
  edit: (dir: string, anim: Record<string, Clip>, m: Record<string, unknown>) => void = () => {},
  outfit?: (anim: Record<string, Clip>) => void,
) {
  const root = mkdtempSync(join(tmpdir(), 'kyn-va-'));
  const sets: [string, (d: string, a: Record<string, Clip>, m: Record<string, unknown>) => void][] = [['art/fx-hero', edit]];
  if (outfit) sets.push(['art/outfits/fx_outfit/fx-hero', (_d, a) => outfit(a)]);
  for (const [base, mod] of sets)
    for (const dir of ['south', 'north', 'east', 'west']) {
      const folder = join(root, base, dir),
        anim: Record<string, Clip> = {};
      mkdirSync(join(folder, 'sheets'), { recursive: true });
      for (const c of CLIPS) {
        anim[c] = {
          sheet: `sheets/${c.toLowerCase()}.png`,
          frames: 4,
          fps: 10,
          loop: c !== 'Death' && c !== 'Hurt',
          ...(c === 'Death' ? { terminal: 'hold_last_frame' } : {}),
          events: c === 'Hurt' ? { interruptible_from: 2 } : {},
        };
        writeFileSync(join(folder, 'sheets', `${c.toLowerCase()}.png`), png(80, 30, body));
      }
      const m: Record<string, unknown> = {
        direction: dir,
        frame_width: 20,
        frame_height: 30,
        origin_px: [10, 29],
        root_motion: { baked: false },
        animations: anim,
      };
      mod(dir, anim, m);
      writeFileSync(join(folder, 'manifest.json'), JSON.stringify(m));
    }
  return root;
}
const HERO = { id: 'fx-hero', forms: [{ animFolder: 'fx-hero', stage: 0 }] } as unknown as CharacterDef;
function run(root: string, extra: Partial<Parameters<typeof verifyVisualAssets>[1]> = {}): VisualIssue[] {
  try {
    return verifyVisualAssets([HERO], { publicRoot: root, pixels: true, ...extra });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const has = (issues: VisualIssue[], re: RegExp) =>
  expect(
    issues.map(formatIssue).some(s => re.test(s)),
    issues.map(formatIssue).join('\n') || 'no issues',
  ).toBe(true);

describe('visual asset validator (P06 M1)', () => {
  it('passes every published hero form, facing, clip, sheet and outfit set (pixels included)', () => {
    const issues = verifyVisualAssets(PRODUCTION, {
      outfits: OUTFITS.map(o => ({ id: o.id, hero: o.hero })),
      covers: outfitCovers,
      pixels: true,
    });
    expect(issues.map(formatIssue)).toEqual([]);
  }, 180_000);
  it('accepts a well-formed fixture and decodes what the fixture writer encodes', () => {
    expect(run(fixture())).toEqual([]);
    const d = decodePng(png(3, 2, (x, y) => x * 10 + y));
    expect([d.width, d.height, d.data[3], d.data[(1 * 3 + 2) * 4 + 3]]).toEqual([3, 2, 0, 21]);
  });
  it('rejects a wrong facing, an event beyond the clip and an incomplete per-clip frame', () => {
    has(
      run(
        fixture((d, _a, m) => {
          if (d === 'east') m.direction = 'west';
        }),
      ),
      /fx-hero \/ fx-hero \/ east \/ \*: .*manifest.json - expected direction east, observed west/,
    );
    has(
      run(
        fixture((_, a) => {
          (a.Hurt.events as Record<string, number>).interruptible_from = 4;
        }),
      ),
      /\/ Hurt: .* event interruptible_from expected an integer frame in 0\.\.3, observed 4/,
    );
    has(
      run(
        fixture((_, a) => {
          a.Dash.frame_width = 20;
        }),
      ),
      /\/ Dash: .* expected a complete per-clip frame/,
    );
  });
  it('accepts variable clip geometry (a widened clip keeps its ground point) and still rejects a widened sheet that lost its cells', () => {
    // a selective re-render widens only the clips that were cut: own frame and origin per clip, the shared frame and the other clips untouched
    const widen = (a: Record<string, Clip>, d: string) => {
      a.Run.frame_width = 30;
      a.Run.frame_height = 34;
      a.Run.origin_px = [20, 33];
      a.Run.sheet = `sheets/run-wide.png`;
      void d;
    };
    const make = (cells: number) => {
      const r = fixture((d, a) => widen(a, d));
      for (const d of ['south', 'north', 'east', 'west'])
        writeFileSync(
          join(r, `art/fx-hero/${d}/sheets/run-wide.png`),
          png(30 * cells, 34, (x, y) => (x % 30 > 8 && x % 30 < 24 && y > 6 ? 255 : 0)),
        );
      return r;
    };
    expect(run(make(4))).toEqual([]);
    const m = { frame_width: 20, frame_height: 30, origin_px: [10, 29] as [number, number] },
      wide = { frame_width: 30, frame_height: 34, origin_px: [20, 33] as [number, number] };
    expect([clipGeometry(m, {}), clipGeometry(m, wide)]).toEqual([
      { w: 20, h: 30, ox: 10, oy: 29 },
      { w: 30, h: 34, ox: 20, oy: 33 },
    ]);
    // a sprite placed at its ground point draws frame pixel p at x - ox + p: the widened frame adds 10 px left and 4 px top, so the same body pixel lands on the same world point
    const world = (g: { ox: number; oy: number }, px: number, py: number) => [100 - g.ox + px, 200 - g.oy + py];
    expect(world(clipGeometry(m, wide), 15 + 10, 12 + 4)).toEqual(world(clipGeometry(m, {}), 15, 12));
    has(run(make(3)), /\/ Run: .*run-wide\.png - expected 4 cells of 30x34/);
  });
  it('rejects a sheet too small for its cells, a missing or wrong-case sheet and an unsafe path', () => {
    has(
      run(
        fixture((_, a) => {
          a.Run.frames = 9;
        }),
      ),
      /\/ Run: .*run\.png - expected 9 cells of 20x30/,
    );
    has(
      run(
        fixture((_, a) => {
          a.Walk.sheet = 'sheets/nowhere.png';
        }),
      ),
      /\/ Walk: .*nowhere\.png - expected an existing sheet with exact case, observed missing/,
    );
    has(
      run(
        fixture((_, a) => {
          a.Idle.sheet = 'sheets/IDLE.png';
        }),
      ),
      /\/ Idle: .*IDLE\.png - expected an existing sheet with exact case/,
    );
    has(
      run(
        fixture((_, a) => {
          a.Idle.sheet = '../../../secret.png';
        }),
      ),
      /\/ Idle: .* - expected a sheet path inside the set folder, observed \.\.\/\.\.\/\.\.\/secret\.png/,
    );
  });
  it('rejects malformed metadata, a missing required clip, a looping Death and an empty body frame', () => {
    const root = fixture();
    writeFileSync(join(root, 'art/fx-hero/north/manifest.json'), '{ not json');
    has(run(root), /north \/ \*: .*manifest\.json - expected valid JSON/);
    has(
      run(
        fixture((_, a) => {
          delete a.Walk;
        }),
      ),
      /\/ Walk: .* - expected required clip Walk, observed absent/,
    );
    has(
      run(
        fixture((_, a) => {
          a.Death.loop = true;
        }),
      ),
      /\/ Death: .* - expected loop false and terminal hold_last_frame/,
    );
    const r2 = fixture();
    writeFileSync(
      join(r2, 'art/fx-hero/south/sheets/idle.png'),
      png(80, 30, (x, y) => (x < 40 ? body(x, y) : 0)),
    );
    has(run(r2), /south \/ Idle: .*idle\.png - expected frame 2 to draw the body, observed an empty \(transparent\) frame/);
  });
  it('rejects an outfit set whose manifest, clips or sheets drift from the base set it re-colours', () => {
    const o = { outfits: [{ id: 'fx_outfit', hero: 'fx-hero' }], covers: () => true };
    expect(
      run(
        fixture(undefined, () => {}),
        o,
      ),
    ).toEqual([]);
    has(
      run(
        fixture(undefined, a => {
          delete a.Walk;
        }),
        o,
      ),
      /fx-hero:fx_outfit \/ fx-hero \/ \w+ \/ Walk: .* - expected the base clip Walk .*, observed absent/,
    );
    has(
      run(
        fixture(undefined, a => {
          a.Run.frame_width = 18;
          a.Run.frame_height = 30;
          a.Run.origin_px = [9, 29];
        }),
        o,
      ),
      /fx_outfit .* \/ Run: .* - expected the base geometry 4 x 20x30 @ 10,29, observed 4 x 18x30 @ 9,29/,
    );
    has(
      run(
        fixture(undefined, a => {
          a.Hurt.fps = 12;
        }),
        o,
      ),
      /fx_outfit .* \/ Hurt: .* - expected the base timing \(fps 10/,
    );
    has(
      run(fixture(), { outfits: [{ id: 'gone', hero: 'fx-hero' }], covers: () => false }),
      /art\/outfits\/gone - expected the outfit set folder, observed missing/,
    );
  });
  it('passes every published companion family across forms and growth stages, and names a drifted appearance or a missing stage sheet', () => {
    expect(verifyCompanions(PRODUCTION).map(formatIssue)).toEqual([]);
    const ren = PRODUCTION.find(c => c.id === 'ren')!,
      drift = {
        ...ren,
        companion: { ...ren.companion, appearances: ren.companion.appearances.map((a, i) => (i === 1 ? { ...a, sheet: 'fox_f9' } : a)) },
      } as unknown as CharacterDef;
    has(verifyCompanions([drift]), /ren:fox \/ ren\.ascendant .* appearance: .* - expected sheet fox_f1 .*, observed fox_f9/);
    const extra = { ...ren, forms: [...ren.forms, { ...ren.forms[2], id: 'ren.extra', stage: 3 }] } as unknown as CharacterDef;
    has(verifyCompanions([extra]), /ren:fox \/ stage 1 form 3 .* body: art\/fam\/fox_f3\.webp - expected an existing sheet/);
  });
});
