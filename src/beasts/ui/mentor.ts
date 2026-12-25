/** P02: the companion-linked surface Beasts has in play. A legendary trial is the echo of a hero's companion; while its dialogue plays, that companion
 *  watches as a mentor figure in this device's chosen growth body. Viewer-local and purely visual: the echo species, its art, evolution chain, type,
 *  capture rate, stats and moves are never touched, and a companion with no growth content (or Stage I) shows its original body. */
import { ASSET_BASE } from '../../app/assetBase';
import { bondOfCompanion } from '../../bonds/model';
import { STAGE1_GEOMETRY, growthSheet, viewerLook } from '../../bonds/cosmetic';
import { ECHO_LINKS } from '../content/echoes';
import { activeRegistry, companionBody } from '../../characters/resolve';

export interface Mentor {
  companion: string;
  stage: number;
  name: string;
  note: string;
  url: string;
  cols: number;
  rows: number;
  fw: number;
  fh: number;
}
export function mentorOfTrial(trialId: string): Mentor | null {
  const link = ECHO_LINKS.find(l => l.trial === trialId),
    hero = link && activeRegistry().published.find(c => c.companion.id === link.companion);
  if (!link || !hero) return null;
  /* a companion without growth content still watches, in its Stage I body under its registry name */
  const def = bondOfCompanion(link.companion),
    stage = viewerLook(link.companion),
    g = def ? growthSheet(link.companion, stage, 0) : null,
    title = def ? def.stages[(g ? g.stage : 1) - 1].title : hero.companion.name;
  const body = companionBody(hero.id, 0),
    geo = STAGE1_GEOMETRY[body.manifest];
  return {
    companion: link.companion,
    stage: g ? g.stage : 1,
    name: title,
    note: 'Your companion watches its echo',
    url: g ? `${ASSET_BASE}${g.path}` : `${ASSET_BASE}${body.url}`,
    cols: 4,
    rows: g ? g.rows : 3,
    fw: g ? g.fw : (geo?.fw ?? 256),
    fh: g ? g.fh : (geo?.fh ?? 256),
  };
}
