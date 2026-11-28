/** The codex: lessons, the keepers' forms, every foe faced, seen story scenes (replayable) and the controls. */
import { useState } from 'react';
import { ABILITIES, ENCOUNTERS, ENEMIES, FAMILIARS, HEROES } from '../content';
import { LESSONS } from '../campaign/lessons';
import { SCENES } from '../campaign/story';
import { roster, seenScenes, type CampaignState } from '../campaign/state';
import { unlockedForms, type Profile } from '../progression/profile';
import { portraitUrl } from '../presentation/views';
import { art, icon } from './format';

type Page = 'lessons' | 'keepers' | 'foes' | 'story' | 'controls';
const PAGES: [Page, string][] = [['lessons', 'How to fight'], ['keepers', 'Keepers'], ['foes', 'Bestiary'], ['story', 'Story'], ['controls', 'Controls']];
const CONTROLS: [string, string, string][] = [
  ['Walk', 'WASD or arrows · click the ground', 'Left stick or D-pad'], ['Use / talk', 'E or Enter · click', 'A'], ['Camp menu', 'Esc or M', 'Start'],
  ['Menus', 'Arrows · Enter · Esc', 'D-pad · A · B'], ['Dodge', 'Space', 'A'], ['Parry', 'F', 'X'], ['Timed strike', 'Space', 'A'], ['Skip a sequence', 'Tab', 'Y'], ['Pause battle', 'Esc', 'Start'],
];
export function Codex({ campaign, profile, onReplay }: { campaign: CampaignState; profile: Profile; onReplay: (scene: string) => void }) {
  const [page, setPage] = useState<Page>('lessons'), [hero, setHero] = useState('kai');
  const met = Object.entries(ENCOUNTERS).filter(([id]) => profile.cleared[id]).flatMap(([id, e]) => e.sizes.flatMap(s => s.enemies).map(x => [x, id] as const));
  const foes = [...new Map(met).keys()], joined = roster(campaign), seen = seenScenes(campaign), forms = unlockedForms(profile, hero);
  return <section className="tx-codex" aria-label="Codex" data-testid="tx-codex">
    <nav aria-label="Codex pages">{PAGES.map(([id, label]) => <button key={id} type="button" className={page === id ? 'on' : ''} onClick={() => setPage(id)} data-testid={`tx-codex-${id}`}>{label}</button>)}</nav>
    <div className="page">
      {page === 'lessons' && <ol className="lessons">{LESSONS.map(l => <li key={l.id}><b>{l.title}</b><p>{l.text}</p></li>)}</ol>}
      {page === 'keepers' && <div className="keepers"><div className="who">{joined.map(h => <button key={h} type="button" className={hero === h ? 'on' : ''} onClick={() => setHero(h)}><img src={portraitUrl(h, 0)} alt=""/>{HEROES[h].name}</button>)}</div>
        <p><b>{HEROES[hero].title}</b> · {HEROES[hero].role} · bonded familiar: {FAMILIARS[hero].name}</p>
        {HEROES[hero].forms.map(f => forms.includes(f.id) ? <article key={f.id}><header><img src={portraitUrl(hero, f.id)} alt=""/><div><b>{f.name}</b><small>{f.edge}</small></div></header>
          <ul>{f.abilities.map(a => ABILITIES[a]).filter(a => a.kind === 'attack' || a.kind === 'technique' || a.kind === 'signature').map(a => <li key={a.id}><img src={icon(a.icon)} alt=""/><span><b>{a.name}</b><small>{a.text}</small></span></li>)}</ul></article>
          : <article key={f.id} className="sealed"><header><span className="q">?</span><div><b>An unawakened form</b><small>The party screen shows how to awaken it.</small></div></header></article>)}</div>}
      {page === 'foes' && (foes.length === 0 ? <p className="empty">Nothing recorded yet. Foes are written down once you have beaten them.</p> : <ul className="foes">{foes.map(id => { const f = ENEMIES[id]; return <li key={id}><img src={art(`chip/${f.art}.webp`)} alt=""/><div><b>{f.name}</b>
        <small>{f.weak.length ? `Weak: ${f.weak.join(', ')}` : 'No weakness'}{f.resist.length ? ` · Resists: ${f.resist.join(', ')}` : ''}</small><small>{[...new Set(f.abilities)].map(m => ABILITIES[m]?.name).filter(Boolean).join(' · ')}</small></div></li>; })}</ul>)}
      {page === 'story' && (seen.length === 0 ? <p className="empty">No scenes yet.</p> : <ul className="scenes">{seen.map(id => { const s = SCENES[id]; return <li key={id}><button type="button" onClick={() => onReplay(id)} data-testid={`tx-replay-${id}`}><small>{s.chapter ? `Chapter ${s.chapter}` : ''} · {s.place}</small><b>{s.title}</b><em>REPLAY</em></button></li>; })}</ul>)}
      {page === 'controls' && <table><thead><tr><th>Action</th><th>Keyboard and mouse</th><th>Controller</th></tr></thead><tbody>{CONTROLS.map(r => <tr key={r[0]}><th scope="row">{r[0]}</th><td>{r[1]}</td><td>{r[2]}</td></tr>)}</tbody></table>}
    </div>
  </section>;
}
