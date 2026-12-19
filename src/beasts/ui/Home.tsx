/** Home (continue / new journey / friend duel / records / options) and the new-journey flow: keeper name, look and starter choice. */
import { useState } from 'react';
import type { Journal } from '../core/progress';
import { SPECIES_BY_ID, STARTERS } from '../content/species';
import { completionPct } from '../core/session';
import { ZONE_BY_ID } from '../content/campaign';
import { AffChip, Btn, CreatureImg, Icon, MenuBtn, bArt } from './kit';
import { Bar } from './kit';
import { statsFor } from '../core/stats';
import { useExitLabel } from '../../ui/exitLabel';
import { useEscapeBack } from '../../ui/useEscapeBack';

export function Home({ journal, unlockAll, onContinue, onNew, onDuel, onRecords, onOptions, onExit, onAtlas }: { journal: Journal | null; unlockAll: boolean; onContinue: () => void; onNew: () => void; onDuel: () => void; onRecords: () => void; onOptions: () => void; onExit: () => void; onAtlas: () => void }) {
  const exitLabel = useExitLabel(); useEscapeBack(true, onExit);
  return (
    <main className="bs-home" data-testid="bs-home">
      <img className="bs-home-key" src={bArt('key/title.webp')} alt="" draggable={false} />
      <div className="bs-home-shade" />
      <div className="bs-motes" aria-hidden>
        {Array.from({ length: 22 }, (_, i) => (
          <i
            key={i}
            style={{
              ['--x' as string]: `${(i * 47) % 100}%`,
              ['--d' as string]: `${9 + ((i * 7) % 9)}s`,
              ['--s' as string]: `${(i * 1.3) % 9}s`,
              ['--z' as string]: `${0.3 + ((i * 13) % 10) / 10}em`,
            }}
          />
        ))}
      </div>
      <div className="bs-home-card">
        <header className="bs-logo">
          <small>KYNTRAZE</small>
          <h1>
            Fracture <span>Beasts</span>
          </h1>
          <p className="bs-tag-line">Discover · Befriend · Train · Evolve · Master</p>
        </header>
        {unlockAll && (
          <p className="bs-unlock" data-testid="bs-unlock">
            UNLOCK-ALL TEST JOURNAL · isolated save · never your real progress
          </p>
        )}
        <nav className="bs-menu" aria-label="Fracture Beasts menu">
          {journal ? (
            <MenuBtn
              v="primary"
              icon="book"
              label="Continue Journey"
              hint={`${journal.keeper.name} · ${ZONE_BY_ID[journal.zone].name} · ${completionPct(journal)}%`}
              onClick={onContinue}
              data-pad-default
              data-testid="bs-continue"
            />
          ) : null}
          <MenuBtn
            v={journal ? 'secondary' : 'primary'}
            icon="compass"
            label={journal ? 'New Journey' : 'Begin Your Journey'}
            hint={journal ? 'Replaces this journal after confirmation' : 'Choose a partner and step into the Haven'}
            onClick={onNew}
            data-pad-default={!journal || undefined}
            data-testid="bs-new"
          />
          <MenuBtn icon="swords" label="Friend Duel" hint="Private normalised duels, online or practice" onClick={onDuel} data-testid="bs-duel" />
          <div className="bs-tiles">
            <button type="button" className="bs-tile" onClick={onAtlas} disabled={!journal} title={journal ? undefined : 'Opens with your first journey'} data-testid="bs-atlas-home">
              <Icon n="map" size={24} />
              <b>Field Atlas</b>
              {!journal && <small>After you begin</small>}
            </button>
            <button type="button" className="bs-tile" onClick={onRecords} disabled={!journal} title={journal ? undefined : 'Opens with your first journey'} data-testid="bs-records">
              <Icon n="scroll" size={24} />
              <b>Records</b>
              {!journal && <small>After you begin</small>}
            </button>
            <button type="button" className="bs-tile" onClick={onOptions} data-testid="bs-options">
              <Icon n="cog" size={24} />
              <b>Options</b>
            </button>
          </div>
        </nav>
        <button type="button" className="bs-back-link" onClick={onExit} data-pad-cancel data-testid="bs-exit">
          <Icon n="back" size={16} /> {exitLabel}
        </button>
      </div>
      <footer className="bs-home-foot">A creature-collection adventure · single-player · no online required · no purchases</footer>
    </main>
  );
}

const LOOKS: { v: 0 | 1 | 2; name: string }[] = [{ v: 0, name: 'Wayfarer' }, { v: 1, name: 'Braid' }, { v: 2, name: 'Starlit' }];
export function NewJourney({ onStart, onBack }: { onStart: (name: string, look: 0 | 1 | 2, starter: (typeof STARTERS)[number]) => void; onBack: () => void }) {
  const [name, setName] = useState('Keeper'), [look, setLook] = useState<0 | 1 | 2>(0), [pick, setPick] = useState<(typeof STARTERS)[number]>('cinderling'), [step, setStep] = useState<'who' | 'partner'>('who');
  const sp = SPECIES_BY_ID[pick], st = statsFor(sp, 5);
  return (
    <main className="bs-new" data-testid="bs-newjourney">
      <img className="bs-home-key blur" src={bArt('key/title.webp')} alt="" draggable={false} />
      <div className="bs-home-shade" />
      {step === 'who' ? (
        <section className="bs-who2">
          <header className="bs-partner-head">
            <small>Step 1 of 2</small>
            <h2>Who are you, Keeper?</h2>
            <p>Pick a name and a look. Both can be remembered by the people of Haven.</p>
          </header>
          <label className="bs-who2-name">
            <span>Your name</span>
            <input value={name} maxLength={14} onChange={e => setName(e.target.value)} data-testid="bs-name" data-pad-default aria-label="Keeper name" />
          </label>
          <div className="bs-looks2" role="radiogroup" aria-label="Keeper look">
            {LOOKS.map(l => (
              <button
                key={l.v}
                type="button"
                role="radio"
                aria-checked={look === l.v}
                className={look === l.v ? 'on' : ''}
                onClick={() => setLook(l.v)}
                data-testid={`look-${l.v}`}
              >
                <span className="bs-starter-glow" aria-hidden />
                <img src={bArt(`npc/keeper${l.v}.webp`)} alt="" draggable={false} />
                <span className="bs-starter-name">{l.name}</span>
              </button>
            ))}
          </div>
          <div className="bs-row-end">
            <Btn v="quiet" onClick={onBack} data-pad-cancel>
              Back
            </Btn>
            <Btn v="primary" onClick={() => setStep('partner')} data-testid="bs-next" why={name.trim() ? undefined : 'Enter a name.'}>
              Choose a partner
            </Btn>
          </div>
        </section>
      ) : (
        <section className="bs-partner" data-aff={sp.aff}>
          <header className="bs-partner-head">
            <small>Step 2 of 2</small>
            <h2>Choose your first partner</h2>
            <p>They will walk beside you from the first step. The other two starters can be found later in the wild.</p>
          </header>
          <div className="bs-starters" role="radiogroup" aria-label="Starter">
            {STARTERS.map(id => {
              const s = SPECIES_BY_ID[id];
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={pick === id}
                  className={`bs-starter ${pick === id ? 'on' : ''}`}
                  data-aff={s.aff}
                  onClick={() => setPick(id)}
                  data-testid={`starter-${id}`}
                  data-pad-default={pick === id || undefined}
                >
                  <span className="bs-starter-glow" aria-hidden />
                  <CreatureImg id={id} className="big" />
                  <span className="bs-starter-name">{s.name}</span>
                  <AffChip a={s.aff} />
                  <em>{s.role}</em>
                </button>
              );
            })}
          </div>
          <section className="bs-starter-info" aria-live="polite">
            <div className="bs-starter-text">
              <h3>
                {sp.name}
                <AffChip a={sp.aff} />
              </h3>
              <p>{sp.blurb}</p>
              <p className="bs-starter-path">
                {sp.temperament} temperament · evolves into <b>{SPECIES_BY_ID[sp.to!].name}</b>, then <b>{SPECIES_BY_ID[SPECIES_BY_ID[sp.to!].to!].name}</b>
              </p>
            </div>
            <div className="bs-stats5">
              {(['hp', 'pow', 'grd', 'spi', 'spd'] as const).map(k => (
                <div key={k}>
                  <small>{{ hp: 'Health', pow: 'Power', grd: 'Guard', spi: 'Spirit', spd: 'Speed' }[k]}</small>
                  <Bar value={sp.base[k]} max={110} kind="bond" label={k} />
                  <b>{st[k]}</b>
                </div>
              ))}
            </div>
          </section>
          <div className="bs-row-end">
            <Btn v="quiet" onClick={() => setStep('who')} data-pad-cancel>
              Back
            </Btn>
            <Btn v="primary" onClick={() => onStart(name.trim() || 'Keeper', look, pick)} data-testid="bs-start">
              Begin with {sp.name}
            </Btn>
          </div>
        </section>
      )}
    </main>
  );
}
