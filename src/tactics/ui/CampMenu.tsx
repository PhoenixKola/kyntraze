/** The camp menu: party and equipment, shop and rest, the encounter archive, the quest log, the codex and options, all over the paused map. */
import { Num } from '../../ui/Num';
import { ASSET_BASE } from '../../app/assetBase';
import { LESSON_BY_ID } from '../campaign/lessons';
import { has, mark, roster, type CampaignState } from '../campaign/state';
import { MATERIALS } from '../content/items';
import type { Difficulty } from '../content/contracts';
import type { Done, Profile } from '../progression/profile';
import type { TacticsSettings } from '../presentation/BattleController';
import { Archive } from './Archive';
import { Camp } from './Camp';
import { Codex } from './Codex';
import { Options } from './Options';
import { Quests } from './Quests';
import { Roster } from './Roster';
import { icon } from './format';
import { ModalX } from '../../app/ui/Chrome';

export type MenuTab = 'party' | 'camp' | 'archive' | 'quests' | 'codex' | 'options';
const MENU_TABS: [MenuTab, string, string][] = [['party', 'PARTY', 'menu_tactics'], ['camp', 'SHOP & REST', 'menu_shop'], ['archive', 'ARCHIVE', 'menu_archives'], ['quests', 'QUESTS', 'menu_quest'], ['codex', 'CODEX', 'menu_map'], ['options', 'OPTIONS', 'menu_settings']];
interface Props {
  tab: MenuTab;
  onTab: (t: MenuTab) => void;
  campaign: CampaignState;
  profile: Profile;
  settings: TacticsSettings;
  canRest: boolean;
  said: string;
  onApply: (d: Done) => void;
  onCampaign: (c: CampaignState) => void;
  onSettings: (s: TacticsSettings) => void;
  onDifficulty: (d: Difficulty) => void;
  onRematch: (id: string) => void;
  onReplay: (scene: string) => void;
  onExport: () => void;
  onImport: (text: string) => void;
  onClose: () => void;
  onTitle: () => void;
}
export function CampMenu({ tab, onTab, campaign, profile, settings, canRest, said, onApply, onCampaign, onSettings, onDifficulty, onRematch, onReplay, onExport, onImport, onClose, onTitle }: Props) {
  const joined = roster(campaign), teach = tab === 'party' && campaign.tutorials && !has(campaign, 'lesson:equipment') && profile.inventory.length > 0;
  return <div className="tx-overlay tx-campmenu" data-testid="tx-campmenu" role="dialog" aria-label="Camp menu">
    <div className="tx-menu-bg" aria-hidden="true" style={{ backgroundImage: `url(${ASSET_BASE}art/tactics/${tab === 'camp' ? 'shop_bg' : 'hub_bg'}.webp)` }}/><div className="tx-menu-shade" aria-hidden="true"/>
    <header><nav className="tx-hubtabs" role="tablist" aria-label="Camp screens">{MENU_TABS.map(([id, label, ico]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => onTab(id)} data-testid={`tx-tab-${id}`}><img src={icon(ico)} alt=""/><span>{label}</span></button>)}</nav>
      <ul className="tx-wallet" aria-label="Wallet" data-testid="tx-wallet"><li><img src={icon('cur_shard')} alt="Fracture Shards"/><b data-testid="tx-shards"><Num value={profile.shards}/></b></li>{Object.entries(MATERIALS).map(([m, name]) => <li key={m} title={name}><img src={icon(`mat_${m}`)} alt={name}/><b>{profile.materials[m] ?? 0}</b></li>)}</ul>
      <ModalX onClose={onClose} testId="tx-menu-close"/></header>
    <div className="tx-campbody">
      {said && <p className="tx-said" role="status">{said}</p>}
      {teach && <p className="tx-teach" role="note"><b>{LESSON_BY_ID.equipment.title}</b> {LESSON_BY_ID.equipment.text} <button type="button" className="tx-link-btn" onClick={() => onCampaign(mark(campaign, 'lesson:equipment'))} data-testid="tx-teach-ok">Got it</button></p>}
      {tab === 'party' && <Roster profile={profile} onApply={onApply} joined={joined} leader={campaign.leader} onLead={h => onCampaign({ ...campaign, leader: h })}/>}
      {tab === 'camp' && <Camp profile={profile} onApply={onApply} canRest={canRest} joined={joined}/>}
      {tab === 'archive' && <Archive profile={profile} onPick={onRematch}/>}
      {tab === 'quests' && <Quests campaign={campaign} profile={profile}/>}
      {tab === 'codex' && <Codex campaign={campaign} profile={profile} onReplay={onReplay}/>}
      {tab === 'options' && <div className="tx-optpage"><Options settings={settings} onSettings={onSettings} difficulty={profile.difficulty} onDifficulty={onDifficulty} tutorials={campaign.tutorials} onTutorials={on => onCampaign({ ...campaign, tutorials: on })}/>
        <div className="tx-optacts">
          <button type="button" className="tx-btn" onClick={() => onCampaign({ ...campaign, flags: campaign.flags.filter(f => !f.startsWith('lesson:')), tutorials: true })} data-testid="tx-relearn">TEACH THE LESSONS AGAIN</button>
          <button type="button" className="tx-btn" onClick={onTitle} data-testid="tx-to-title">SAVE AND RETURN TO TITLE</button>
          <small>Progress is saved as you play.</small>
          <button type="button" className="tx-btn quiet" onClick={onExport} data-testid="tx-export">EXPORT SAVE</button>
          <label className="tx-btn quiet">IMPORT SAVE<input type="file" accept="application/json,.json" data-testid="tx-import" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void f.text().then(onImport); }}/></label>
          <small>Export keeps a copy of your Tactics progress as a file. Importing replaces the current progress.</small></div></div>}
    </div>
  </div>;
}
