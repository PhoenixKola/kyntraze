/** Convergence options, on the shared options page. Every setting acts at once: volumes and mute drive the audio bus, reduced effects and motion the scene, speed the playback, the timer the planning clock. */
import { useState } from 'react';
import { ARENAS, type ArenaId, type Settings } from '../save/save';
import { arenaCard } from '../presentation/arenaArt';
import {
  ChoiceRow,
  DemoFlash,
  DemoSound,
  DemoSpeed,
  KeyRows,
  OptionsScreen,
  PictureRow,
  SliderRow,
  SwitchRow,
  type OptionTab,
} from '../../ui/Options';

import { AccessRows } from '../../ui/AccessRows';

type Tab = 'audio' | 'graphics' | 'controls' | 'access';
const TABS: readonly OptionTab<Tab>[] = [
  { id: 'audio', label: 'Audio' },
  { id: 'graphics', label: 'Graphics' },
  { id: 'controls', label: 'Controls' },
  { id: 'access', label: 'Accessibility' },
];
const ARENA_INFO: Record<ArenaId, { label: string; text: string }> = {
  gloam: { label: 'Gloam Circuit', text: 'A sunken circuit-city vault. Teal conduit light drifts through the haze.' },
  ashen: { label: 'Ashen Reliquary', text: 'A burnt cathedral. Ash falls and embers rise from the broken shrines.' },
  aether: { label: 'Aetherfall Citadel', text: 'The celestial war-room open to the sky, lit by brass lanterns.' },
  paradox: { label: 'Paradox Expanse', text: 'A mirror void. Ripples spread across a glassy floor beneath drifting rifts.' },
};
const KEYS: { t: string; rows: [string, string][] }[] = [
  {
    t: 'Planning',
    rows: [
      ['1 2 3 4 5', 'Buy the matching offer'],
      ['R', 'Reroll the shop'],
      ['E', 'Train: buy XP'],
      ['L', 'Lock the shop'],
      ['S', 'Sell the chosen unit'],
      ['Z', 'Take back the last sale'],
      ['G', 'Ready for battle'],
    ],
  },
  {
    t: 'Board and menus',
    rows: [
      ['Tab', 'Move between controls'],
      ['← ↑ ↓ →', 'Move over the board'],
      ['Enter', 'Pick up and place a unit'],
      ['Esc', 'Deselect, then pause'],
    ],
  },
  {
    t: 'Controller',
    rows: [
      ['D-pad', 'Move'],
      ['A', 'Select'],
      ['B', 'Go back'],
    ],
  },
];
export function OptionsPanel({
  settings: s,
  onChange,
  onClose,
  doneTestId,
}: {
  settings: Settings;
  onChange: (s: Settings) => void;
  onClose: () => void;
  doneTestId: string;
}) {
  const [tab, setTab] = useState<Tab>('audio'),
    set = (p: Partial<Settings>) => onChange({ ...s, ...p });
  const vol = (k: 'master' | 'music' | 'sfx', label: string, note: string) => (
    <SliderRow
      label={label}
      note={note}
      value={s[k]}
      onChange={v => set({ [k]: v })}
      testId={`cv-opt-${k}`}
      show={<DemoSound level={k === 'master' ? s.master : s.master * s[k]} off={s.mute} />}
    />
  );
  return (
    <OptionsScreen<Tab>
      kicker="Fracture Convergence"
      tabs={TABS}
      tab={tab}
      onTab={setTab}
      onClose={onClose}
      bodyTestId="cv-options"
      doneTestId={doneTestId}
    >
      {tab === 'audio' && (
        <>
          {vol('master', 'Master volume', 'Everything you hear.')}
          {vol('music', 'Music', 'The score of the menus, the planning and the fights.')}
          {vol('sfx', 'Effects', 'Strikes, abilities, coins and the interface.')}
          <SwitchRow
            label="Mute everything"
            note="Silences music and effects without changing the sliders."
            on={s.mute}
            onChange={b => set({ mute: b })}
            testId="cv-opt-mute"
            show={<DemoSound level={s.master} off={s.mute} />}
          />
        </>
      )}
      {tab === 'graphics' && (
        <>
          <PictureRow
            label="Battle arena"
            note="Only the look changes: board, distances and rules are the same in all four."
            value={s.arena}
            options={ARENAS.map(id => ({ value: id, src: arenaCard(id), ...ARENA_INFO[id] }))}
            onChange={a => set({ arena: a })}
            testId={a => `cv-arena-${a}`}
          />
          <SwitchRow
            label="Reduced effects"
            note="Fewer particles and bolts, simpler hit sparks. Damage numbers and health bars stay."
            on={s.reducedEffects}
            onChange={b => set({ reducedEffects: b })}
            testId="cv-opt-fx"
            show={<DemoFlash calm={s.reducedEffects} />}
          />
          <ChoiceRow<1 | 1.5 | 2>
            label="Battle speed"
            note="How fast fights play out offline. Speed never changes a result."
            value={s.speed}
            onChange={v => set({ speed: v })}
            options={[
              { value: 1, label: '1×' },
              { value: 1.5, label: '1.5×' },
              { value: 2, label: '2×' },
            ]}
            show={<DemoSpeed rate={s.speed} />}
          />
        </>
      )}
      {tab === 'controls' && (
        <>
          <SwitchRow
            label="Show key hints"
            note="The legend along the bottom of the planning screen."
            on={s.hints}
            onChange={b => set({ hints: b })}
            testId="cv-opt-hints"
          />
          {KEYS.map(g => (
            <KeyRows key={g.t} title={g.t} rows={g.rows} />
          ))}
        </>
      )}
      {tab === 'access' && (
        <>
          <SwitchRow
            label="Reduced motion"
            note="No bobbing, shaking or drifting scenery. Focus rings and meaning stay."
            on={s.reducedMotion}
            onChange={b => set({ reducedMotion: b })}
            testId="cv-opt-motion"
            show={<DemoFlash calm={s.reducedMotion} />}
          />
          <ChoiceRow<'standard' | 'long' | 'off'>
            label="Planning timer"
            note="How long you have to buy and place before each fight."
            value={s.prepTimer}
            onChange={v => set({ prepTimer: v })}
            options={[
              { value: 'standard', label: 'Standard', hint: '45 seconds.' },
              { value: 'long', label: 'Long', hint: '90 seconds.' },
              { value: 'off', label: 'Off', hint: 'Planning never ends on its own.' },
            ]}
          />
          <AccessRows />
        </>
      )}
    </OptionsScreen>
  );
}
