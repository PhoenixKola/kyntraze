/** The quest log: the current objective first, then quests grouped by what they need from you (turn in, in progress, not started, optional trials, finished), each with a state badge, progress and its reward. */
import type { ReactNode } from 'react';
import { AREAS } from '../campaign/areas';
import { QUESTS, TRIALS } from '../campaign/steps';
import { CHAPTERS } from '../campaign/story';
import { chapterOf, completed, objective, passed, questOpen, questParts, rewardName, type CampaignState } from '../campaign/state';
import { ITEMS } from '../content/items';
import { HEROES } from '../content';
import type { Profile } from '../progression/profile';
import { NPC_NAMES } from '../campaign/things';
import { icon, itemEffects } from './format';

type Stage = 'turnin' | 'active' | 'open' | 'done';
const STAGE: Record<Stage, string> = { turnin: 'Ready to turn in', active: 'In progress', open: 'Not started', done: 'Complete' };
export function Quests({ campaign, profile }: { campaign: CampaignState; profile: Profile }) {
  const o = objective(campaign, profile), ch = CHAPTERS[chapterOf(campaign) - 1], open = QUESTS.filter(q => questOpen(campaign, q)), trials = TRIALS.filter(t => passed(campaign, t.after));
  const rows = open.map(q => { const state = campaign.quests[q.id], n = questParts(campaign, q), total = q.parts.length;
    const stage: Stage = state === 'done' ? 'done' : q.kind === 'discovery' ? (n > 0 ? 'active' : 'open') : state !== 'active' ? 'open' : n >= total ? 'turnin' : 'active';
    const step = stage === 'done' ? 'Complete.' : q.kind === 'discovery' ? q.hint : state !== 'active' ? `Speak with ${NPC_NAMES[q.giver!]}.` : n >= total ? `Return to ${NPC_NAMES[q.giver!]}.` : `${q.hint} ${n} of ${total} found.`;
    return { q, stage, n, total, step };
  });
  const card = (r: (typeof rows)[number]) => { const item = ITEMS[r.q.reward];
    return <article key={r.q.id} className={`qc ${r.stage} ${r.stage === 'done' ? 'done' : ''}`} data-testid={`tx-quest-${r.q.id}`}>
      <header><span className={`state ${r.stage}`}>{STAGE[r.stage]}</span><small>{r.q.kind === 'quest' ? 'Side quest' : 'Discovery'} · {AREAS[r.q.area].name}</small></header>
      <b className="name">{r.q.name}</b>
      <p className="step"><i aria-hidden="true">{r.stage === 'turnin' ? '!' : r.stage === 'done' ? '✓' : '›'}</i>{r.step}</p>
      {r.total > 1 && r.stage !== 'done' && <div className="prog" role="progressbar" aria-valuenow={r.n} aria-valuemax={r.total} aria-label={`${r.n} of ${r.total}`}><span><i style={{ width: `${(Math.min(r.n, r.total) / r.total) * 100}%` }}/></span><small aria-hidden="true">{Math.round((Math.min(r.n, r.total) / r.total) * 100)}%</small></div>}
      <div className="reward" title={itemEffects(item)}><img src={icon(item.icon)} alt=""/><span><b>{rewardName(r.q.reward)}</b><small>{itemEffects(item)}</small></span><em><img src={icon('cur_shard')} alt="shards"/>{r.q.shards}</em></div>
    </article>; };
  const group = (title: string, list: typeof rows, extra?: ReactNode) => (list.length || extra) ? <section className="qgroup" aria-label={title}><h3>{title}<em>{list.length || ''}</em></h3><div className="qgrid">{extra}{list.map(card)}</div></section> : null;
  const trialCards = trials.map(t => {
    const done = !!profile.cleared[t.encounter];
    return (
      <article key={t.encounter} className={`qc trial ${done ? 'done' : ''}`}>
        <header>
          <span className={`state ${done ? 'done' : 'trial'}`}>{done ? 'Answered' : 'Optional trial'}</span>
          <small>{AREAS[t.area].name}</small>
        </header>
        <b className="name">{t.name}</b>
        <p className="step">
          <i aria-hidden="true">{done ? '✓' : '⚔'}</i>
          {done ? 'Answered.' : `A boss waits for ${HEROES[t.needs].name}. Winning awakens a new form.`}
        </p>
      </article>
    );
  });
  return <section className="tx-quests" aria-label="Quest log" data-testid="tx-quests">
    <article className="main"><small>{completed(campaign) ? 'THE STORY IS COMPLETE' : `CHAPTER ${ch.n} · ${ch.name.toUpperCase()}`}</small><b data-testid="tx-quest-main">{o.text}</b>{!completed(campaign) && <em><i aria-hidden="true">◈</i>{AREAS[o.area].name}</em>}</article>
    {group('Ready to turn in', rows.filter(r => r.stage === 'turnin'))}
    {group('In progress', rows.filter(r => r.stage === 'active'))}
    {group('Not started', rows.filter(r => r.stage === 'open'))}
    {trialCards.length > 0 && <section className="qgroup" aria-label="Optional trials"><h3>Optional trials<em>{trialCards.length}</em></h3><div className="qgrid">{trialCards}</div></section>}
    {group('Complete', rows.filter(r => r.stage === 'done'))}
    {!open.length && <p className="empty">Side quests appear as the story reaches each realm.</p>}
  </section>;
}
