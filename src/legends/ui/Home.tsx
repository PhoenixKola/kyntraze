/** The Fracture Legends home: three artwork-led modes, compact secondary doors, and the options/back footer. */
import { isUnlockAll } from '../../core/profileStore';
import { LESSONS } from '../tutorial/lessons';
import type { LegendsSave } from '../save/save';
import { CardArt } from './Card';
import { ART } from '../content/artList';
import { artUrl, Ic, lgArt } from './Kit';
import { useExitLabel } from '../../ui/exitLabel';

export type Door = 'duel' | 'adventure' | 'online' | 'academy' | 'library' | 'lab' | 'champions' | 'rules' | 'options';

export function Home({ save, everything, note, onNote, onOpen, onExit, rootRef }: { save: LegendsSave; everything: boolean; note: string; onNote: (s: string) => void; onOpen: (d: Door) => void; onExit: () => void; rootRef: React.RefObject<HTMLElement | null> }) {
  const exitLabel = useExitLabel();
  const r = save.record, run = save.adventure.run, done = LESSONS.filter(l => save.academy.done.includes(l.id)).length;
  const tile = (id: Door, art: string, title: string, line: string, test: string, extra: Record<string, boolean> = {}) =>
    <button type="button" className={`lgh-tile ${id}`} onClick={() => onOpen(id)} data-testid={test} {...extra}><span className="lgh-art" style={{ backgroundImage: `url(${lgArt(art)})` }} aria-hidden="true"/><span className="lgh-txt"><b>{title}</b><small>{line}</small></span></button>;
  const chip = (id: Door, icon: string, title: string, line: string, test: string) =>
    <button type="button" className="lgh-chip" onClick={() => onOpen(id)} data-testid={test}><Ic n={icon}/><span><b>{title}</b><small>{line}</small></span></button>;
  return <main ref={rootRef} className="lg-title lgh" data-testid="lg-title">
    <div className={`lg-title-bg ${ART.has('key_title') ? '' : 'plain'}`} aria-hidden="true" style={ART.has('key_title') ? { backgroundImage: `url(${artUrl('key_title')})` } : undefined}/>
    {!ART.has('key_title') && <div className="lg-title-heroes" aria-hidden="true"><CardArt card="kai_champion"/><CardArt card="ren_champion"/></div>}
    <header className="lgh-brand"><p>KYNTRAZE</p><h1><span>FRACTURE</span><span>LEGENDS</span></h1><h2>The Holographic Duel</h2>{isUnlockAll() && <p className="unlocked" data-testid="lg-unlocked">EVERYTHING UNLOCKED · SEPARATE SAVE</p>}</header>
    <nav className="lgh-main" aria-label="Fracture Legends">
      <div className="lgh-tiles">
        {tile('duel', 'tile_duel', 'Duel', r.wins || r.losses || r.draws ? `${r.wins} won · ${r.losses} lost · ${r.draws} drawn` : 'You against the table', 'lg-duel-open', { 'data-pad-default': true, 'data-pad-start': true })}
        {tile('adventure', 'tile_paths', 'The Fractured Paths', run && !run.result ? `Run in progress · chapter ${run.chapter} of 5` : save.adventure.profile.victories ? `${save.adventure.profile.victories} won · a new route every run` : 'A card adventure across five realms', 'lg-adventure-open')}
        {tile('online', 'tile_online', 'Online Friend Duels', 'Host a table or join a friend with a code', 'lg-online-open')}
      </div>
      <div className="lgh-chips">
        {chip('academy', 'ac_confirm', 'Academy', `${save.academy.graduated ? 'Graduated' : `${done} of ${LESSONS.length} lessons`} · learn by playing`, 'lg-academy-open')}
        {chip('library', 'rs_shard', 'Collection & Decks', everything ? 'Every card · build your own decks' : `${save.shards} Echo Shards · build your own decks`, 'lg-library-open')}
        {chip('lab', 'ac_react', 'Practice Lab', 'Pick a position, a deck and a difficulty', 'lg-lab-open')}
        {chip('champions', 'ra_champion', 'Champions', 'Five champions: forms, fusion and familiars', 'lg-champions-open')}
        {chip('rules', 'st_oath', 'Rules', 'How a duel is played', 'lg-rules-open')}
      </div>
    </nav>
    <footer className="lgh-foot"><button type="button" className="lg-btn quiet" onClick={onExit} data-testid="lg-back" data-pad-cancel>← {exitLabel}</button>
      <button type="button" className="lg-btn" onClick={() => onOpen('options')} data-testid="lg-options-open">Options</button></footer>
    {note && <p className="lg-note" role="alert">{note}<button type="button" onClick={() => onNote('')} aria-label="Dismiss">×</button></p>}
  </main>;
}
