/** The quest log: the story's own page on one side, with the chapter painting and the road so far; on the other everyone who asked for something, what is left to do and what it pays. */
import type { CSSProperties } from 'react';
import { AREAS } from '../campaign/areas';
import { QUESTS, TRIALS } from '../campaign/steps';
import { CHAPTERS } from '../campaign/story';
import { chapterOf, completed, objective, passed, questOpen, questParts, rewardName, type CampaignState } from '../campaign/state';
import { ENCOUNTERS, HEROES } from '../content';
import { ITEMS } from '../content/items';
import type { Profile } from '../progression/profile';
import { NPC_NAMES } from '../campaign/things';
import { Painting, bg, foeScene, leadOf, realmScene } from './Kit';
import { art, icon, itemEffects } from './format';

type Stage = 'turnin' | 'active' | 'open' | 'done';
const STAGE: Record<Stage, string> = { turnin: 'Ready to turn in', active: 'In progress', open: 'Not started', done: 'Complete' },
  ORDER: Stage[] = ['turnin', 'active', 'open', 'done'];
export function Quests({ campaign, profile }: { campaign: CampaignState; profile: Profile }) {
  const o = objective(campaign, profile),
    n = chapterOf(campaign),
    ch = CHAPTERS[n - 1],
    over = completed(campaign),
    open = QUESTS.filter(q => questOpen(campaign, q)),
    trials = TRIALS.filter(t => passed(campaign, t.after));
  const rows = open
    .map(q => {
      const state = campaign.quests[q.id],
        got = questParts(campaign, q),
        total = q.parts.length;
      const stage: Stage =
        state === 'done'
          ? 'done'
          : q.kind === 'discovery'
            ? got > 0
              ? 'active'
              : 'open'
            : state !== 'active'
              ? 'open'
              : got >= total
                ? 'turnin'
                : 'active';
      const step =
        stage === 'done'
          ? 'Finished.'
          : q.kind === 'discovery'
            ? q.hint
            : state !== 'active'
              ? `Speak with ${NPC_NAMES[q.giver!]}.`
              : got >= total
                ? `Return to ${NPC_NAMES[q.giver!]}.`
                : `${q.hint} ${got} of ${total} found.`;
      return { q, stage, got, total, step };
    })
    .sort((a, b) => ORDER.indexOf(a.stage) - ORDER.indexOf(b.stage));
  return (
    <section className="tm-quests" aria-label="Quest log" data-testid="tx-quests">
      <article className="story" style={bg(realmScene(over ? 'nexus' : ch.area))}>
        <div>
          <small>{over ? 'The story is complete' : `Chapter ${ch.n}`}</small>
          <h2>{over ? 'The watch is kept' : ch.name}</h2>
          <p data-testid="tx-quest-main">{o.text}</p>
          {!over && <em>{AREAS[o.area].name}</em>}
          <ol aria-label="Chapters">
            {CHAPTERS.map(c => (
              <li key={c.n} className={over || c.n < n ? 'done' : c.n === n ? 'on' : ''} title={c.n <= n ? c.name : undefined}>
                <i aria-hidden="true">{over || c.n < n ? '✓' : c.n}</i>
              </li>
            ))}
          </ol>
        </div>
      </article>
      <div className="asks">
        {!open.length && !trials.length && <p className="none">Side quests appear as the story reaches each realm.</p>}
        {rows.map((r, i) => {
          const item = ITEMS[r.q.reward];
          return (
            <article key={r.q.id} className={r.stage} data-testid={`tx-quest-${r.q.id}`} style={{ '--i': i } as CSSProperties}>
              <span
                className="pic"
                style={bg(r.q.giver ? art(`npc/portrait_${r.q.giver}.webp`) : realmScene(r.q.area))}
                aria-hidden="true"
              />
              <div className="say">
                <small>
                  <b>{STAGE[r.stage]}</b>
                  {AREAS[r.q.area].name}
                </small>
                <h3>{r.q.name}</h3>
                <p>{r.step}</p>
                {r.total > 1 && r.stage !== 'done' && (
                  <span
                    className="pips"
                    role="progressbar"
                    aria-valuenow={r.got}
                    aria-valuemax={r.total}
                    aria-label={`${r.got} of ${r.total}`}
                  >
                    {Array.from({ length: r.total }, (_, k) => (
                      <i key={k} className={k < r.got ? 'on' : ''} />
                    ))}
                  </span>
                )}
              </div>
              <div className="pays" title={itemEffects(item)}>
                <img src={icon(item.icon)} alt="" />
                <span>
                  <b>{rewardName(r.q.reward)}</b>
                  <small>{itemEffects(item)}</small>
                  <em>
                    <img src={icon('cur_shard')} alt="shards" />
                    {r.q.shards}
                  </em>
                </span>
              </div>
            </article>
          );
        })}
        {trials.map(t => {
          const done = !!profile.cleared[t.encounter];
          return (
            <article key={t.encounter} className={`trial ${done ? 'done' : ''}`}>
              <span className="pic" style={bg(foeScene(leadOf(t.encounter)))} aria-hidden="true" />
              <div className="say">
                <small>
                  <b>{done ? 'Answered' : 'Optional trial'}</b>
                  {AREAS[t.area].name}
                </small>
                <h3>{t.name}</h3>
                <p>
                  {done
                    ? `${ENCOUNTERS[t.encounter].name} was answered.`
                    : `A boss waits for ${HEROES[t.needs].name}. Winning awakens a new form.`}
                </p>
              </div>
              <div className={`pays hero ${t.needs}`}>
                <Painting hero={t.needs} />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
