import { CARD } from '../../content/cards';
import type { GameEvent, Side, Snap } from '../../core/types';
import { lgCue } from '../audio';
import { ALLEGIANCE_TINT as TINT } from '../kits';
import { HAND, SH, SW, TEAM, coreAt, coreHit, feetAt, fieldAt } from '../layout';
import type { LegendsScene } from '../LegendsScene';

const MARK_TINT = { brand: 0xff4b2e, trace: 0x8fd8ff, oath: 0xb48cff, weight: 0xe0b24a } as const;

const MARK_NAME = { brand: 'ASH BRAND', trace: 'STAR TRACE', oath: 'OATH MARK', weight: 'GRAVITY WEIGHT' } as const;

/** Turns each step of the rules into something to watch. */
export class Beats {
  constructor(private readonly scene: LegendsScene) {}

  private wanted = 0;
  /** the card whose effect is being played out, and the unit it stands on */
  private cause: { card: string; unit: number | null } | null = null;

  /* ------------------------------------------------------------------ the event adapter */
  async show(e: GameEvent, before: Snap): Promise<void> {
    if (this.scene.ctl.settings.speed === 'instant') {
      this.scene.sync(e.snap);
      return;
    }
    const turn = ++this.wanted;
    this.scene.skipping = false;
    this.scene.fieldSnap = e.type === 'fuse' ? before : e.snap;
    if (e.type === 'trigger') this.cause = { card: e.card, unit: e.unit };
    else if (e.type === 'resolve') this.cause = { card: e.card, unit: null };
    else if (e.type === 'round' || e.type === 'play' || e.type === 'attack' || e.type === 'pass') this.cause = null;
    const find = (iid: number) => this.scene.actors.get(iid) ?? null,
      unitIn = (iid: number) => e.snap.players.flatMap(p => p.units).find(u => u?.iid === iid) ?? null;
    switch (e.type) {
      case 'start':
        await this.scene.wait(350);
        break;
      case 'round':
        lgCue('round');
        for (const a of this.scene.actors.values()) {
          a.exhausted = false;
        }
        await this.scene.wait(650);
        break;
      case 'draw':
        await this.scene.cinema.draw(e, this.cause);
        break;
      case 'burn':
        await this.scene.cinema.draw(e, this.cause);
        break;
      case 'play': {
        const was = before.players[e.side],
          now = e.snap.players[e.side],
          spent = was.energy + was.reserve - now.energy - now.reserve;
        if (spent > 0) {
          lgCue('draw', 0.6);
          const at = { x: 412, y: e.side === 0 ? 546 : 84 };
          this.scene.fx.number(at, `-${spent} ENERGY`, '#9fe0ff', 22);
          this.scene.fx.rising(at, 0x6fc0ff, 8);
          await this.scene.wait(160);
        }
        break;
      }
      case 'bank':
      case 'reserve': {
        const at = { x: 412, y: e.side === 0 ? 546 : 84 };
        lgCue('ward', 0.4);
        this.scene.fx.number(at, `+${e.amount} RESERVE`, '#ffd98a', 20);
        this.scene.fx.rising(at, 0xffc860, 8);
        await this.scene.wait(220);
        break;
      }
      case 'summon': {
        const u = e.snap.players[e.side].units[e.slot];
        if (!u) break;
        const a = await this.scene.actor(u);
        if (!a) break;
        this.scene.dress(a, u);
        await (CARD[u.card].token ? this.scene.forms.hatch(a) : this.scene.forms.emerge(a));
        if (u.form) this.scene.forms.banner(CARD[u.def].name, 'RETURNS IN THIS FORM', TINT[CARD[u.def].allegiance]);
        break;
      }
      case 'equip': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('equip');
        await this.scene.cinema.picture(e.card, { x: coreAt(e.side).x + 130, y: SH / 2 }, a.chest, [150, 36], 420);
        this.scene.fx.ring(a.chest, 0xffe3a0);
        a.hit(0.5, 0xffe3a0);
        this.scene.fx.rising(a.foot, 0xffe3a0);
        await this.scene.wait(260);
        break;
      }
      case 'field': {
        const at = fieldAt(e.side),
          tint = TINT[CARD[e.card].allegiance],
          old = before.players[e.side].field;
        if (old) {
          this.scene.cinema.shards(at, TINT[CARD[old.card].allegiance], 16);
          await this.scene.wait(220);
        }
        lgCue('field');
        this.scene.fx.ring(at, tint, 240, 100);
        this.scene.fx.rising(at, tint, 26);
        await this.scene.cinema.picture(e.card, { x: at.x + 90, y: at.y - 60 }, at, [220, 60], 560);
        break;
      }
      case 'cast': {
        const from = this.scene.attacks.caster(e.side, CARD[e.card].allegiance);
        lgCue('cast', 0.7);
        this.scene.fx.ring(from.at, TINT[CARD[e.card].allegiance], 80, 80);
        await this.scene.wait(420);
        break;
      }
      case 'resolve':
        await this.scene.attacks.technique(e.card, e.side, e.targets, before, e.boosted);
        break;
      case 'countered':
      case 'fizzle': {
        const at = { x: SW / 2, y: SH / 2 - 10 };
        this.scene.cinema.shards(at, e.type === 'fizzle' && e.reason === 'ward' ? 0x6fd8ff : 0xffd98a, 14);
        this.scene.fx.ring(at, 0xffd98a, 200, 120);
        this.scene.fx.number(at, e.type === 'countered' ? 'COUNTERED' : e.reason === 'ward' ? 'WARDED' : 'NO TARGET', '#ffe08a', 40);
        await this.scene.wait(620);
        break;
      }
      case 'awaken':
      case 'revert': {
        const a = find(e.unit),
          u = unitIn(e.unit);
        if (a && u) await this.scene.forms.transform(a, u, e.type, e.snap);
        break;
      }
      case 'fuse': {
        const champion = find(e.unit),
          beast = find(e.beast),
          u = unitIn(e.unit);
        if (!champion || !u) break;
        await this.scene.need(u.def, u.owner);
        if (beast) await this.scene.forms.merge(beast, champion);
        this.scene.fieldSnap = e.snap;
        await this.scene.forms.transform(champion, u, 'fuse', e.snap);
        break;
      }
      case 'reform': {
        const u = e.snap.players[e.side].units[e.slot];
        if (u) await this.scene.forms.reform(u, this.scene.actors.get(e.champion));
        await this.scene.wait(180);
        break;
      }
      case 'fusionLost': {
        const at = feetAt(e.side, e.slot);
        lgCue('death', 0.7);
        this.scene.fx.rising(at, TINT[CARD[e.card].allegiance], 22);
        this.scene.fx.number({ x: at.x, y: at.y - 40 }, 'FAMILIAR LOST', '#ffb0a0', 24);
        await this.scene.wait(480);
        break;
      }
      case 'attack':
      case 'block': {
        const ids = e.type === 'attack' ? e.attackers : e.blocks.map(p => p[1]);
        lgCue(e.type === 'block' ? 'guard' : 'swing', 0.6);
        if (e.type === 'block')
          for (const id of ids) {
            const a = find(id);
            if (a) this.scene.fx.number({ x: a.chest.x, y: a.chest.y - 30 }, 'BLOCK', '#bfe8ff', 24);
          }
        await Promise.all(
          ids.map(async id => {
            const a = find(id);
            if (!a) return;
            this.scene.fx.ring(a.home, TEAM[a.side], 150 * a.home.scale, 180 * a.home.scale);
            a.busy = true;
            a.hit(0.3, TEAM[a.side]);
            await this.scene.tw(
              a,
              { x: a.home.x, y: a.home.y + (a.side === 0 ? -14 : 14), size: 1.05, lift: 0.3, yaw: 0, pitch: 0 },
              220,
              'Back.easeOut',
            );
          }),
        );
        await this.scene.wait(220);
        break;
      }
      case 'clash':
        this.scene.fighting(true);
        for (const lane of e.lanes) {
          if (this.scene.skipping) break;
          const a = find(lane.attacker),
            t = lane.blocker === null ? null : find(lane.blocker);
          if (a && (t || lane.toCore > 0)) await this.scene.attacks.strike(a, t, lane, before);
        }
        this.scene.fieldSnap = { ...e.snap, attack: null };
        await Promise.all(
          [...this.scene.actors.values()]
            .filter(x => !x.dead && (x.y !== x.home.y || x.size !== 1))
            .map(x => this.scene.motion.rest(x, 220)),
        );
        break;
      case 'damage': {
        const a = find(e.unit);
        if (!a || e.combat) break;
        lgCue('hit');
        const u = unitIn(e.unit) ?? before.players.flatMap(p => p.units).find(x => x?.iid === e.unit);
        this.scene.ctl.wound(e.unit, e.amount);
        this.scene.fx.number(a.chest, `-${e.amount}`, '#ff8a6a');
        this.scene.fx.burst(a.chest, 0xff7a4a);
        this.scene.motion.react(a, e.amount / Math.max(1, (u?.health ?? 0) + e.amount));
        await this.scene.wait(340);
        break;
      }
      case 'core': {
        if (e.combat) break;
        const at = coreHit(e.side);
        lgCue('core');
        await this.scene.fx.bolt({ x: coreAt((1 - e.side) as Side).x + 50, y: coreAt((1 - e.side) as Side).y }, at, 0xff6a3a, 320);
        this.scene.ctl.woundCore(e.side, e.amount);
        this.scene.fx.number(at, `-${e.amount}`, '#ff6a5a', 46);
        this.scene.fx.burst(at, 0xff5a3a, 20, 90);
        this.scene.shake();
        await this.scene.wait(300);
        break;
      }
      case 'barrier': {
        const a = find(e.unit);
        if (!a || e.combat) break;
        lgCue('ward');
        a.barrier = false;
        this.scene.cinema.shards(a.chest, 0xffd76a);
        this.scene.fx.ring(a.chest, 0xffd76a, 120, 150);
        this.scene.fx.number(a.chest, 'BARRIER', '#ffe08a', 24);
        await this.scene.wait(340);
        break;
      }
      case 'prevent': {
        const a = find(e.unit);
        if (!a || e.combat) break;
        lgCue('ward');
        this.scene.fx.ring(a.chest, 0xdfe8ff, 120, 140);
        this.scene.fx.number(a.chest, `GUARD ${e.amount}`, '#e4ecff', 24);
        await this.scene.wait(340);
        break;
      }
      case 'guard': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('ward', 0.7);
        a.guard += e.amount;
        this.scene.fx.ring(a.chest, 0xdfe8ff, 110, 140);
        this.scene.fx.number({ x: a.chest.x, y: a.chest.y - 20 }, `GUARD ${e.amount}`, '#e4ecff', 22);
        await this.scene.wait(300);
        break;
      }
      case 'mark': {
        const a = find(e.unit);
        if (!a) break;
        a[e.mark] = e.n;
        this.scene.fx.burst(a.chest, MARK_TINT[e.mark], 14, 55);
        this.scene.fx.number(a.chest, `${MARK_NAME[e.mark]} ${e.n}`, `#${MARK_TINT[e.mark].toString(16).padStart(6, '0')}`, 22);
        await this.scene.wait(300);
        break;
      }
      case 'consume': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('hit');
        a[e.mark] = 0;
        this.scene.fx.ring(a.chest, MARK_TINT[e.mark], 150, 150);
        this.scene.fx.burst(a.chest, MARK_TINT[e.mark], 24, 90);
        await this.scene.wait(280);
        break;
      }
      case 'exhaust': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('ward');
        a.exhausted = true;
        this.scene.fx.number(a.chest, 'LOCKED', '#c8d4ff', 24);
        await this.scene.wait(320);
        break;
      }
      case 'steady': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('ward');
        a.hit(0.4, 0xffe08a);
        this.scene.fx.ring(a.chest, 0xffe08a, 130, 160);
        this.scene.cinema.shards(a.chest, 0xc8d4ff, 8);
        this.scene.fx.number(a.chest, 'UNSHAKEN', '#ffe08a', 24);
        await this.scene.wait(360);
        break;
      }
      case 'heal': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('heal');
        a.hit(0.4, 0x7dffb0);
        this.scene.fx.rising(a.foot, 0x7dffb0, 16);
        this.scene.fx.number(a.chest, `+${e.amount}`, '#8dffb4');
        await this.scene.wait(380);
        break;
      }
      case 'buff': {
        const a = find(e.unit);
        if (!a) break;
        a.hit(0.4, 0xffd76a);
        this.scene.fx.rising(a.foot, 0xffd76a, 10);
        this.scene.fx.number(a.chest, `+${e.atk}/+${e.hp}`, '#ffe08a', 26);
        await this.scene.wait(300);
        break;
      }
      case 'keyword': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('ward', 0.7);
        if (e.keyword === 'barrier') a.barrier = true;
        if (e.keyword === 'ward') a.ward = true;
        this.scene.fx.ring(a.chest, e.keyword === 'breach' ? 0xff8a4a : e.keyword === 'ward' ? 0x6fd8ff : 0xffd76a, 110, 140);
        this.scene.fx.number({ x: a.chest.x, y: a.chest.y - 20 }, e.keyword.toUpperCase(), '#d8f4ff', 22);
        await this.scene.wait(320);
        break;
      }
      case 'trigger': {
        const a = e.unit === null ? null : find(e.unit);
        if (a) {
          a.hit(0.35, 0xffffff);
          this.scene.fx.ring(a.home, 0xffffff, 130, 160);
          await this.scene.wait(150);
        } else if (e.snap.players[e.side].field?.card === e.card) {
          // an open field at work: its light runs along the whole row
          const tint = TINT[CARD[e.card].allegiance],
            at = fieldAt(e.side);
          lgCue('field', 0.5);
          this.scene.fx.ring(at, tint, 150, 170);
          for (let slot = 0; slot < 5; slot++) this.scene.fx.rising(feetAt(e.side, slot), tint, 5);
          await this.scene.wait(320);
        }
        break;
      }
      case 'death': {
        const a = find(e.unit);
        if (a) await this.scene.attacks.fall(a);
        break;
      }
      case 'return': {
        const a = find(e.unit);
        if (!a) break;
        lgCue('cast');
        this.scene.fx.rising(a.foot, 0xb59bff, 18);
        a.busy = true;
        a.raise(true);
        a.hit(0.6, 0xb59bff);
        await this.scene.tw(a, { size: 1.15, lift: 0.8 }, 160, 'Back.easeOut');
        await this.scene.tw(
          a,
          { x: a.side === 0 ? HAND.x : SW / 2, y: a.side === 0 ? 640 : 10, size: 0.5, yaw: Math.PI, alpha: 0.2 },
          360,
          'Cubic.easeIn',
        );
        this.scene.actors.delete(a.iid);
        a.destroy();
        break;
      }
      case 'outcome':
        lgCue(e.outcome.winner === 0 ? 'win' : 'lose');
        await this.scene.cinema.ending(e.outcome.winner, this.scene.actors.values());
        break;
      default:
        break;
    }
    if (turn === this.wanted)
      for (const p of e.snap.players)
        for (const u of p.units) {
          if (!u) continue;
          const a = this.scene.actors.get(u.iid);
          if (a && a.card === u.def) this.scene.dress(a, u);
        }
  }
}
