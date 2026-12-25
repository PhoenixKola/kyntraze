import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SPECIES } from '../../beasts/content/species';
import { motionOf } from '../../beasts/content/motion';
import { flat } from '../sourceText';
import { stageAction } from '../../beasts/ui/stageAction';

const css = readFileSync('src/beasts/beasts.css', 'utf8')
  .replace(/\r\n/g, '\n')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const FAMILIES = ['prowl', 'heavy', 'hover', 'serpent', 'skitter', 'graceful'] as const;
const ACTIONS = ['attack', 'cast', 'hurt', 'down'] as const;
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map(m => ({ sel: m[1].trim(), body: m[2] }))
  .filter(r => !r.sel.startsWith('@') && !/^\d|^from|^to/.test(r.sel));
const keyframes = new Set([...css.matchAll(/@keyframes ([\w-]+)/g)].map(m => m[1]));
const top = css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
const topRules = [...top.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map(m => ({ sel: m[1].trim(), body: m[2] }));

/** the animation the stage rules give a fighter for a family and action, by the same weight-then-order rule the browser uses */
function resolve(family: string, action: string) {
  let best = null as { w: number; anim: string } | null;
  for (const r of topRules) {
    for (const sel of r.sel.split(',').map(s => s.trim())) {
      const m = /^\.bs-stage((?:\[data-[a-z]+(?:="[a-z]+")?\])+) \.bs-fighter$/.exec(sel);
      if (!m) continue;
      const attrs = [...m[1].matchAll(/\[data-([a-z]+)(?:="([a-z]+)")?\]/g)];
      if (attrs.some(([, k]) => k !== 'motion' && k !== 'action')) continue; // gated on another stage state (bind, reveal) that a plain beat never carries
      const ok = attrs.every(([, k, v]) => v === undefined || (k === 'motion' ? v === family : k === 'action' ? v === action : false));
      const anim = /animation:\s*([^;]+)/.exec(r.body)?.[1].trim();
      if (!ok || !anim) continue;
      const w = attrs.length;
      if (!best || w >= best.w) best = { w, anim };
    }
  }
  return best?.anim ?? null;
}

describe('Beasts stage action', () => {
  it('down outranks every pending beat, a beat only plays on its own side, faint is down', () => {
    expect(stageAction(null, 0, false)).toBe('idle');
    expect(stageAction({ side: 1, kind: 'attack', n: 1 }, 0, false)).toBe('idle');
    expect(stageAction({ side: 0, kind: 'attack', n: 1 }, 0, false)).toBe('attack');
    expect(stageAction({ side: 0, kind: 'hurt', n: 2 }, 0, true)).toBe('down');
    expect(stageAction({ side: 0, kind: 'cast', n: 3 }, 0, true)).toBe('down');
    expect(stageAction({ side: 1, kind: 'faint', n: 4 }, 1, false)).toBe('down');
  });

  it('no old class-based animation rule is left to compete', () => {
    expect(css).not.toMatch(/\.anim-(attack|hurt|cast|faint)/);
    expect(css).not.toMatch(/\.bs-field\.down/);
    for (const r of rules)
      if (/\.bs-stage\[data-motion[^\]]*\][^,]*\.bs-(fighter|shadow)/.test(r.sel) && /animation/.test(r.body))
        expect(r.sel).toContain('data-action');
  });

  it('every motion family has its own resolved animation for every action, and every down holds its last frame', () => {
    for (const f of FAMILIES)
      for (const a of ACTIONS) {
        const anim = resolve(f, a);
        expect(anim, `${f} ${a}`).toBeTruthy();
        expect(keyframes.has(anim!.split(/\s+/)[0]), `${f} ${a} -> ${anim}`).toBe(true);
        if (a === 'down') expect(anim, `${f} down`).toMatch(/forwards/);
      }
  });

  it('every species maps to a family the stylesheet animates', () => {
    for (const sp of SPECIES) expect(FAMILIES).toContain(motionOf(sp.id, sp.family));
  });

  it('reduced motion (OS and game option) replaces travel with light for every action and keeps down greyed', () => {
    for (const scope of ['@media (prefers-reduced-motion: reduce)', '.bs-root.rm']) {
      const block = scope.startsWith('@') ? css.slice(css.indexOf(scope), css.indexOf('\n}\n', css.indexOf(scope)) + 3) : css;
      const text = flat(block);
      const pre = scope.startsWith('@') ? '' : '.bs-root.rm ';
      expect(block).toContain(`${pre}.bs-stage[data-action][data-motion] .bs-fighter`);
      for (const a of ACTIONS)
        expect(text).toMatch(
          new RegExp(`${pre.replace(/\./g, '\\.')}\\.bs-stage\\[data-action="${a}"\\]\\[data-motion\\] \\.bs-fighter \\{ animation: bs-r-`),
        );
    }
    expect(flat(css)).toMatch(/@keyframes bs-r-down \{ to \{ opacity: 0?\.28; filter: grayscale\(1\); \} \}/);
    expect(flat(css)).toMatch(/data-action="down"\]\[data-motion\] \.bs-fighter \{ animation: bs-r-down [^}]*forwards/);
  });
});
