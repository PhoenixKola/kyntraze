import { rgba } from './shared';
import { UI_FONT } from '../../../ui/fonts';
import type { DecorDef } from '../../content';
import { GAMES, type GameId } from '../../registry';
import { loadImage, nexusArt } from '../assets';
import { LAYERS, type LayerDef } from '../../layers';
import { drawLayer } from '../layers';
import type { CityRuntime } from '../runtime';

/** The place itself: painted layers, decoration, portals and way signs. */
export class Scenery {
  constructor(private readonly city: CityRuntime) {}

  private portalGlow = 0;
  drawLayers(g: CanvasRenderingContext2D, cls: LayerDef['cls'], t: number) {
    LAYERS[this.city.space.id].forEach((L, i) => {
      const im = this.city.layers[i];
      if (L.cls === cls && im && !(L.calm === 'hide' && this.city.o.reduced)) {
        drawLayer(g, L, im, t, this.city.people.actOf(L), this.city.o.reduced);
        if (L.screen) this.drawScreen(g, L, im, t);
      }
    });
  }
  /** a layer's screen shows the district's real status (the same label and detail as its launch panel), never an invented score */
  private drawScreen(g: CanvasRenderingContext2D, L: LayerDef, im: HTMLImageElement, t: number) {
    const game = this.city.space.portal?.game,
      s = game ? this.city.o.statuses[game] : null;
    if (!s || !L.screen) return;
    const w = im.width * (L.h / im.height),
      x = L.at[0] - w / 2,
      y = L.at[1] - L.h,
      [a, b, c, d] = L.screen,
      sx = x + a * w,
      sy = y + b * L.h,
      sw = (c - a) * w,
      sh = (d - b) * L.h,
      cx = sx + sw / 2;
    g.save();
    g.beginPath();
    g.rect(sx, sy, sw, sh);
    g.clip();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const fit = (text: string, size: number, weight: number) => {
      let px = size;
      g.font = `${weight} ${px}px ${UI_FONT}`;
      while (px > 7 && g.measureText(text).width > sw - 14) {
        px -= 1;
        g.font = `${weight} ${px}px ${UI_FONT}`;
      }
    };
    const flick = this.city.o.reduced ? 1 : 0.92 + 0.08 * Math.sin(t * 2.3);
    g.shadowColor = 'rgba(120,190,255,0.9)';
    g.shadowBlur = 8;
    g.fillStyle = `rgba(236,246,255,${flick})`;
    fit(s.label, 16, 700);
    g.fillText(s.label, cx, sy + sh * 0.38);
    g.shadowBlur = 4;
    g.fillStyle = 'rgba(170,205,255,0.92)';
    fit(s.detail, 11, 500);
    g.fillText(s.detail, cx, sy + sh * 0.72);
    g.restore();
  }
  /** foreground occluders: fade toward 35 % while the avatar (or a target the player is near) is behind them, so the actor and prompts stay readable */
  drawFront(g: CanvasRenderingContext2D, t: number) {
    const [ax, ay] = this.city.avatar.pos,
      nt = this.city.near?.at;
    LAYERS[this.city.space.id].forEach((L, i) => {
      const im = this.city.layers[i];
      if (L.cls !== 'front' || !im) return;
      const w = (im.width * L.h) / im.height,
        [px, py] = L.pivot ?? [0.5, 1],
        x0 = L.at[0] - w * px,
        y0 = L.at[1] - L.h * py;
      const inside = (x: number, y: number) => x > x0 - 30 && x < x0 + w + 30 && y - 150 < y0 + L.h && y > y0 - 10;
      const want = inside(ax, ay) || (nt && inside(nt[0], nt[1])) ? 0.35 : 1,
        cur = this.city.frontFade.get(L.id) ?? want,
        next = cur + (want - cur) * 0.12;
      this.city.frontFade.set(L.id, next);
      drawLayer(g, L, im, t, this.city.people.actOf(L), this.city.o.reduced, next);
    });
  }
  drawDecor(g: CanvasRenderingContext2D, d: DecorDef, t: number) {
    const img = this.city.decor[this.city.space.decor.indexOf(d)];
    if (!img) return;
    const calm = this.city.o.reduced,
      k = d.h / img.height,
      w = img.width * k,
      ph = d.phase ?? 0;
    if (d.motion) {
      if (!d.sky) {
        g.fillStyle = 'rgba(0,0,0,.28)';
        g.beginPath();
        g.ellipse(d.at[0], d.at[1] + 2, w * 0.42, 9, 0, 0, Math.PI * 2);
        g.fill();
      }
      drawLayer(
        g,
        {
          id: `${this.city.space.id}-decor-${d.cell}`,
          img: '',
          at: d.at,
          h: d.h,
          cls: 'sort',
          motion: d.motion,
          flip: d.flip,
          pivot: d.pivot,
        },
        img,
        t,
        0,
        calm,
      );
      return;
    }
    g.save();
    g.translate(d.at[0], d.at[1]);
    if (d.anim === 'bob') g.translate(0, calm ? 0 : Math.sin(t * 1.2 + ph + d.at[0]) * 7);
    if (d.anim === 'orbit' && !calm) {
      const a = t * 0.35 + ph;
      g.translate(Math.cos(a) * 150, Math.sin(a) * 26);
    }
    if (d.sky) {
      g.globalAlpha = 0.95;
    }
    if (d.anim === 'sway' && !calm) g.transform(1, 0, Math.sin(t * 1.4 + d.at[0] * 0.01) * 0.045, 1, 0, 0);
    if (d.anim === 'pulse' || d.anim === 'flicker') {
      const glow =
        d.anim === 'flicker' ? 0.5 + 0.5 * Math.sin(t * 9 + d.at[0]) * Math.sin(t * 5.3) : 0.5 + 0.5 * Math.sin(t * 1.8 + d.at[0]);
      g.shadowColor = rgba(this.city.accent(), calm ? 0.3 : 0.2 + glow * 0.5);
      g.shadowBlur = 26;
    }
    if (d.flip) g.scale(-1, 1);
    if (!d.sky) {
      g.fillStyle = 'rgba(0,0,0,.28)';
      g.beginPath();
      g.ellipse(0, 2, w * 0.42, 9, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.drawImage(img, -w / 2, -d.h, w, d.h);
    g.restore();
  }
  drawPortal(g: CanvasRenderingContext2D, t: number, ax: string) {
    const p = this.city.space.portal!,
      img = this.city.portal;
    if (!img) return;
    const k = p.h / img.height,
      w = img.width * k,
      [bx, by] = p.at,
      near = this.city.nearPortal === p.game;
    this.portalGlow += ((near ? 1 : 0) - this.portalGlow) * 0.08;
    g.save();
    g.fillStyle = 'rgba(0,0,0,.3)';
    g.beginPath();
    g.ellipse(bx, by + 4, w * 0.46, 16, 0, 0, Math.PI * 2);
    g.fill();
    // aperture energy: a swirl and a pulsing core, clipped to the gateway's see-through opening
    if (this.city.hole && this.city.swirl) {
      const ow = Math.round(img.width / 2),
        oh = Math.round(img.height / 2);
      if (!this.city.energy || this.city.energy.width !== ow) {
        this.city.energy = document.createElement('canvas');
        this.city.energy.width = ow;
        this.city.energy.height = oh;
      }
      const e = this.city.energy.getContext('2d')!;
      e.globalCompositeOperation = 'source-over';
      e.clearRect(0, 0, ow, oh);
      const gr = e.createRadialGradient(ow / 2, oh * 0.55, 8, ow / 2, oh * 0.55, ow * 0.55);
      const a = 0.55 + this.portalGlow * 0.4 + (this.city.o.reduced ? 0 : Math.sin(t * 1.7) * 0.08);
      gr.addColorStop(0, rgba('#ffffff', a));
      gr.addColorStop(0.35, rgba(ax, a * 0.9));
      gr.addColorStop(1, rgba(ax, 0.12));
      e.fillStyle = gr;
      e.fillRect(0, 0, ow, oh);
      e.globalCompositeOperation = 'lighter';
      const sw = ow * 1.5;
      e.save();
      e.translate(ow / 2, oh * 0.55);
      e.rotate(this.city.o.reduced ? 0.4 : t * (0.35 + this.portalGlow * 0.6));
      e.globalAlpha = 0.55 + this.portalGlow * 0.35;
      e.drawImage(this.city.swirl, -sw / 2, -sw / 2, sw, sw);
      e.rotate(-t * 0.9);
      e.globalAlpha = 0.3;
      e.drawImage(this.city.swirl, -sw / 3, -sw / 3, sw / 1.5, sw / 1.5);
      e.restore();
      e.globalCompositeOperation = 'destination-in';
      e.drawImage(this.city.hole, 0, 0, ow, oh);
      g.drawImage(this.city.energy, bx - w / 2, by - p.h, w, p.h);
    }
    if (near) {
      g.shadowColor = rgba(ax, 0.9);
      g.shadowBlur = 36 + (this.city.o.reduced ? 0 : Math.sin(t * 4) * 8);
    }
    g.drawImage(img, bx - w / 2, by - p.h, w, p.h);
    g.restore();
    this.drawReaction(g, t, bx, by, w);
  }
  /** The district's earned decoration: a row of lit or dark lanterns beside the gate, from real (read-only) progress; a preview in ?unlock=all. */
  private drawReaction(g: CanvasRenderingContext2D, t: number, bx: number, by: number, w: number) {
    const game = this.city.space.portal!.game,
      s = this.city.o.statuses[game];
    if (!s) return;
    const n = Math.min(s.max, 6),
      left = bx - w * 0.5 - 36;
    for (let i = 0; i < n; i++) {
      const half = Math.ceil(n / 2),
        x = i < half ? left - i * 28 : bx + w * 0.5 + 36 + (i - half) * 28,
        y = by - 14;
      const on = i < s.level,
        pulse = this.city.o.reduced ? 1 : 0.8 + 0.2 * Math.sin(t * 2 + i),
        unreadable = s.state === 'unreadable';
      g.save();
      g.translate(x, y - 12);
      const r = 10;
      g.beginPath();
      g.moveTo(0, -r);
      g.lineTo(r * 0.7, 0);
      g.lineTo(0, r);
      g.lineTo(-r * 0.7, 0);
      g.closePath();
      g.fillStyle = 'rgba(8,10,20,.78)';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = on ? '#ffe7a6' : unreadable ? 'rgba(255,120,120,.6)' : 'rgba(190,200,230,.5)';
      g.stroke();
      if (on) {
        g.shadowColor = rgba(this.city.accent(), 0.95);
        g.shadowBlur = 18 * pulse;
        g.fillStyle = s.state === 'preview' ? '#cdbbff' : '#ffe7a6';
        g.beginPath();
        g.moveTo(0, -r * 0.55);
        g.lineTo(r * 0.38, 0);
        g.lineTo(0, r * 0.55);
        g.lineTo(-r * 0.38, 0);
        g.closePath();
        g.fill();
      }
      g.restore();
    }
  }
  exitMarkers(g: CanvasRenderingContext2D, t: number) {
    for (const x of this.city.space.exits) {
      const game = x.to !== 'plaza' ? (x.to as GameId) : null,
        col = game ? GAMES[game].accent : this.city.space.accent,
        r = x.r,
        pulse = this.city.o.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.2 + x.at[0]);
      g.save();
      g.translate(x.at[0], x.at[1]);
      g.scale(1, 0.34);
      g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.05);
      gr.addColorStop(0, rgba(col, 0.32 + pulse * 0.2));
      gr.addColorStop(0.7, rgba(col, 0.12));
      gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, r * 1.05, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = rgba(col, 0.85);
      g.lineWidth = 5;
      g.setLineDash([22, 14]);
      g.lineDashOffset = this.city.o.reduced ? 0 : -t * 22;
      g.beginPath();
      g.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, 0, r * 0.5, 0, Math.PI * 2);
      g.stroke();
      g.restore();
      g.save();
      g.translate(x.at[0], x.at[1] - 10);
      if (game) {
        const im = this.crests.get(game);
        if (im) {
          g.globalAlpha = 0.95;
          g.drawImage(im, -22, -52, 44, 44);
        }
      } else {
        g.fillStyle = rgba(col, 0.9);
        g.font = `600 15px ${UI_FONT}`;
        g.textAlign = 'center';
        g.fillText('PLAZA', 0, -22);
      }
      g.restore();
    }
  }
  crests = new Map<GameId, HTMLImageElement>();
  async loadCrests() {
    await Promise.all(
      (Object.keys(GAMES) as GameId[]).map(async id => {
        const im = await loadImage(nexusArt(`crest-${id}.webp`));
        if (im && !this.city.dead) this.crests.set(id, im);
      }),
    );
  }
}
