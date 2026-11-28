/** The quest log: the current objective, the optional trials and every side quest and discovery that has opened. */
import { AREAS } from '../campaign/areas';
import { QUESTS, TRIALS } from '../campaign/steps';
import { CHAPTERS } from '../campaign/story';
import { chapterOf, completed, objective, passed, questOpen, questParts, rewardName, type CampaignState } from '../campaign/state';
import { ITEMS } from '../content/items';
import { HEROES } from '../content';
import type { Profile } from '../progression/profile';
import { NPC_NAMES } from '../campaign/things';
import { icon, itemEffects } from './format';

export function Quests({ campaign, profile }: { campaign: CampaignState; profile: Profile }) {
  const o = objective(campaign, profile), ch = CHAPTERS[chapterOf(campaign) - 1], open = QUESTS.filter(q => questOpen(campaign, q)), trials = TRIALS.filter(t => passed(campaign, t.after));
  return <section className="tx-quests" aria-label="Quest log" data-testid="tx-quests">
    <article className="main"><small>{completed(campaign) ? 'THE STORY IS COMPLETE' : `CHAPTER ${ch.n} · ${ch.name.toUpperCase()}`}</small><b data-testid="tx-quest-main">{o.text}</b>{!completed(campaign) && <em>{AREAS[o.area].name}</em>}</article>
    {trials.map(t => { const done = !!profile.cleared[t.encounter]; return <article key={t.encounter} className={done ? 'done' : 'trial'}><small>OPTIONAL TRIAL · {AREAS[t.area].name}</small><b>{t.name}</b><p>{done ? 'Answered.' : `A boss waits for ${HEROES[t.needs].name}. Winning awakens a new form.`}</p></article>; })}
    {open.map(q => { const state = campaign.quests[q.id], n = questParts(campaign, q), item = ITEMS[q.reward];
      return <article key={q.id} className={state === 'done' ? 'done' : ''} data-testid={`tx-quest-${q.id}`}><small>{q.kind === 'quest' ? 'SIDE QUEST' : 'DISCOVERY'} · {AREAS[q.area].name}</small><b>{q.name}</b>
        <p>{state === 'done' ? 'Complete.' : q.kind === 'discovery' ? q.hint : state !== 'active' ? `Speak with ${NPC_NAMES[q.giver!]}.` : n >= q.parts.length ? `Return to ${NPC_NAMES[q.giver!]}.` : `${q.hint} ${n} of ${q.parts.length} found.`}</p>
        <div className="reward" title={itemEffects(item)}><img src={icon(item.icon)} alt=""/><span><b>{rewardName(q.reward)}</b><small>{itemEffects(item)}</small></span><em><img src={icon('cur_shard')} alt="shards"/>{q.shards}</em></div></article>; })}
    {!open.length && <p className="empty">Side quests appear as the story reaches each realm.</p>}
  </section>;
}
