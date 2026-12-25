/** Structural and cross-reference validation. Returns actionable issues (`hero / form / field: expected / observed`); never throws except via `assertValid`. */
import { ACCENT_BEATS, FORM_RE, ID_RE, MODE_IDS, RESERVED, ROLE_OF, type CharacterDef } from './model';
export interface Issue {
  hero: string;
  where: string;
  message: string;
}
const hex = /^#[0-9a-fA-F]{6}$/,
  safePath = (p: string) =>
    typeof p === 'string' &&
    p.length > 0 &&
    p.length < 140 &&
    !p.startsWith('/') &&
    !p.includes('..') &&
    !p.includes('\\') &&
    /^[A-Za-z0-9_./-]+$/.test(p);
export function validateDefs(defs: readonly CharacterDef[]): Issue[] {
  const out: Issue[] = [],
    push = (hero: string, where: string, message: string) => out.push({ hero, where, message });
  const ids = new Set<string>(),
    comps = new Set<string>(),
    orders = new Set<number>(),
    formIds = new Set<string>(),
    fusions = new Set<string>();
  for (const c of defs) {
    const h = c.id;
    if (!ID_RE.test(h) || RESERVED.has(h)) push(h, 'id', `expected ${ID_RE}, observed "${h}"`);
    if (ids.has(h)) push(h, 'id', 'duplicate character id');
    ids.add(h);
    if (orders.has(c.order)) push(h, 'order', `duplicate release order ${c.order}`);
    orders.add(c.order);
    if (!['draft', 'test-only', 'published'].includes(c.status)) push(h, 'status', `unknown status "${c.status}"`);
    if (!hex.test(c.accent)) push(h, 'accent', `expected #rrggbb, observed "${c.accent}"`);
    for (const k of ['name', 'title', 'role', 'weapon', 'quote'] as const)
      if (!c[k] || c[k].length > 80) push(h, k, 'required text missing or longer than 80 characters');
    for (const k of ['crest', 'portrait'] as const) if (!safePath(c[k])) push(h, k, `unsafe or missing path "${c[k]}"`);
    if (c.forms.length < 1) push(h, 'forms', 'a character needs at least a base form');
    c.forms.forEach((f, i) => {
      const w = `forms[${i}] ${f.id}`;
      if (!FORM_RE.test(f.id) || !f.id.startsWith(`${h}.`)) push(h, w, `form id must be "${h}.<name>", observed "${f.id}"`);
      if (formIds.has(f.id)) push(h, w, 'duplicate form id');
      formIds.add(f.id);
      if (i === 0 && (f.tier !== 'base' || f.stage !== 0)) push(h, w, 'the first form must be tier "base" at stage 0');
      if (i > 0 && f.tier === 'base') push(h, w, 'only the first form may be tier "base"');
      if (i > 0 && f.stage <= c.forms[i - 1].stage) push(h, w, 'stages must strictly increase in form order');
      if (!hex.test(f.accent)) push(h, w, `accent expected #rrggbb, observed "${f.accent}"`);
      if (!safePath(f.animFolder) || !safePath(f.portrait)) push(h, w, 'unsafe or missing animFolder / portrait path');
    });
    const n = c.forms.length - 1,
      tiers = c.forms.map(f => f.tier);
    if (c.status === 'published' && c.forms.length < 2) push(h, 'forms', 'published characters need at least one transformation');
    if (n === 2 && !(tiers[1] !== 'epic' && tiers[2] === 'epic'))
      push(h, 'forms', 'the default two-transformation template is base → normal → epic');
    if (comps.has(c.companion.id)) push(h, 'companion', `companion id "${c.companion.id}" is shared with another character`);
    comps.add(c.companion.id);
    if (!ID_RE.test(c.companion.id)) push(h, 'companion.id', `expected ${ID_RE}, observed "${c.companion.id}"`);
    const forms = new Set(c.forms.map(f => f.id)),
      seen = new Set<string>();
    for (const a of c.companion.appearances) {
      if (!forms.has(a.form)) push(h, 'companion', `appearance for unknown form "${a.form}" (a cross-hero form is not allowed)`);
      if (seen.has(a.form)) push(h, 'companion', `duplicate appearance for ${a.form}`);
      seen.add(a.form);
      if (!safePath(a.sheet)) push(h, 'companion', `unsafe sheet "${a.sheet}"`);
    }
    for (const f of c.forms) if (!seen.has(f.id)) push(h, 'companion', `no appearance for form ${f.id}`);
    if (!ID_RE.test(c.fusion.id) || fusions.has(c.fusion.id)) push(h, 'fusion.id', `bad or duplicate fusion id "${c.fusion.id}"`);
    fusions.add(c.fusion.id);
    for (const f of c.fusion.forms) if (!forms.has(f)) push(h, 'fusion', `eligible form "${f}" does not belong to ${h}`);
    if (!safePath(c.fusion.art)) push(h, 'fusion.art', `unsafe path "${c.fusion.art}"`);
    const ab = new Set<string>();
    for (const a of c.abilities) {
      if (!a.startsWith(`${h}.`)) push(h, 'abilities', `semantic ability "${a}" must be namespaced "${h}.*"`);
      if (ab.has(a)) push(h, 'abilities', `duplicate ability ${a}`);
      ab.add(a);
    }
    for (const [m, b] of Object.entries(c.modes)) {
      if (!(MODE_IDS as readonly string[]).includes(m)) push(h, 'modes', `unknown mode "${m}"`);
      else if (b && b.role !== ROLE_OF[m as keyof typeof ROLE_OF])
        push(h, `modes.${m}`, `expected role ${ROLE_OF[m as keyof typeof ROLE_OF]}, observed ${b.role}`);
    }
    if (c.status === 'published')
      for (const m of MODE_IDS) {
        const why = c.staged?.[m]; // an explicit, reasoned staged release: the mode is omitted on purpose and nothing in it is playable or negotiated
        if (!c.modes[m] && !why)
          push(
            h,
            `modes.${m}`,
            'published characters take part in all six games and the Nexus by default; declare the mode, list it under `staged` with a reason, or keep the character as a draft',
          );
        if (c.modes[m] && why) push(h, `staged.${m}`, 'a mode cannot be both declared and staged');
        if (why !== undefined && !(typeof why === 'string' && why.trim().length >= 8))
          push(h, `staged.${m}`, 'a staged mode needs a reason of at least eight characters');
      }
    for (const m of Object.keys(c.staged ?? {})) if (!(MODE_IDS as readonly string[]).includes(m)) push(h, 'staged', `unknown mode "${m}"`);
    const ac = c.presentation?.accents; // optional; when authored it must be complete, so a promised accent is never silently missing
    if (ac) {
      const name = /^[a-z][a-z0-9_]{0,23}$/,
        folder = /^[a-z][a-z0-9-]{1,40}$/;
      if (!ac.folders.length || ac.folders.some(f => !folder.test(f)))
        push(h, 'presentation.accents.folders', `expected 1+ folder names matching ${folder}, observed ${JSON.stringify(ac.folders)}`);
      if (ac.byForm.length !== c.forms.length)
        push(h, 'presentation.accents.byForm', `expected one entry per form (${c.forms.length}), observed ${ac.byForm.length}`);
      if (ac.byForm.some(i => !Number.isInteger(i) || i < 0 || i >= ac.folders.length))
        push(
          h,
          'presentation.accents.byForm',
          `every entry must index folders (0..${ac.folders.length - 1}), observed ${JSON.stringify(ac.byForm)}`,
        );
      if (!ac.names.length || ac.names.some(n => !name.test(n)) || new Set(ac.names).size !== ac.names.length)
        push(h, 'presentation.accents.names', 'expected unique element names');
      for (const b of ACCENT_BEATS)
        if (!ac.names.includes(ac.beats[b]))
          push(h, `presentation.accents.beats.${b}`, `expected one of the element names, observed "${ac.beats[b]}"`);
      for (const k of ['flat', 'rise'] as const)
        for (const n of ac[k] ?? [])
          if (!ac.names.includes(n)) push(h, `presentation.accents.${k}`, `"${n}" is not one of the element names`);
    }
  }
  return out;
}
export function assertValid(defs: readonly CharacterDef[]) {
  const i = validateDefs(defs);
  if (i.length) throw new Error(`character validation failed:\n${i.map(x => `  ${x.hero} / ${x.where}: ${x.message}`).join('\n')}`);
}
