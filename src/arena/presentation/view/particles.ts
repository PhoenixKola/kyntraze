import { UI_FONT } from '../../../ui/fonts';
import { TAU, clamp, glowLine, light, type Brush } from '../paint';
import type { ArenaView, Particle } from '../view';

/** Moves and draws every particle of one floor. */
export function drawParticles(view: ArenaView, b: Brush, sky: boolean) {
  let at = -1;
  const { c, dt } = b,
    keep: Particle[] = [];
  for (const p of view.parts) {
    if (p.alt >= 0.5 !== sky) {
      keep.push(p);
      continue;
    }
    if (p.alt !== at) {
      at = p.alt;
      view.lift(b, at);
    }
    const px = b.px;
    p.life -= dt;
    if (p.life <= 0) continue;
    keep.push(p);
    const u = 1 - p.life / p.max;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    c.save();
    switch (p.kind) {
      case 'ring':
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = (1 - u) ** 1.4;
        c.beginPath();
        {
          const r = p.size * (0.2 + 0.8 * (1 - (1 - u) ** 2.4));
          c.ellipse(p.x, p.y, r, r * p.flat, 0, 0, TAU);
        }
        glowLine(c, Math.max(px * 1.4, 7 * (1 - u)), p.col);
        break;
      case 'cone': {
        // the ring of vapour an athlete breaks through
        const r = p.size * (0.25 + 0.75 * (1 - (1 - u) ** 2.6));
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = (1 - u) ** 1.3;
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.beginPath();
        c.ellipse(0, 0, r * 0.36, r, 0, 0, TAU);
        glowLine(c, 2 + 8 * (1 - u), p.col);
        break;
      }
      case 'rise': {
        // a column of light between the floors
        const h = p.size * 3.4 * Math.min(1, u * 5),
          w = p.size * 0.5 * (1 - u),
          g = c.createLinearGradient(0, p.y - h, 0, p.y);
        g.addColorStop(0, `${p.col}00`);
        g.addColorStop(1, p.col);
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = (1 - u) * 0.75;
        c.fillStyle = g;
        c.fillRect(p.x - w, p.y - h, w * 2, h);
        c.fillStyle = '#ffffff';
        c.globalAlpha *= 0.6;
        c.fillRect(p.x - w * 0.3, p.y - h * 0.8, w * 0.6, h * 0.8);
        break;
      }
      case 'crack':
        // the floor splits where a dive lands
        c.globalAlpha = Math.min(1, (1 - u) * 1.8);
        c.translate(p.x, p.y);
        c.scale(1, 0.7);
        for (const [col, w] of [
          ['rgba(3,5,14,0.9)', 9],
          [p.col, 3.5],
        ] as const) {
          c.strokeStyle = col;
          c.lineWidth = w;
          c.lineJoin = 'miter';
          c.beginPath();
          for (let i = 0; i < 9; i++) {
            const q = (i / 9) * TAU + p.rot,
              L = p.size * (0.62 + 0.38 * Math.abs(Math.sin(i * 2.7 + p.rot))) * Math.min(1, u * 9 + 0.25);
            c.moveTo(Math.cos(q) * p.size * 0.14, Math.sin(q) * p.size * 0.14);
            c.lineTo(Math.cos(q + 0.14) * L * 0.5, Math.sin(q + 0.14) * L * 0.5);
            c.lineTo(Math.cos(q - 0.06) * L, Math.sin(q - 0.06) * L);
          }
          c.stroke();
        }
        break;
      case 'bloom':
        light(c, p.x, p.y, p.size * (0.7 + u * 0.5), p.col, (1 - u) * 0.85);
        break;
      case 'img':
        if (p.img) {
          const w = p.size * (p.grow < 0 ? 1.5 - u * 1.1 : 0.55 + 0.45 * (1 - (1 - u) ** 3)),
            h = w * (p.img.height / Math.max(1, p.img.width)) * p.flat;
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = Math.min(1, (1 - u) * 1.4) * 0.92;
          c.translate(p.x, p.y);
          if (p.rot && p.flat === 1) c.rotate(p.rot);
          c.drawImage(p.img, -w / 2, -h / 2, w, h);
        }
        break;
      case 'burst':
        if (view.imgs.burst) {
          const r = p.size * (0.4 + u * 0.9);
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = (1 - u) * 0.75;
          c.drawImage(view.imgs.burst, p.x - r, p.y - r, r * 2, r * 2);
        }
        break;
      case 'slash': {
        const r = p.size,
          sweep = 1.05 * (0.5 + 0.5 * p.grow),
          open = Math.min(1, u * 3);
        c.globalCompositeOperation = 'lighter';
        c.translate(p.x, p.y);
        c.scale(1, 0.86);
        c.rotate(p.rot);
        c.globalAlpha = (1 - u) * (0.35 + 0.65 * p.grow);
        c.fillStyle = p.col;
        c.beginPath();
        c.arc(0, 0, r, -sweep, -sweep + sweep * 2 * open);
        c.arc(-r * 0.28, 0, r * 0.92, -sweep * 0.86 + sweep * 1.72 * open, -sweep * 0.86, true);
        c.closePath();
        c.fill();
        c.strokeStyle = '#ffffff';
        c.lineWidth = 3.5;
        c.beginPath();
        c.arc(0, 0, r, -sweep * 0.8, -sweep * 0.8 + sweep * 1.6 * open);
        c.stroke();
        break;
      }
      case 'star': {
        const r = p.size * (u < 0.25 ? u * 4 : 1) * (1 - u * 0.5),
          w = r * 0.09 * (1 - u);
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 1 - u;
        c.translate(p.x, p.y);
        c.rotate(0.4 + u * 0.6);
        for (const [col, z] of [
          [p.col, 1],
          ['#ffffff', 0.6],
        ] as const) {
          c.fillStyle = col;
          c.beginPath();
          for (let i = 0; i < 8; i++) {
            const q = (i / 8) * TAU,
              d = i % 2 ? w * 1.4 : r * z * (i % 4 ? 0.55 : 1);
            c.lineTo(Math.cos(q) * d, Math.sin(q) * d);
          }
          c.fill();
        }
        break;
      }
      case 'conf':
        p.vx += Math.sin(view.clock * 3 + p.rot) * 90 * dt;
        c.globalAlpha = Math.min(1, (1 - u) * 3);
        c.translate(p.x, p.y);
        c.rotate(p.rot + u * 9);
        c.scale(1, Math.cos(u * 16 + p.rot));
        c.fillStyle = p.col;
        c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        break;
      case 'dust':
        p.vx *= 0.93;
        p.vy *= 0.93;
        c.globalAlpha = (1 - u) * 0.2;
        c.fillStyle = p.col;
        c.beginPath();
        c.ellipse(p.x, p.y, p.size * (0.6 + u), p.size * (0.4 + u * 0.6), 0, 0, TAU);
        c.fill();
        break;
      case 'word': {
        const pop = b.calm ? 1 : u < 0.12 ? 0.6 + (u / 0.12) * 0.55 : 1.15 - Math.min(0.15, (u - 0.12) * 1.2),
          z = Math.max(p.size, 17 * px);
        c.globalAlpha = Math.min(1, (1 - u) * 2.6);
        c.translate(p.x, p.y);
        c.transform(pop, 0, -0.2 * pop, pop, 0, 0);
        c.font = `800 italic ${z}px ${UI_FONT}`;
        c.textAlign = 'center';
        c.lineJoin = 'round';
        c.lineWidth = z * 0.24;
        c.strokeStyle = 'rgba(4,6,18,0.9)';
        c.strokeText(p.text ?? '', 0, 0);
        c.fillStyle = p.col;
        c.fillText(p.text ?? '', 0, 0);
        break;
      }
      default: {
        p.vx *= 1 - 4.2 * dt;
        p.vy *= 1 - 4.2 * dt;
        const v = Math.hypot(p.vx, p.vy),
          len = clamp(v * 0.045, p.size, 46),
          ux = v ? p.vx / v : 1,
          uy = v ? p.vy / v : 0;
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = Math.min(1, (1 - u) * 1.6);
        c.strokeStyle = p.col;
        c.lineCap = 'round';
        c.lineWidth = Math.max(px, p.size * (1 - u * 0.6));
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(p.x - ux * len, p.y - uy * len);
        c.stroke();
      }
    }
    c.restore();
  }
  view.parts = keep.length > 600 ? keep.slice(-600) : keep;
}
