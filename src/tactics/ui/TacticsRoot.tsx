/** Fracture Tactics entry point: its own screen tree (menu, battle) behind one title-screen button. One mounted Phaser canvas at a time, destroyed on every exit; its own recoverable save; never touches Rush progression. */
import Phaser from 'phaser';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ASSET_BASE } from '../../app/assetBase';
import { ARENAS, ARENA_IDS, ENCOUNTERS, ENCOUNTER_IDS, ENEMIES } from '../content';
import { BattleController, type Result, type TacticsSettings } from '../presentation/BattleController';
import { BattleScene } from '../presentation/BattleScene';
import { txDuck, txMusic, txStop } from '../presentation/audio';
import { restore as restoreState, type BattleOptions } from '../core/engine';
import type { BattleState } from '../core/types';
import { DIFFICULTY, type Difficulty } from '../content/contracts';
import { MATERIALS } from '../content/items';
import { claimVictory, contractOptions, contractSeed, spendSupplies, type Done, type Reward } from '../progression/profile';
import { moveFocus } from '../../app/ui/useControllerNav';
import { PartySelect } from './PartySelect';
import { Contracts } from './Contracts';
import { Roster } from './Roster';
import { Camp } from './Camp';
import { icon } from './format';
import { SH, SW } from '../presentation/views';
import { activeKey, browserKV, loadSave, recordResult, writeSave, type TacticsSave } from '../save/save';
import { BattleHud } from './BattleHud';
import '../tactics.css';

type Mode = 'practice' | 'contract';
interface Run { id: string; seed: number; training: boolean; party: string[]; mode: Mode; options?: BattleOptions; restore?: string; bag?: Record<string, number>; serial: number }
type Tab = 'contracts' | 'party' | 'camp' | 'practice';
const TABS: [Tab, string][] = [['contracts', 'CONTRACTS'], ['party', 'PARTY'], ['camp', 'CAMP'], ['practice', 'PRACTICE']];
const seedNow = () => (Date.now() ^ (Math.floor(Math.random() * 0x7fffffff))) & 0x7fffffff;

function Battle({ run, settings, saveRef, persist, onSettings, onRetry, onMenu }: { run: Run; settings: TacticsSettings; saveRef: React.MutableRefObject<TacticsSave>; persist: (s: TacticsSave) => void; onSettings: (s: TacticsSettings) => void; onRetry: () => void; onMenu: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [reward, setReward] = useState<Reward | null>(null);
  const ctl = useMemo(() => {
    const contract = run.mode === 'contract';
    // what the bag held at the last write: only the difference is taken from the profile
    let bag = { ...(run.bag ?? run.options?.supplies ?? {}) };
    const hooks = {
      onSafe: (json: string, st: BattleState) => {
        const profile = contract ? spendSupplies(saveRef.current.profile, bag, st.items) : saveRef.current.profile; bag = { ...st.items };
        persist({ ...saveRef.current, profile, session: { encounter: run.id, seed: run.seed, training: run.training, party: run.party, snapshot: json, at: Date.now(), mode: run.mode, bag } });
      },
      // the reward, the record and the cleared battle are one write: a reload can never claim it twice or lose it
      onOver: (r: Result, st: BattleState) => {
        let profile = saveRef.current.profile;
        if (contract && r.outcome === 'won') { const c = claimVictory(profile, run.id, st, bag); profile = c.profile; setReward(c.reward); }
        else if (contract) profile = spendSupplies(profile, bag, st.items);
        bag = { ...st.items };
        persist({ ...recordResult(saveRef.current, run.id, r.outcome === 'won', r.turns), profile, session: null });
      },
    };
    const restored = run.restore ? BattleController.fromSnapshot(run.restore, run.seed, settings, hooks) : null;
    return restored ?? new BattleController(run.id, run.seed, settings, run.options ?? { training: run.training, party: run.party }, hooks);
    // a battle is created once per run (serial); settings are applied live below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.serial]);
  ctl.settings = settings;
  useEffect(() => {
    const el = host.current; if (!el) return;
    const game = new Phaser.Game({ type: Phaser.AUTO, parent: el, width: SW, height: SH, backgroundColor: '#070d12', pixelArt: false, antialias: false, scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH }, scene: [new BattleScene(ctl)], input: { keyboard: false, gamepad: false } });
    if (import.meta.env.DEV) (window as unknown as { __TX_QA__?: unknown }).__TX_QA__ = { ctl, game };
    const nearest = () => { for (const k of Object.keys(game.textures.list)) if (k.startsWith('tx-h-') || k.startsWith('tx-foe')) game.textures.get(k).setFilter(Phaser.Textures.FilterMode.NEAREST); };
    const t = window.setInterval(() => { if (ctl.mode !== 'loading') { nearest(); window.clearInterval(t); } }, 120);
    return () => { window.clearInterval(t); delete (window as unknown as { __TX_QA__?: unknown }).__TX_QA__; game.destroy(true); txStop(); txDuck(1); txMusic('title'); };
  }, [ctl]);
  return <div className="tx-wrap"><div className="tx-stage" data-testid="tx-battle"><div className="tx-canvas" ref={host} aria-label="Fracture Tactics battlefield"/><BattleHud ctl={ctl} settings={settings} contract={run.mode === 'contract'} reward={reward} onSettings={onSettings} onRetry={onRetry} onMenu={onMenu} onLeave={() => onMenu()}/></div></div>;
}

export function TacticsRoot({ onExit }: { onExit: () => void }) {
  const kv = useMemo(() => browserKV(), []), key = useMemo(() => activeKey(), []);
  const loaded = useMemo(() => loadSave(kv, key), [kv, key]);
  const [save, setSave] = useState<TacticsSave>(loaded.save); const saveRef = useRef(save); saveRef.current = save;
  const [err, setErr] = useState(false), [note, setNote] = useState(loaded.recovered === 'backup' ? 'Your Tactics save was damaged and has been restored from its backup.' : loaded.recovered === 'fresh' ? 'Your Tactics save could not be read, so a fresh one was started. Fracture Rush is unaffected.' : '');
  const persist = useCallback((s: TacticsSave) => { saveRef.current = s; setSave(s); if (!writeSave(kv, s, key)) setErr(true); else setErr(false); }, [kv, key]);
  const [run, setRun] = useState<Run | null>(null), [sel, setSel] = useState(0), serial = useRef(0), [training, setTraining] = useState(false);
  const settings = save.settings; const setSettings = (s: TacticsSettings) => persist({ ...saveRef.current, settings: s });
  const [tab, setTab] = useState<Tab>('contracts'), [picking, setPicking] = useState<{ id: string; mode: Mode } | null>(null), [arena, setArena] = useState(0), [said, setSaid] = useState('');
  const root = useRef<HTMLElement>(null);
  const here = ENCOUNTER_IDS.filter(id => ENCOUNTERS[id].arena === ARENA_IDS[arena]);
  const toArena = (i: number) => { setArena((i + ARENA_IDS.length) % ARENA_IDS.length); setSel(0); };
  const start = (id: string, party: string[], mode: Mode, tr = training) => {
    if (mode === 'practice') { setPicking(null); setRun({ id, seed: seedNow(), training: tr, party, mode, serial: ++serial.current }); return; }
    const profile = saveRef.current.profile, o = contractOptions(profile, id, party);
    if (!o.ok) { setRun(null); setPicking({ id, mode }); setSaid(o.reason); return; }
    setPicking(null); setRun({ id, seed: contractSeed(profile, id), training: false, party, mode, options: o.options, serial: ++serial.current });
  };
  const resume = () => { const se = saveRef.current.session; if (!se) return; setRun({ id: se.encounter, seed: se.seed, training: se.training, party: se.party, mode: se.mode, bag: se.bag, restore: se.snapshot, serial: ++serial.current }); };
  const toMenu = () => { setRun(null); };
  const apply = (d: Done) => { if (!d.ok) { setSaid(d.reason); return; } setSaid(''); persist({ ...saveRef.current, profile: d.profile }); };
  useEffect(() => {
    if (run || picking) return;
    const h = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(), typing = e.target instanceof HTMLSelectElement;
      if (k === 'escape') onExit();
      else if (typing) return;
      else if (tab === 'practice') { if (['arrowleft', 'a'].includes(k)) setSel(s => (s + here.length - 1) % here.length); else if (['arrowright', 'd'].includes(k)) setSel(s => (s + 1) % here.length); else if (['arrowup', 'w', 'q'].includes(k)) toArena(arena - 1); else if (['arrowdown', 's', 'e'].includes(k)) toArena(arena + 1); else if (k === 'enter' || k === ' ') setPicking({ id: here[sel], mode: 'practice' }); else return; }
      else { const dir = ({ arrowup: 'UP', arrowdown: 'DOWN', arrowleft: 'LEFT', arrowright: 'RIGHT' } as const)[k as 'arrowup']; if (!dir || !root.current) return; moveFocus(root.current, dir); }
      e.preventDefault();
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  });
  if (run) return <Battle key={run.serial} run={run} settings={settings} saveRef={saveRef} persist={persist} onSettings={setSettings} onRetry={() => start(run.id, run.party, run.mode, run.training)} onMenu={toMenu}/>;
  if (picking) return <PartySelect encounter={picking.id} initial={save.party} profile={picking.mode === 'contract' ? save.profile : undefined} notice={said} onBack={() => { setPicking(null); setSaid(''); }} onBegin={party => { persist({ ...saveRef.current, party }); start(picking.id, party, picking.mode); }}/>;
  // a battle saved by an older rules version cannot be resumed
  const session = save.session && restoreState(save.session.snapshot) ? save.session : null;
  const look = ARENA_IDS[arena], TIER = { normal: 'PATROL', elite: 'ELITE', mixed: 'WARBAND', boss: 'BOSS' } as const, profile = save.profile;
  const bg = tab === 'practice' ? `${look}_bg` : tab === 'camp' ? 'shop_bg' : 'hub_bg';
  return <main ref={root} className={`tx-menu tx-hub tab-${tab}`} data-testid="tx-menu"><div key={bg} className="tx-menu-bg" aria-hidden="true" style={{ backgroundImage: `url(${ASSET_BASE}art/tactics/${bg}.webp)` }}/><div className="tx-menu-shade" aria-hidden="true"/>
    <header><button type="button" className="tx-btn quiet" onClick={onExit} data-testid="tx-back" data-pad-cancel>← BACK</button><div className="tx-title"><img src={`${ASSET_BASE}art/tactics/crest.webp`} alt="" draggable={false}/><div><p>KYNTRAZE</p><h1>FRACTURE TACTICS</h1><small>A turn-based party battle mode</small></div></div>
      <ul className="tx-wallet" aria-label="Wallet" data-testid="tx-wallet"><li><img src={icon('cur_shard')} alt="Fracture Shards"/><b data-testid="tx-shards">{profile.shards}</b></li>{Object.entries(MATERIALS).map(([m, name]) => <li key={m} title={name}><img src={icon(`mat_${m}`)} alt={name}/><b>{profile.materials[m] ?? 0}</b></li>)}</ul></header>
    <nav className="tx-hubtabs" role="tablist" aria-label="Tactics screens">{TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => { setTab(id); setSaid(''); }} data-testid={`tx-tab-${id}`}>{label}</button>)}</nav>
    {(note || err) && <p className="tx-note" role="alert">{err ? 'Could not write the Tactics save (storage blocked or full). You can keep playing; progress will not persist.' : note}<button type="button" onClick={() => setNote('')} aria-label="Dismiss">×</button></p>}
    <div className="tx-realm">
      {said && <p className="tx-said" role="status">{said}</p>}
      {tab === 'contracts' && <Contracts profile={profile} onPick={id => { setSaid(''); setPicking({ id, mode: 'contract' }); }}/>}
      {tab === 'party' && <Roster profile={profile} onApply={apply}/>}
      {tab === 'camp' && <Camp profile={profile} onApply={apply}/>}
      {tab === 'practice' && <>
        <nav className="tx-arenas" role="tablist" aria-label="Realms">{ARENA_IDS.map((id, i) => <button key={id} type="button" role="tab" aria-selected={arena === i} className={arena === i ? 'on' : ''} onClick={() => toArena(i)} data-testid={`tx-arena-${id}`}><span style={{ backgroundImage: `url(${ASSET_BASE}art/tactics/${id}_bg.webp)` }} aria-hidden="true"/><b>{ARENAS[id].name}</b><small>{ENCOUNTER_IDS.filter(e => ENCOUNTERS[e].arena === id && save.records[e]?.wins).length} / {ENCOUNTER_IDS.filter(e => ENCOUNTERS[e].arena === id).length} won</small></button>)}</nav>
        <p className="tx-blurb">{ARENAS[look].blurb} Practice opens every form and art at level 1 and pays nothing.</p>
        <section className="tx-cards" aria-label="Practice encounters">{here.map((id, i) => { const e = ENCOUNTERS[id], r = save.records[id], faces = [...new Set(e.sizes[2].enemies)].slice(0, 4);
          return <button key={id} type="button" className={`tx-enc-card ${e.tier} ${sel === i ? 'on' : ''}`} onClick={() => { setSel(i); setPicking({ id, mode: 'practice' }); }} onMouseEnter={() => setSel(i)} data-testid={`tx-card-${id}`}>
            <span className="tx-enc-faces" aria-hidden="true">{faces.map(f => <i key={f} style={{ backgroundImage: `url(${ASSET_BASE}art/tactics/chip/${ENEMIES[f].art}.webp)` }}/>)}</span>
            <u>{TIER[e.tier]}</u><b>{e.name}</b><small>{e.boss ? `${(ENEMIES[e.sizes[0].enemies[0]].phases?.length ?? 0) + 1} PHASES${ENEMIES[e.sizes[0].enemies[0]].parts ? ' · MULTI-PART' : ''}` : faces.map(f => ENEMIES[f].name).join(' · ')}</small><p>{e.text}</p><em>{r ? `${r.wins} won · ${r.losses} lost${r.bestTurns ? ` · best ${r.bestTurns} turns` : ''}` : 'Not yet attempted'}</em></button>; })}</section>
      </>}
    </div>
    <aside className="tx-side"><h3>Battle options</h3>
      <label>Timing prompts<select value={settings.timing} onChange={e => setSettings({ ...settings, timing: e.target.value as TacticsSettings['timing'] })} data-testid="tx-opt-timing"><option value="standard">Standard · 600 ms window</option><option value="extended">Extended · wider windows</option><option value="auto">Automatic defence (no prompts)</option></select></label>
      <label className="chk"><input type="checkbox" checked={settings.quick} onChange={e => setSettings({ ...settings, quick: e.target.checked })} data-testid="tx-opt-quick"/>Quick presentation</label>
      <label className="chk"><input type="checkbox" checked={settings.reduced} onChange={e => setSettings({ ...settings, reduced: e.target.checked })}/>Reduced effects</label>
      {tab === 'practice' ? <label className="chk"><input type="checkbox" checked={training} onChange={e => setTraining(e.target.checked)} data-testid="tx-opt-training"/>Training: every gauge starts full <small>(try any form or art at once)</small></label>
        : <label>Contract difficulty<select value={profile.difficulty} onChange={e => persist({ ...saveRef.current, profile: { ...saveRef.current.profile, difficulty: e.target.value as Difficulty } })} data-testid="tx-opt-difficulty">{(Object.keys(DIFFICULTY) as Difficulty[]).map(d => <option key={d} value={d}>{DIFFICULTY[d].name}</option>)}</select><small>{DIFFICULTY[profile.difficulty].text}</small></label>}
      {session && <div className="tx-resume"><b>Battle in progress</b><small>{ENCOUNTERS[session.encounter]?.name ?? 'Battle'} · {session.mode === 'contract' ? 'contract' : session.training ? 'training' : 'practice'}</small><button type="button" className="tx-btn primary" onClick={resume} data-testid="tx-resume-battle">RESUME</button></div>}
      <p className="tx-hint">{tab === 'practice' ? <><kbd>↑↓</kbd> realm · <kbd>←→</kbd> battle · <kbd>Enter</kbd> pick party · </> : <><kbd>Arrows</kbd> move · <kbd>Enter</kbd> choose · </>}<kbd>Esc</kbd> back. In battle: arrows, Enter, Esc; <kbd>Space</kbd> dodge, <kbd>F</kbd> parry.</p></aside>
  </main>;
}
