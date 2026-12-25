import { MAX_SPARKS, rgba } from './shared';
import { H, SPACES, W } from '../../content';
import { GAMES, type GameId } from '../../registry';
import { dist, type Pt } from '../../world/nav';
import type { CityRuntime } from '../runtime';

/** Light, sky, sparks and passing moments over the city. */
export class CityAir {
  constructor(private readonly city: CityRuntime) {}

  burst(x: number, y: number, color: string, n: number) {
    n = Math.min(n, MAX_SPARKS - this.city.sparks.length);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.city.seeds[i % 64],
        s = 40 + this.city.seeds[(i * 7) % 64] * 120;
      this.city.sparks.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 60,
        life: 0,
        max: 0.8 + this.city.seeds[(i * 3) % 64] * 0.7,
        s: 2 + this.city.seeds[(i * 5) % 64] * 3,
        c: i % 4 ? color : '#fff4d8',
      });
    }
  }
  stepSparks(dt: number) {
    this.city.sparks = this.city.sparks.filter(p => (p.life += dt) < p.max);
    for (const p of this.city.sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
    }
  }

  // ---- ambient mechanisms ---------------------------------------------------------------------------------------------------------------------------
  groundFx(g: CanvasRenderingContext2D, t: number, ax: string) {
    const A = this.city.space.ambient,
      calm = this.city.o.reduced;
    g.save();
    g.globalCompositeOperation = 'lighter';
    if (A.includes('compass')) {
      g.save();
      g.translate(806, 520);
      g.scale(1, 0.3);
      g.rotate(calm ? 0 : t * 0.12);
      g.strokeStyle = rgba('#ffe7a6', 0.28);
      g.lineWidth = 6;
      g.setLineDash([40, 24]);
      g.beginPath();
      g.arc(0, 0, 360, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.strokeStyle = rgba(ax, 0.2 + 0.12 * Math.sin(t * 1.4 + i));
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(Math.cos(a) * 60, Math.sin(a) * 60);
        g.lineTo(Math.cos(a) * 360, Math.sin(a) * 360);
        g.stroke();
      }
      g.restore();
    }
    if (A.includes('scan')) {
      const k = calm ? 0.5 : (t * 0.35) % 1;
      g.save();
      g.translate(790, 600);
      g.scale(1, 0.3);
      g.strokeStyle = rgba(ax, (1 - k) * 0.55);
      g.lineWidth = 6;
      g.beginPath();
      g.arc(0, 0, 60 + k * 520, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    if (A.includes('routes')) {
      g.save();
      g.strokeStyle = rgba('#ffe7a6', 0.4);
      g.lineWidth = 5;
      g.setLineDash([10, 18]);
      g.lineDashOffset = calm ? 0 : -t * 30;
      g.beginPath();
      g.moveTo(500, 760);
      g.bezierCurveTo(640, 640, 900, 780, 1080, 620);
      g.bezierCurveTo(1180, 560, 1240, 600, 1330, 540);
      g.stroke();
      g.restore();
    }
    if (A.includes('heat')) {
      const h = g.createLinearGradient(0, 640, 0, H);
      const p = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 0.9);
      h.addColorStop(0, 'rgba(255,90,30,0)');
      h.addColorStop(1, `rgba(255,90,30,${0.1 + p * 0.1})`);
      g.fillStyle = h;
      g.fillRect(0, 640, W, H - 640);
    }
    g.restore();
  }
  skyFx(g: CanvasRenderingContext2D, t: number, ax: string) {
    const A = this.city.space.ambient,
      calm = this.city.o.reduced;
    g.save();
    g.globalCompositeOperation = 'lighter';
    if (A.includes('beams') && !calm)
      for (let i = 0; i < 3; i++) {
        const a = Math.sin(t * 0.3 + i * 2.1) * 0.5,
          [x, y0] =
            this.city.space.id === 'arena'
              ? (
                  [
                    [522, 104],
                    [1365, 46],
                    [1477, 318],
                  ] as const
                )[i]
              : [300 + i * 500, 0];
        g.save();
        g.translate(x, y0);
        g.rotate(a * 0.4);
        const gr = g.createLinearGradient(0, 0, 0, 560);
        gr.addColorStop(0, rgba(ax, 0.16));
        gr.addColorStop(1, rgba(ax, 0));
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(-18, 0);
        g.lineTo(18, 0);
        g.lineTo(90, 560);
        g.lineTo(-90, 560);
        g.fill();
        g.restore();
      }
    if (A.includes('constellation')) {
      const n = 11,
        pts: Pt[] = [];
      for (let i = 0; i < n; i++) {
        const sx = 160 + ((i * 137) % 1280),
          sy = 90 + ((i * 53) % 250);
        pts.push([sx + (calm ? 0 : Math.sin(t * 0.4 + i) * 14), sy + (calm ? 0 : Math.cos(t * 0.35 + i * 1.3) * 10)]);
      }
      g.strokeStyle = rgba(ax, 0.22);
      g.lineWidth = 1.6;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++)
          if (dist(pts[i], pts[j]) < 300) {
            g.beginPath();
            g.moveTo(pts[i][0], pts[i][1]);
            g.lineTo(pts[j][0], pts[j][1]);
            g.stroke();
          }
      for (const p of pts) {
        g.fillStyle = rgba('#ffffff', 0.7);
        g.beginPath();
        g.arc(p[0], p[1], 3, 0, Math.PI * 2);
        g.fill();
      }
    }
    if (A.includes('mist'))
      for (let i = 0; i < 3; i++) {
        const x = (((calm ? 0 : t * (8 + i * 4)) + i * 620) % (W + 700)) - 350,
          y = 300 + i * 120;
        const gr = g.createRadialGradient(x, y, 20, x, y, 360);
        gr.addColorStop(0, 'rgba(255,255,255,.1)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.save();
        g.translate(0, y);
        g.scale(1, 0.32);
        g.translate(0, -y);
        g.fillRect(x - 380, y - 380, 760, 760);
        g.restore();
      }
    if (A.includes('crowd'))
      for (let i = 0; i < 46; i++) {
        const k = this.city.seeds[i % 64],
          left = i < 20,
          x = left ? 545 + i * 20 + k * 8 : 1070 + (i - 20) * 16 + k * 8,
          y = (left ? 186 : 166) + (i % 5) * 9 + k * 6,
          f = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * (2 + this.city.seeds[i % 64] * 3) + i);
        g.fillStyle = rgba(i % 3 ? '#ffe7a6' : '#9fc4ff', 0.1 + f * 0.35);
        g.fillRect(x, y, 3, 3);
      }
    if (A.includes('orbit') && !calm) {
      g.strokeStyle = rgba('#ffe7a6', 0.25);
      g.lineWidth = 3;
      g.save();
      g.translate(806, 250);
      g.scale(1, 0.18);
      g.rotate(t * 0.1);
      g.beginPath();
      g.arc(0, 0, 220, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    g.restore();
  }
  topFx(g: CanvasRenderingContext2D, t: number, ax: string) {
    const A = this.city.space.ambient,
      calm = this.city.o.reduced,
      n = calm ? 0.35 : 1;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const field = (count: number, f: (i: number, k: number) => void) => {
      for (let i = 0; i < Math.round(count * n); i++) f(i, this.city.seeds[i % 64]);
    };
    if (A.includes('motes'))
      field(44, (i, k) => {
        const x = (k * W + t * (5 + k * 9) + i * 41) % W,
          y = H * (0.3 + 0.65 * ((k * 3.7 + i * 0.13) % 1)) - (calm ? 0 : t * 6 * (0.4 + k));
        const yy = ((y % H) + H) % H;
        g.fillStyle = rgba(i % 4 ? '#ffffff' : ax, 0.18 + 0.4 * Math.abs(Math.sin(t * (0.6 + k) + i)));
        g.beginPath();
        g.arc(x, yy, 1.6 + k * 2, 0, Math.PI * 2);
        g.fill();
      });
    if (A.includes('embers'))
      field(54, (i, k) => {
        const life = (t * (0.12 + k * 0.1) + k * 5) % 1,
          x = ((k * 977 + i * 83) % W) + Math.sin(t + i) * 22,
          y = H - life * (H * 0.72);
        g.fillStyle = rgba(i % 3 ? '#ff8a3a' : '#ffd08a', (1 - life) * 0.8);
        g.beginPath();
        g.arc(x, y, 1.5 + k * 2.4, 0, Math.PI * 2);
        g.fill();
      });
    if (A.includes('fireflies'))
      field(20, (i, k) => {
        const x = (k * 1400 + 100 + Math.sin(t * 0.3 + i) * 90) % W,
          y = 460 + ((k * 380 + Math.cos(t * 0.4 + i * 2) * 50) % 380),
          p = 0.5 + 0.5 * Math.sin(t * 1.6 + i * 1.9);
        g.fillStyle = rgba('#e8ffb0', 0.15 + p * 0.7);
        g.shadowColor = '#d6ff8a';
        g.shadowBlur = 12;
        g.beginPath();
        g.arc(x, y, 2.4, 0, Math.PI * 2);
        g.fill();
      });
    if (A.includes('glints'))
      field(26, (i, k) => {
        const x = 80 + ((k * 1440 + i * 211) % 1440),
          y = 300 + ((k * 7.7 + i * 0.37) % 1) * 560,
          p = Math.max(0, Math.sin(t * 1.3 + i * 2.4));
        if (p < 0.2) return;
        g.strokeStyle = rgba('#ffffff', p * 0.8);
        g.lineWidth = 1.6;
        const r = 5 + p * 7;
        g.beginPath();
        g.moveTo(x - r, y);
        g.lineTo(x + r, y);
        g.moveTo(x, y - r);
        g.lineTo(x, y + r);
        g.stroke();
      });
    g.restore();
    if (A.includes('leaves')) {
      // petals fall from the two painted blossom canopies (top-left tree, right cherry tree) and fade on the way down, never across the whole screen
      const TREES = [
        [0, 560, 40, 420],
        [1030, 1300, 230, 330],
      ] as const;
      g.save();
      field(18, (i, k) => {
        const [x0, x1, cy, fall] = TREES[i % 2],
          life = (t * (0.06 + k * 0.05) + k * 7) % 1,
          x = x0 + k * (x1 - x0) + Math.sin(t * 0.7 + i) * 26 + life * 40,
          y = cy + life * fall;
        g.save();
        g.globalAlpha = Math.min(1, life * 6, (1 - life) * 3);
        g.translate(x, y);
        g.rotate(t * 0.8 + i);
        g.fillStyle = i % 5 === 4 ? 'rgba(150,210,120,.75)' : 'rgba(255,196,214,.88)';
        g.beginPath();
        g.ellipse(0, 0, 6, 3, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      });
      g.restore();
    }
  }
  momentFx(g: CanvasRenderingContext2D) {
    for (const f of this.city.fx) {
      const k = f.t / f.dur,
        a = Math.sin(Math.min(1, k) * Math.PI),
        [x, y] = f.at;
      g.save();
      g.globalCompositeOperation = 'lighter';
      if (f.kind === 'compass') {
        for (let i = 0; i < 6; i++) {
          const gate = SPACES.plaza.exits[i];
          g.strokeStyle = rgba(GAMES[gate.to as GameId].accent, a * 0.9);
          g.lineWidth = 6;
          g.setLineDash([18, 12]);
          g.lineDashOffset = -f.t * 60;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + (gate.at[0] - x) * Math.min(1, k * 2.2), y + (gate.at[1] - y) * Math.min(1, k * 2.2));
          g.stroke();
        }
      } else if (f.kind === 'altar') {
        g.strokeStyle = rgba('#ff6a3a', (1 - k) * 0.8);
        g.lineWidth = 6;
        g.beginPath();
        g.ellipse(x, y, 30 + k * 220, (30 + k * 220) * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (f.kind === 'gravity') {
        g.strokeStyle = rgba('#ffd36a', (1 - k) * 0.85);
        g.lineWidth = 4;
        g.beginPath();
        g.ellipse(x, y - 60, 220 * (1 - k * 0.7), 220 * (1 - k * 0.7) * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (f.kind === 'routemap') {
        // routes light up on the board's own parchment (decor-tactics-2 at 1300,586 h210), island to island
        g.save();
        g.globalCompositeOperation = 'source-over';
        g.beginPath();
        g.rect(1232, 434, 142, 101);
        g.clip();
        const R: Pt[] = [
            [1252, 455],
            [1258, 506],
            [1306, 482],
            [1352, 456],
            [1346, 509],
          ],
          seg = R.length - 1,
          reach = Math.min(1, k * 1.5) * seg;
        const route = () => {
          g.beginPath();
          g.moveTo(...R[0]);
          for (let i = 0; i < seg && i < reach; i++) {
            const u = Math.min(1, reach - i),
              [x0, y0] = R[i],
              [x1, y1] = R[i + 1];
            g.lineTo(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u);
          }
          g.stroke();
        };
        g.lineCap = 'round';
        g.strokeStyle = rgba('#5a300c', a * 0.55);
        g.lineWidth = 5;
        route();
        g.shadowColor = rgba('#ffb030', a);
        g.shadowBlur = 10;
        g.strokeStyle = rgba('#ffe6a0', a);
        g.lineWidth = 3;
        g.setLineDash([8, 5]);
        g.lineDashOffset = -f.t * 30;
        route();
        g.setLineDash([]);
        for (let i = 0; i <= seg && i <= reach; i++) {
          const p = Math.min(1, reach - i + 1),
            r = 3 + 9 * (1 - p) + 2 * Math.sin(f.t * 6 + i);
          g.fillStyle = rgba('#fff1c4', a * (0.5 + 0.5 * p));
          g.beginPath();
          g.arc(R[i][0], R[i][1], Math.max(2, r * 0.5 + 2), 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = rgba('#ffd98a', a * (1 - p * 0.6));
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(R[i][0], R[i][1], r + 3, 0, Math.PI * 2);
          g.stroke();
        }
        g.restore();
      } else if (f.kind === 'cards') {
        // three real Legends champion cards rise out of the orrery globe, fan out and turn face up
        const back = this.city.momentArt.get('legends-card-back'),
          faces = ['kai', 'sora', 'vex'].map(n => this.city.momentArt.get(`legends-card-${n}`)),
          gx = 330,
          gy = 487;
        if (back) {
          g.globalCompositeOperation = 'source-over';
          for (let i = 0; i < 3; i++) {
            const p = Math.min(1, Math.max(0, k * 1.7 - i * 0.14));
            if (p <= 0) continue;
            const e = 1 - (1 - p) ** 3,
              cx = gx + (i - 1) * 96 * e,
              cy = gy - 52 - 132 * e + (i === 1 ? -16 * e : 0);
            const turn = Math.min(1, Math.max(0, (p - 0.3) / 0.5)),
              sx = Math.cos(turn * Math.PI),
              img = sx > 0 ? back : (faces[i] ?? back),
              cw = 60 * Math.max(0.05, Math.abs(sx)),
              chh = 90,
              fade = Math.min(1, (1 - k) * 4);
            g.save();
            g.globalAlpha = fade * Math.min(1, p * 3) * 0.35;
            g.globalCompositeOperation = 'lighter';
            const beam = g.createLinearGradient(gx, gy, cx, cy);
            beam.addColorStop(0, 'rgba(190,150,255,0.9)');
            beam.addColorStop(1, 'rgba(190,150,255,0)');
            g.strokeStyle = beam;
            g.lineWidth = 14;
            g.beginPath();
            g.moveTo(gx, gy);
            g.lineTo(cx, cy + chh / 2);
            g.stroke();
            g.restore();
            g.save();
            g.translate(cx, cy);
            g.rotate((i - 1) * 0.14 * e);
            g.globalAlpha = fade * Math.min(1, p * 3);
            g.shadowColor = 'rgba(170,120,255,0.95)';
            g.shadowBlur = 18;
            g.drawImage(img, -cw / 2, -chh / 2, cw, chh);
            g.restore();
          }
        }
      } else if (f.kind === 'holotable') {
        // a scan sweeps the table's board (decor-convergence-3 at 1280,590) and a light column lifts the projection
        const tx = 1280,
          ty = 486;
        for (let i = 0; i < 3; i++) {
          const p = k * 1.4 - i * 0.18;
          if (p <= 0 || p >= 1) continue;
          g.strokeStyle = rgba('#8ff0ff', (1 - p) * a);
          g.lineWidth = 3;
          g.beginPath();
          g.ellipse(tx, ty, 30 + p * 140, (30 + p * 140) * 0.3, 0, 0, Math.PI * 2);
          g.stroke();
        }
        const col = g.createLinearGradient(tx, ty, tx, ty - 150);
        col.addColorStop(0, rgba('#8ff0ff', a * 0.45));
        col.addColorStop(1, rgba('#8ff0ff', 0));
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(tx - 70, ty);
        g.lineTo(tx - 40, ty - 150);
        g.lineTo(tx + 40, ty - 150);
        g.lineTo(tx + 70, ty);
        g.closePath();
        g.fill();
      } else if (f.kind === 'creature') {
        g.fillStyle = rgba('#ffb4c8', a * 0.9);
        for (let i = 0; i < 5; i++) {
          const hx = x + (i - 2) * 26 + Math.sin(f.t * 3 + i) * 6,
            hy = y - 100 - k * 70 - i * 5;
          g.beginPath();
          g.moveTo(hx, hy + 6);
          g.bezierCurveTo(hx - 12, hy - 6, hx - 4, hy - 12, hx, hy - 4);
          g.bezierCurveTo(hx + 4, hy - 12, hx + 12, hy - 6, hx, hy + 6);
          g.fill();
        }
      } else if (f.kind === 'rally') {
        const bx = x + Math.sin(k * Math.PI * 3) * 180,
          by = y - 40 - Math.abs(Math.sin(k * Math.PI * 3)) * 130;
        for (let i = 0; i < 8; i++) {
          const pk = Math.max(0, k - i * 0.012),
            tx = x + Math.sin(pk * Math.PI * 3) * 180,
            ty = y - 40 - Math.abs(Math.sin(pk * Math.PI * 3)) * 130;
          g.fillStyle = rgba('#fff2c0', (1 - i / 8) * a);
          g.beginPath();
          g.arc(tx, ty, 11 - i, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#fffbe8';
        g.beginPath();
        g.arc(bx, by, 11, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
  }
  drawSparks(g: CanvasRenderingContext2D) {
    if (!this.city.sparks.length) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const p of this.city.sparks) {
      g.globalAlpha = 1 - p.life / p.max;
      g.fillStyle = p.c;
      g.beginPath();
      g.arc(p.x, p.y, p.s, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}
