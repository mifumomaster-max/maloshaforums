import type { CartoonVectorStroke } from '../cartoonStrokeEngine';
import type { AnatomyRig } from '../cartoonAnatomyEngine';

export type ComicPanelLayout = 'single' | 'two_cols' | 'three_strip' | 'four_grid';
export type BubbleKind = 'speech' | 'thought' | 'shout' | 'banner' | 'free_text';

export interface CartoonBubble {
  id: string;
  kind: BubbleKind;
  text: string;
  xPct: number;
  yPct: number;
  widthPct: number;
  fontSize: number;
  tailSide: 'left' | 'right';
  textColor?: string;
  bgColor?: string;
}

export interface AnimationFrameData {
  id: string;
  strokes: CartoonVectorStroke[];
  bubbles: CartoonBubble[];
  rig: AnatomyRig | null;
  extraRigs?: AnatomyRig[];
}

function drawWrappedBubbleText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  lineHeight: number
) {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const test = `${current} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  const totalHeight = lines.length * lineHeight;
  let y = cy - totalHeight / 2 + lineHeight * 0.72;
  for (const line of lines) {
    ctx.fillText(line, cx, y);
    y += lineHeight;
  }
}

export function renderSpeedLinesAura(ctx: CanvasRenderingContext2D, w: number, h: number, darkBg = false): void {
  ctx.save();
  const cx = w * 0.5;
  const cy = h * 0.5;
  const rOuter = Math.hypot(w, h) * 0.56;
  const rInner = Math.min(w, h) * 0.34;
  ctx.strokeStyle = darkBg ? 'rgba(248, 250, 252, 0.25)' : 'rgba(15, 23, 42, 0.16)';
  for (let i = 0; i < 48; i += 1) {
    const ang = (i / 48) * Math.PI * 2;
    const innerOffset = rInner + ((i * 37) % 45);
    ctx.lineWidth = i % 3 === 0 ? 4.2 : 2.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * innerOffset, cy + Math.sin(ang) * innerOffset);
    ctx.lineTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderPanelLayoutOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  panelLayout: ComicPanelLayout,
  darkBg = false
): void {
  if (panelLayout === 'single') return;
  ctx.save();
  const borderW = Math.max(5, Math.round(w * 0.005));
  const margin = Math.round(w * 0.028);
  const gutter = Math.round(w * 0.022);
  ctx.strokeStyle = darkBg ? '#F8FAFC' : '#0F172A';
  ctx.lineWidth = borderW;
  if (panelLayout === 'two_cols') {
    const pw = (w - margin * 2 - gutter) / 2;
    const ph = h - margin * 2;
    ctx.strokeRect(margin, margin, pw, ph);
    ctx.strokeRect(margin + pw + gutter, margin, pw, ph);
  } else if (panelLayout === 'three_strip') {
    const pw = (w - margin * 2 - gutter * 2) / 3;
    const ph = h - margin * 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.strokeRect(margin + i * (pw + gutter), margin, pw, ph);
    }
  } else if (panelLayout === 'four_grid') {
    const pw = (w - margin * 2 - gutter) / 2;
    const ph = (h - margin * 2 - gutter) / 2;
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 2; c += 1) {
        ctx.strokeRect(margin + c * (pw + gutter), margin + r * (ph + gutter), pw, ph);
      }
    }
  }
  ctx.restore();
}

export function renderSpeechBubble(
  ctx: CanvasRenderingContext2D,
  b: CartoonBubble,
  w: number,
  h: number,
  selected: boolean
): void {
  ctx.save();
  const bx = (b.xPct / 100) * w;
  const by = (b.yPct / 100) * h;
  const bw = Math.max(140, (b.widthPct / 100) * w);
  const fontPx = Math.max(18, Math.round(b.fontSize * (w / 1100)));
  const lineH = fontPx * 1.24;
  ctx.font = `800 ${fontPx}px "Plus Jakarta Sans", sans-serif`;

  const words = (b.text || ' ').split(/\s+/).filter(Boolean);
  const estLines = Math.max(
    1,
    Math.ceil((words.join(' ').length * fontPx * 0.56) / Math.max(80, bw - 34))
  );
  const bh = Math.max(fontPx * 2.2, estLines * lineH + 34);
  const left = bx - bw / 2;
  const top = by - bh / 2;
  const bg = b.bgColor || '#FFFFFF';
  const fg = b.textColor || '#0F172A';

  if (b.kind === 'speech') {
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(left, top, bw, bh, 22);
    ctx.fill();
    ctx.stroke();

    const tx = b.tailSide === 'left' ? left + bw * 0.25 : left + bw * 0.75;
    const tipX = b.tailSide === 'left' ? tx - 22 : tx + 22;
    ctx.beginPath();
    ctx.moveTo(tx - 12, top + bh - 2);
    ctx.lineTo(tipX, top + bh + 28);
    ctx.lineTo(tx + 14, top + bh - 2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tx - 12, top + bh);
    ctx.lineTo(tipX, top + bh + 28);
    ctx.lineTo(tx + 14, top + bh);
    ctx.stroke();
  } else if (b.kind === 'thought') {
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(bx, by, bw / 2, bh / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const dotX = b.tailSide === 'left' ? bx - bw * 0.24 : bx + bw * 0.24;
    ctx.beginPath();
    ctx.arc(dotX, by + bh / 2 + 13, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(dotX + (b.tailSide === 'left' ? -10 : 10), by + bh / 2 + 28, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (b.kind === 'shout') {
    ctx.fillStyle = b.bgColor || '#FEF08A';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3.5;
    const spikes = 14;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i += 1) {
      const ang = (i / (spikes * 2)) * Math.PI * 2;
      const rScale = i % 2 === 0 ? 1.12 : 0.86;
      const px = bx + Math.cos(ang) * (bw / 2) * rScale;
      const py = by + Math.sin(ang) * (bh / 2) * rScale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (b.kind === 'banner') {
    ctx.fillStyle = b.bgColor || '#0E2640';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(left, top, bw, bh, 10);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = b.kind === 'banner' && !b.textColor ? '#FFFFFF' : fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawWrappedBubbleText(ctx, b.text, bx, by, bw - 26, lineH);

  if (selected) {
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(left - 6, top - 6, bw + 12, bh + 12);
  }
  ctx.restore();
}
