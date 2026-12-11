import type { StudioTextObject } from './studioTypes';

const registeredFonts = new Set<string>();

/** Register a user-uploaded .ttf/.otf/.woff/.woff2 font cleanly via browser FontFace API */
export async function registerCustomStudioFont(name: string, dataUrl: string): Promise<boolean> {
  if (typeof FontFace === 'undefined' || !name.trim() || !dataUrl) return false;
  const cleanName = name.replace(/["']/g, '').trim();
  if (registeredFonts.has(`${cleanName}::${dataUrl.slice(0, 64)}`)) return true;
  try {
    const face = new FontFace(cleanName, `url("${dataUrl}")`);
    await face.load();
    document.fonts.add(face);
    registeredFonts.add(`${cleanName}::${dataUrl.slice(0, 64)}`);
    return true;
  } catch {
    return false;
  }
}

export function buildTextFontString(t: StudioTextObject): string {
  const style = t.italic ? 'italic' : 'normal';
  const weight = t.fontWeight || 700;
  const family = t.fontFamily || 'Plus Jakarta Sans';
  return `${style} ${weight} ${Math.max(10, t.fontSize)}px "${family}", sans-serif`;
}

export function getTextObjectBounds(
  ctx: CanvasRenderingContext2D,
  t: StudioTextObject
): { x: number; y: number; w: number; h: number } {
  ctx.save();
  ctx.font = buildTextFontString(t);
  const lines = (t.text || ' ').split('\n');
  let maxW = Math.max(40, t.width || 80);
  for (const line of lines) {
    const measured = ctx.measureText(line).width + Math.max(0, line.length - 1) * (t.letterSpacing || 0);
    if (measured + 20 > maxW) maxW = measured + 20;
  }
  const lineH = Math.max(t.fontSize * (t.lineHeight || 1.2), 14);
  const totalH = Math.max(lineH + 16, lines.length * lineH + 16);
  ctx.restore();
  return {
    x: t.x - (t.align === 'center' ? maxW * 0.5 : t.align === 'right' ? maxW : 0),
    y: t.y - lineH * 0.85,
    w: maxW,
    h: totalH,
  };
}

function drawCharPass(
  ctx: CanvasRenderingContext2D,
  t: StudioTextObject,
  drawText: (strokeOnly: boolean, fillStyle: string | CanvasGradient) => void,
  cx: number,
  cy: number,
  w: number,
  h: number
) {
  let fillStyle: string | CanvasGradient = t.color;
  if (t.fillGradient) {
    const rad = ((t.fillGradient.angleDeg || 0) * Math.PI) / 180;
    const rx = Math.cos(rad) * w * 0.5;
    const ry = Math.sin(rad) * h * 0.5;
    const grad = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
    grad.addColorStop(0, t.fillGradient.from);
    grad.addColorStop(1, t.fillGradient.to);
    fillStyle = grad;
  }

  // 3D extruded depth pass
  if (t.extrudeDepth > 0) {
    const depth = Math.min(28, Math.round(t.extrudeDepth));
    ctx.save();
    for (let d = depth; d >= 1; d -= 1) {
      ctx.save();
      ctx.translate(d * 0.85, d * 0.85);
      drawText(false, t.extrudeColor || '#0F172A');
      ctx.restore();
    }
    ctx.restore();
  }

  // Drop shadow pass
  ctx.save();
  if (t.shadowBlur > 0 || t.shadowOffsetX !== 0 || t.shadowOffsetY !== 0) {
    ctx.shadowColor = t.shadowColor || 'rgba(15, 23, 42, 0.35)';
    ctx.shadowBlur = t.shadowBlur;
    ctx.shadowOffsetX = t.shadowOffsetX;
    ctx.shadowOffsetY = t.shadowOffsetY;
  }
  if (t.strokeWidth > 0) {
    drawText(true, fillStyle);
  }
  drawText(false, fillStyle);
  ctx.restore();
}

export function renderStudioTextObject(
  ctx: CanvasRenderingContext2D,
  t: StudioTextObject,
  selected = false
): void {
  const bounds = getTextObjectBounds(ctx, t);
  const cx = bounds.x + bounds.w * 0.5;
  const cy = bounds.y + bounds.h * 0.5;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, t.opacity ?? 1));
  ctx.translate(cx, cy);
  if (t.rotationDeg) ctx.rotate((t.rotationDeg * Math.PI) / 180);
  ctx.translate(-cx, -cy);

  if (t.backgroundBoxColor && t.backgroundBoxColor !== 'transparent') {
    ctx.fillStyle = t.backgroundBoxColor;
    ctx.beginPath();
    ctx.roundRect(bounds.x - 10, bounds.y - 6, bounds.w + 20, bounds.h + 12, 6);
    ctx.fill();
  }

  ctx.font = buildTextFontString(t);
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';

  const lines = (t.text || '').split('\n');
  const lineH = t.fontSize * (t.lineHeight || 1.2);

  if (t.pathMode !== 'straight') {
    const flatText = lines.join(' ');
    const chars = Array.from(flatText);
    const charWidths = chars.map((ch) => ctx.measureText(ch).width + (t.letterSpacing || 0));
    const totalW = Math.max(20, charWidths.reduce((a, b) => a + b, 0));

    const drawCurved = (strokeOnly: boolean, fillStyle: string | CanvasGradient) => {
      let cursor = -totalW * 0.5;
      for (let i = 0; i < chars.length; i += 1) {
        const ch = chars[i];
        const cw = charWidths[i];
        const mid = cursor + cw * 0.5;
        const norm = totalW > 0 ? mid / (totalW * 0.5) : 0; // -1..1
        ctx.save();
        if (t.pathMode === 'arc_up' || t.pathMode === 'arc_down') {
          const sign = t.pathMode === 'arc_up' ? -1 : 1;
          const archH = ((Math.abs(t.curveStrength) || 40) / 100) * Math.max(40, totalW * 0.35);
          const yOff = sign * (1 - norm * norm) * archH;
          const slope = sign * (-2 * norm * archH) / Math.max(30, totalW * 0.5);
          ctx.translate(t.x + mid, t.y + yOff);
          ctx.rotate(Math.atan(slope));
        } else if (t.pathMode === 'wave') {
          const amp = ((t.curveStrength || 35) / 100) * Math.max(22, t.fontSize * 0.85);
          const phase = norm * Math.PI * 1.4;
          ctx.translate(t.x + mid, t.y + Math.sin(phase) * amp);
          ctx.rotate(Math.cos(phase) * 0.28);
        } else if (t.pathMode === 'circle') {
          const rad = Math.max(60, totalW / (Math.PI * 1.5));
          const ang = -Math.PI * 0.5 + (mid / Math.max(40, rad));
          ctx.translate(t.x + Math.cos(ang) * rad, t.y + rad + Math.sin(ang) * rad);
          ctx.rotate(ang + Math.PI * 0.5);
        }
        ctx.textAlign = 'center';
        if (strokeOnly) {
          ctx.strokeStyle = t.strokeColor;
          ctx.lineWidth = t.strokeWidth * 2;
          ctx.strokeText(ch, 0, 0);
        } else {
          ctx.fillStyle = fillStyle;
          ctx.fillText(ch, 0, 0);
        }
        ctx.restore();
        cursor += cw;
      }
    };
    drawCharPass(ctx, t, drawCurved, cx, cy, bounds.w, bounds.h);
  } else {
    const drawStraight = (strokeOnly: boolean, fillStyle: string | CanvasGradient) => {
      lines.forEach((line, li) => {
        const ly = t.y + li * lineH;
        const chars = Array.from(line);
        if ((t.letterSpacing || 0) === 0) {
          ctx.textAlign = t.align;
          if (strokeOnly) {
            ctx.strokeStyle = t.strokeColor;
            ctx.lineWidth = t.strokeWidth * 2;
            ctx.strokeText(line, t.x, ly);
          } else {
            ctx.fillStyle = fillStyle;
            ctx.fillText(line, t.x, ly);
          }
        } else {
          const widths = chars.map((c) => ctx.measureText(c).width + t.letterSpacing);
          const lineW = widths.reduce((a, b) => a + b, 0) - t.letterSpacing;
          let xCursor =
            t.align === 'center' ? t.x - lineW * 0.5 : t.align === 'right' ? t.x - lineW : t.x;
          ctx.textAlign = 'left';
          for (let i = 0; i < chars.length; i += 1) {
            if (strokeOnly) {
              ctx.strokeStyle = t.strokeColor;
              ctx.lineWidth = t.strokeWidth * 2;
              ctx.strokeText(chars[i], xCursor, ly);
            } else {
              ctx.fillStyle = fillStyle;
              ctx.fillText(chars[i], xCursor, ly);
            }
            xCursor += widths[i];
          }
        }
      });
    };
    drawCharPass(ctx, t, drawStraight, cx, cy, bounds.w, bounds.h);
  }

  if (selected) {
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(bounds.x - 10, bounds.y - 6, bounds.w + 20, bounds.h + 12);
    ctx.setLineDash([]);
  }

  ctx.restore();
}

export function hitTestStudioTextObject(
  ctx: CanvasRenderingContext2D,
  t: StudioTextObject,
  px: number,
  py: number
): boolean {
  const b = getTextObjectBounds(ctx, t);
  return px >= b.x - 14 && px <= b.x + b.w + 14 && py >= b.y - 14 && py <= b.y + b.h + 14;
}

export function textObjectToSvg(t: StudioTextObject): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const anchor = t.align === 'center' ? 'middle' : t.align === 'right' ? 'end' : 'start';
  const stroke = t.strokeWidth > 0 ? ` stroke="${t.strokeColor}" stroke-width="${t.strokeWidth}" paint-order="stroke"` : '';
  const rot = t.rotationDeg ? ` transform="rotate(${t.rotationDeg} ${t.x} ${t.y})"` : '';
  const lines = (t.text || '').split('\n');
  const lineH = t.fontSize * (t.lineHeight || 1.2);
  return lines
    .map(
      (ln, i) =>
        `<text x="${t.x}" y="${(t.y + i * lineH).toFixed(1)}" font-family="${t.fontFamily}, sans-serif" font-size="${t.fontSize}" font-weight="${t.fontWeight}" font-style="${t.italic ? 'italic' : 'normal'}" letter-spacing="${t.letterSpacing || 0}" text-anchor="${anchor}" fill="${t.color}" opacity="${t.opacity ?? 1}"${stroke}${rot}>${esc(ln)}</text>`
    )
    .join('\n');
}
