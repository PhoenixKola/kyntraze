/** The camp menu: party and equipment, shop and rest, the encounter archive, the quest log, the codex and options, all over the paused map. */
import { Num } from '../../ui/Num';
import { LESSON_BY_ID } from '../campaign/lessons';
import { has, mark, roster, type CampaignState } from '../campaign/state';
import { MATERIALS } from '../content/items';
import type { Difficulty } from '../content/contracts';
import { freePoints, type Done, type Profile } from '../progression/profile';
import type { TacticsSettings } from '../presentation/BattleController';
import { Archive } from './Archive';
import { Camp } from './Camp';
import { Codex } from './Codex';
import { CampOptions } from './CampOptions';
import { Quests } from './Quests';
import { Roster } from './Roster';
import { Talents } from './Talents';
import { art, icon } from './format';
import { CloseX } from '../../ui/Frame';

export type MenuTab = 'party' | 'talents' | 'camp' | 'archive' | 'quests' | 'codex' | 'options';
const MENU_TABS: [MenuTab, string, string][] = [
  ['party', 'Party', 'menu_tactics'],
  ['talents', 'Talents', 'menu_talents'],
  ['camp', 'Shop and rest', 'menu_shop'],
  ['archive', 'War table', 'menu_archives'],
  ['quests', 'Quests', 'menu_quest'],
  ['codex', 'Codex', 'menu_map'],
  ['options', 'Options', 'menu_settings'],
];
const SCENE: Record<MenuTab, string> = {
  party: 'hub_bg.webp',
  talents: 'hub_bg.webp',
  camp: 'shop_bg.webp',
  archive: 'maps/world.webp',
  quests: 'hub_bg.webp',
  codex: 'hub_bg.webp',
  options: 'hub_bg.webp',
};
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
export function CampMenu({
  tab,
  onTab,
  campaign,
  profile,
  settings,
  canRest,
  said,
  onApply,
  onCampaign,
  onSettings,
  onDifficulty,
  onRematch,
  onReplay,
  onExport,
  onImport,
  onClose,
  onTitle,
}: Props) {
  const joined = roster(campaign),
    teach = tab === 'party' && campaign.tutorials && !has(campaign, 'lesson:equipment') && profile.inventory.length > 0;
  const scene = SCENE[tab],
    points = joined.reduce((n, h) => n + freePoints(profile, h), 0);
  return (
    <div className={`tx-overlay tm tm-camp ${tab}`} data-testid="tx-campmenu" role="dialog" aria-label="Camp menu">
      <div className="tm-bg" key={scene} aria-hidden="true" style={{ backgroundImage: `url(${art(scene)})` }} />
      <header>
        <nav className="tm-menu" role="tablist" aria-label="Camp screens">
          {MENU_TABS.map(([id, label, ico]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'on' : ''}
              onClick={() => onTab(id)}
              data-testid={`tx-tab-${id}`}
            >
              <img src={icon(ico)} alt="" />
              <span>{label}</span>
              {id === 'talents' && points > 0 && (
                <em className="tag" title={`${points} talent points to spend`}>
                  {points}
                </em>
              )}
            </button>
          ))}
        </nav>
        <ul className="tm-purse" aria-label="Wallet" data-testid="tx-wallet">
          <li title="Fracture Shards">
            <img src={icon('cur_shard')} alt="Fracture Shards" />
            <b data-testid="tx-shards">
              <Num value={profile.shards} />
            </b>
          </li>
          {Object.entries(MATERIALS).map(([m, name]) => (
            <li key={m} title={name}>
              <img src={icon(`mat_${m}`)} alt={name} />
              <b>{profile.materials[m] ?? 0}</b>
            </li>
          ))}
        </ul>
        <CloseX onClick={onClose} testId="tx-menu-close" />
      </header>
      <div className="tm-camp-body" key={tab}>
        {said && (
          <p className="tm-said" role="status">
            {said}
          </p>
        )}
        {teach && (
          <p className="tm-teach" role="note">
            <b>{LESSON_BY_ID.equipment.title}</b> {LESSON_BY_ID.equipment.text}{' '}
            <button type="button" className="kz-b" onClick={() => onCampaign(mark(campaign, 'lesson:equipment'))} data-testid="tx-teach-ok">
              Got it
            </button>
          </p>
        )}
        {tab === 'party' && (
          <Roster
            profile={profile}
            onApply={onApply}
            joined={joined}
            leader={campaign.leader}
            onLead={h => onCampaign({ ...campaign, leader: h })}
          />
        )}
        {tab === 'talents' && <Talents profile={profile} onApply={onApply} joined={joined} />}
        {tab === 'camp' && <Camp profile={profile} onApply={onApply} canRest={canRest} joined={joined} />}
        {tab === 'archive' && <Archive profile={profile} onPick={onRematch} />}
        {tab === 'quests' && <Quests campaign={campaign} profile={profile} />}
        {tab === 'codex' && <Codex campaign={campaign} profile={profile} onReplay={onReplay} />}
        {tab === 'options' && (
          <div className="tm-opts">
            <CampOptions
              settings={settings}
              onSettings={onSettings}
              difficulty={profile.difficulty}
              onDifficulty={onDifficulty}
              tutorials={!!campaign.tutorials}
              onTutorials={on => onCampaign({ ...campaign, tutorials: on })}
            />
            <aside>
              <h2>Your save</h2>
              <p>Progress is saved as you play.</p>
              <button type="button" className="kz-b primary" onClick={onTitle} data-testid="tx-to-title">
                Save and return to the title
              </button>
              <button
                type="button"
                className="kz-b"
                onClick={() => onCampaign({ ...campaign, flags: campaign.flags.filter(f => !f.startsWith('lesson:')), tutorials: true })}
                data-testid="tx-relearn"
              >
                Teach the lessons again
              </button>
              <h2>Keep a copy</h2>
              <p>Export writes your Tactics progress to a file. Importing one replaces the current progress.</p>
              <button type="button" className="kz-b" onClick={onExport} data-testid="tx-export">
                Export the save
              </button>
              <label className="kz-b">
                Import a save
                <input
                  type="file"
                  accept="application/json,.json"
                  data-testid="tx-import"
                  onChange={e => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void f.text().then(onImport);
                  }}
                />
              </label>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
