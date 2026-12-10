import { shortName } from '@/lib/format';
/**
 * The shareable khatm card: a 1080×1350 portrait image (fits WhatsApp, Instagram and
 * Status), drawn on a canvas in the browser in the app's own look: the dark band, the gold
 * medal, all thirty juz filled, and who read them.
 */

const W = 1080, H = 1350;
const GOLD = { hi: '#f8e9b0', mid: '#dcb04a', lo: '#a9791d', deep: '#7a5512' };
// The eight-point star of the app's medals, on a 40×40 grid.
const STAR = [20, 1, 25.56, 6.56, 33.44, 6.56, 33.44, 14.44, 39, 20, 33.44, 25.56, 33.44, 33.44, 25.56, 33.44, 20, 39, 14.44, 33.44, 6.56, 33.44, 6.56, 25.56, 1, 20, 6.56, 14.44, 6.56, 6.56, 14.44, 6.56];
const INNER = [20, 3.8, 24.74, 8.54, 31.46, 8.54, 31.46, 15.26, 36.2, 20, 31.46, 24.74, 31.46, 31.46, 24.74, 31.46, 20, 36.2, 15.26, 31.46, 8.54, 31.46, 8.54, 24.74, 3.8, 20, 8.54, 15.26, 8.54, 8.54, 15.26, 8.54];

export type KhatmCard = { circleName: string; readers: string[]; date: string };

/** The font stack the page renders headings in (next/font gives it a generated name). */
function displayFont() {
  const probe = document.createElement('span');
  probe.className = 'font-display';
  probe.style.position = 'absolute';
  probe.style.visibility = 'hidden';
  document.body.appendChild(probe);
  const family = getComputedStyle(probe).fontFamily;
  probe.remove();
  return family || 'system-ui, sans-serif';
}

function starPath(ctx: CanvasRenderingContext2D, pts: number[], cx: number, cy: number, size: number) {
  const k = size / 40;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    const x = cx + (pts[i] - 20) * k, y = cy + (pts[i + 1] - 20) * k;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, lines = 2) {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= max || !line) line = next;
    else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  if (out.length > lines) {
    const kept = out.slice(0, lines);
    let last = kept[lines - 1];
    while (ctx.measureText(`${last}…`).width > max && last.length) last = last.slice(0, -1);
    kept[lines - 1] = `${last.trimEnd()}…`;
    return kept;
  }
  return out;
}

function readBy(names: string[]) {
  const first = names.map((n) => shortName(n));
  if (first.length === 0) return '';
  if (first.length <= 2) return `Read by ${first.join(' and ')}`;
  if (first.length === 3) return `Read by ${first[0]}, ${first[1]} and ${first[2]}`;
  return `Read by ${first.slice(0, 2).join(', ')} and ${first.length - 2} others`;
}

export async function drawKhatmCard({ circleName, readers, date }: KhatmCard): Promise<Blob> {
  const font = displayFont();
  await Promise.all([600, 500].map((w) => document.fonts.load(`${w} 64px ${font}`).catch(() => [])));

  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const set = (weight: number, size: number, color: string, spacing = 0) => {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.letterSpacing = `${spacing}px`;
  };
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Background: the app's dark band, lit softly from above.
  ctx.fillStyle = '#141414';
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 140, 40, W / 2, 140, 820);
  glow.addColorStop(0, 'rgba(255,255,255,0.10)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Three pointed arches, faint, behind everything.
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 3;
  for (const [cx, w, h] of [[170, 220, 560], [W / 2, 300, 720], [W - 170, 220, 560]] as const) {
    const base = H + 10;
    for (const inset of [0, 26]) {
      const half = w / 2 - inset, top = base - h + inset * 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - half, base);
      ctx.lineTo(cx - half, top + half * 0.9);
      ctx.quadraticCurveTo(cx - half, top + half * 0.15, cx, top);
      ctx.quadraticCurveTo(cx + half, top + half * 0.15, cx + half, top + half * 0.9);
      ctx.lineTo(cx + half, base);
      ctx.stroke();
    }
  }

  // The gold medal.
  const mx = W / 2, my = 250, ms = 270;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16;
  const rim = ctx.createLinearGradient(mx - ms / 2, my - ms / 2, mx + ms / 2, my + ms / 2);
  rim.addColorStop(0, GOLD.hi); rim.addColorStop(0.45, GOLD.lo); rim.addColorStop(0.7, GOLD.mid); rim.addColorStop(1, GOLD.deep);
  starPath(ctx, STAR, mx, my, ms);
  ctx.fillStyle = rim; ctx.fill();
  ctx.restore();
  ctx.lineJoin = 'round';
  starPath(ctx, STAR, mx, my, ms);
  ctx.strokeStyle = rim; ctx.lineWidth = ms / 20; ctx.stroke();
  starPath(ctx, INNER, mx, my, ms);
  ctx.fillStyle = '#141414'; ctx.fill();
  set(600, 92, '#ffffff', -3);
  ctx.fillText('30', mx, my + 22);
  set(600, 22, 'rgba(255,255,255,0.7)', 6);
  ctx.fillText('KHATM', mx + 3, my + 60);

  // Words.
  set(600, 112, '#ffffff', -3);
  ctx.fillText('Alhamdulillah', W / 2, 540);
  set(500, 38, 'rgba(255,255,255,0.68)', 0);
  ctx.fillText('We completed the Qur’an together', W / 2, 605);
  set(600, 44, GOLD.hi, -0.5);
  const nameLines = wrap(ctx, `“${circleName}”`, 860);
  nameLines.forEach((l, i) => ctx.fillText(l, W / 2, 690 + i * 54));

  // All thirty juz, filled.
  const tile = 58, gap = 10, cols = 6, rows = 5;
  const gw = cols * tile + (cols - 1) * gap;
  const gx = (W - gw) / 2, gy = 690 + nameLines.length * 54 + 30;
  for (let i = 0; i < 30; i++) {
    const x = gx + (i % cols) * (tile + gap), y = gy + Math.floor(i / cols) * (tile + gap);
    ctx.beginPath();
    ctx.roundRect(x, y, tile, tile, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.fill();
    set(600, 22, '#141414', -0.5);
    ctx.fillText(String(i + 1), x + tile / 2, y + tile / 2 + 8);
  }
  const gridBottom = gy + rows * tile + (rows - 1) * gap;

  // Who and when.
  set(500, 32, 'rgba(255,255,255,0.78)', 0);
  const by = wrap(ctx, readBy(readers), 900, 1)[0] ?? '';
  ctx.fillText(by, W / 2, gridBottom + 78);
  set(500, 28, 'rgba(255,255,255,0.5)', 0);
  ctx.fillText(date, W / 2, gridBottom + 124);

  // Wordmark.
  set(600, 30, 'rgba(255,255,255,0.85)', -0.5);
  const mark = 'ourkhatm';
  const mw = ctx.measureText(mark).width;
  const sx = W / 2 - mw / 2 - 18;
  starPath(ctx, STAR, sx, H - 70, 26);
  ctx.fillStyle = GOLD.mid; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(mark, W / 2 + 18, H - 60);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the image'))), 'image/png'));
}
