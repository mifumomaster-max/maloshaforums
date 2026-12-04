import QRCode from 'qrcode';
import {
  DocumentStudioConfig,
  FontStyleId,
  HeadlineAlign,
  HeadlineSize,
  LetterEmblemStyle,
  MediaFitMode,
  SocialIconStyle,
  SocialPlatformKey,
} from './posterStudioTemplates';

export function drawScannableQrCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  fgColor = '#0F172A',
  bgColor = '#FFFFFF'
) {
  const payload = (text || 'https://maloshaforums.web.app').trim();
  ctx.save();
  ctx.fillStyle = bgColor;
  ctx.fillRect(x, y, size, size);

  try {
    const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const quiet = 1;
    const cell = size / (count + quiet * 2);
    ctx.fillStyle = fgColor;
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.modules.get(r, c)) {
          ctx.fillRect(
            x + (c + quiet) * cell,
            y + (r + quiet) * cell,
            Math.ceil(cell * 1.02),
            Math.ceil(cell * 1.02)
          );
        }
      }
    }
  } catch {
    // Deterministic crisp fallback pattern if value exceeds byte cap
    const grid = 21;
    const cell = size / grid;
    ctx.fillStyle = fgColor;
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        if ((r < 7 && c < 7) || (r < 7 && c >= grid - 7) || (r >= grid - 7 && c < 7)) {
          const innerR = r % (grid - 7);
          const innerC = c % (grid - 7);
          const onEdge = innerR === 0 || innerR === 6 || innerC === 0 || innerC === 6;
          const center = innerR >= 2 && innerR <= 4 && innerC >= 2 && innerC <= 4;
          if (onEdge || center) ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
        } else if ((r * 13 + c * 7) % 3 === 0) {
          ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
        }
      }
    }
  }

  ctx.restore();
}

export function drawVectorEmblem(
  ctx: CanvasRenderingContext2D,
  style: LetterEmblemStyle,
  customEmblemImg: HTMLImageElement | null,
  cx: number,
  cy: number,
  diameter: number,
  accentColor: string,
  goldColor = '#D97706'
) {
  if (style === 'none') return;
  const r = diameter / 2;

  if (customEmblemImg && (style === 'custom' || customEmblemImg.naturalWidth > 0)) {
    ctx.save();
    if (style === 'malosha_crest' || style === 'academic_seal') {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ECEEF2';
      ctx.fill();
      ctx.clip();
      const pad = diameter * 0.08;
      const side = diameter - pad * 2;
      const ratio = customEmblemImg.naturalWidth / Math.max(1, customEmblemImg.naturalHeight);
      let dw = side;
      let dh = side;
      if (ratio > 1) dh = side / ratio;
      else dw = side * ratio;
      ctx.drawImage(customEmblemImg, cx - dw / 2, cy - dh / 2, dw, dh);
    } else {
      const ratio = customEmblemImg.naturalWidth / Math.max(1, customEmblemImg.naturalHeight);
      let dw = diameter;
      let dh = diameter;
      if (ratio > 1) dh = diameter / ratio;
      else dw = diameter * ratio;
      ctx.drawImage(customEmblemImg, cx - dw / 2, cy - dh / 2, dw, dh);
    }
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(cx, cy);

  if (style === 'malosha_crest') {
    // Crisp circular medallion matching Family/Institutional Seal aesthetic
    ctx.fillStyle = '#E5E7EB';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Upward golden chevron/arch ribbon
    const ribbonGrad = ctx.createLinearGradient(-r * 0.3, r * 0.25, r * 0.35, -r * 0.45);
    ribbonGrad.addColorStop(0, '#D97706');
    ribbonGrad.addColorStop(1, '#F59E0B');
    ctx.fillStyle = ribbonGrad;
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, r * 0.18);
    ctx.quadraticCurveTo(0, r * 0.12, r * 0.22, -r * 0.46);
    ctx.lineTo(r * 0.34, -r * 0.4);
    ctx.quadraticCurveTo(r * 0.16, r * 0.24, -r * 0.3, r * 0.32);
    ctx.closePath();
    ctx.fill();

    // Academic graduation mortarboard + silhouette shield
    ctx.fillStyle = accentColor || '#0F172A';
    ctx.beginPath();
    ctx.moveTo(-r * 0.44, -r * 0.08);
    ctx.lineTo(-r * 0.12, -r * 0.22);
    ctx.lineTo(r * 0.16, -r * 0.08);
    ctx.lineTo(-r * 0.12, r * 0.06);
    ctx.closePath();
    ctx.fill();

    ctx.fillRect(-r * 0.26, r * 0.06, r * 0.3, r * 0.18);

    // Pedestal base / wheels of commerce & family growth
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(-r * 0.38, r * 0.2);
    ctx.lineTo(r * 0.26, r * 0.2);
    ctx.lineTo(r * 0.18, r * 0.44);
    ctx.lineTo(-r * 0.3, r * 0.44);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.arc(-r * 0.2, r * 0.56, r * 0.09, 0, Math.PI * 2);
    ctx.arc(r * 0.12, r * 0.56, r * 0.09, 0, Math.PI * 2);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = Math.max(2, r * 0.06);
    ctx.stroke();

    // Crown dots atop the crest
    ctx.fillStyle = '#D97706';
    for (const dx of [-r * 0.14, 0, r * 0.14]) {
      ctx.beginPath();
      ctx.arc(r * 0.24 + dx * 0.45, -r * 0.56 - (dx === 0 ? r * 0.04 : 0), r * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'state_arms') {
    // Dignified official heraldic coat-of-arms (scalable vector crest)
    // Laurel / tusk supporters
    ctx.strokeStyle = '#CA8A04';
    ctx.lineWidth = Math.max(2.5, r * 0.1);
    ctx.beginPath();
    ctx.arc(-r * 0.12, r * 0.08, r * 0.72, Math.PI * 0.72, Math.PI * 1.38);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.12, r * 0.08, r * 0.72, -Math.PI * 0.38, Math.PI * 0.28);
    ctx.stroke();

    // Ceremonial flanking supporters
    ctx.fillStyle = '#15803D';
    ctx.beginPath();
    ctx.ellipse(-r * 0.54, -r * 0.02, r * 0.14, r * 0.42, 0.14, 0, Math.PI * 2);
    ctx.ellipse(r * 0.54, -r * 0.02, r * 0.14, r * 0.42, -0.14, 0, Math.PI * 2);
    ctx.fill();

    // Golden torch spire top
    ctx.fillStyle = goldColor;
    ctx.fillRect(-r * 0.04, -r * 0.78, r * 0.08, r * 0.34);
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(0, -r * 0.82, r * 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Central Shield
    ctx.beginPath();
    ctx.moveTo(-r * 0.38, -r * 0.48);
    ctx.lineTo(r * 0.38, -r * 0.48);
    ctx.lineTo(r * 0.34, r * 0.18);
    ctx.quadraticCurveTo(0, r * 0.58, 0, r * 0.58);
    ctx.quadraticCurveTo(0, r * 0.58, -r * 0.34, r * 0.18);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.save();
    ctx.clip();

    // Shield bands
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-r * 0.4, -r * 0.48, r * 0.8, r * 0.24);
    ctx.fillStyle = '#15803D';
    ctx.fillRect(-r * 0.4, -r * 0.24, r * 0.8, r * 0.26);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-r * 0.4, r * 0.02, r * 0.8, r * 0.22);
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(-r * 0.4, r * 0.24, r * 0.8, r * 0.38);
    ctx.restore();

    ctx.strokeStyle = '#CA8A04';
    ctx.lineWidth = Math.max(2, r * 0.07);
    ctx.stroke();

    // Lower scroll banner
    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = Math.max(1.4, r * 0.04);
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, r * 0.62, r * 1.24, r * 0.22, 4);
    ctx.fill();
    ctx.stroke();
  } else if (style === 'academic_seal') {
    ctx.strokeStyle = accentColor || '#0A3678';
    ctx.lineWidth = Math.max(2.4, r * 0.08);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = Math.max(1.2, r * 0.04);
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Open book icon center
    ctx.fillStyle = accentColor || '#0A3678';
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.14);
    ctx.quadraticCurveTo(-r * 0.2, -r * 0.24, 0, -r * 0.1);
    ctx.quadraticCurveTo(r * 0.2, -r * 0.24, r * 0.42, -r * 0.14);
    ctx.lineTo(r * 0.42, r * 0.26);
    ctx.quadraticCurveTo(r * 0.2, r * 0.18, 0, r * 0.3);
    ctx.quadraticCurveTo(-r * 0.2, r * 0.18, -r * 0.42, r * 0.26);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

export function drawDocumentWatermark(
  ctx: CanvasRenderingContext2D,
  doc: DocumentStudioConfig,
  customEmblemImg: HTMLImageElement | null,
  W: number,
  H: number,
  sansFont: string,
  isDarkBg: boolean
) {
  if (doc.watermarkMode === 'none') return;
  const alpha = Math.max(0.03, Math.min(0.45, doc.watermarkOpacityPct / 100));
  const inkRgb = isDarkBg ? '255, 255, 255' : '15, 23, 42';
  const cleanText = (doc.watermarkText || 'MALOSHA FORUMS').trim().toUpperCase();

  ctx.save();
  if (doc.watermarkMode === 'center_emblem') {
    ctx.globalAlpha = alpha;
    if (doc.emblemStyle !== 'none' || customEmblemImg) {
      drawVectorEmblem(
        ctx,
        doc.emblemStyle === 'none' ? 'malosha_crest' : doc.emblemStyle,
        customEmblemImg,
        W / 2,
        H * 0.54,
        Math.min(W, H) * 0.34,
        doc.accentColor
      );
    } else if (cleanText) {
      ctx.translate(W / 2, H * 0.54);
      ctx.rotate((doc.watermarkAngleDeg * Math.PI) / 180);
      ctx.fillStyle = `rgb(${inkRgb})`;
      ctx.font = `800 ${Math.round(W * 0.065)}px ${sansFont}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cleanText, 0, 0, W * 0.85);
    }
  } else if (doc.watermarkMode === 'diagonal_repeat' && cleanText) {
    ctx.fillStyle = `rgba(${inkRgb}, ${alpha.toFixed(3)})`;
    ctx.font = `800 ${Math.round(W * 0.036)}px ${sansFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const rad = (doc.watermarkAngleDeg * Math.PI) / 180;
    const stepX = Math.round(W * 0.44);
    const stepY = Math.round(H * 0.22);
    for (let y = -H * 0.2; y <= H * 1.2; y += stepY) {
      for (let x = -W * 0.2; x <= W * 1.2; x += stepX) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rad);
        ctx.fillText(cleanText, 0, 0);
        ctx.restore();
      }
    }
  } else if (doc.watermarkMode === 'corner_subtle' && cleanText) {
    ctx.fillStyle = `rgba(${inkRgb}, ${Math.min(0.45, alpha * 1.6).toFixed(3)})`;
    ctx.font = `800 16px ${sansFont}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(cleanText, W - 38, H - 30);
  }
  ctx.restore();
}

function drawInkSignature(
  ctx: CanvasRenderingContext2D,
  sigText: string,
  sigColor: string,
  customSigImg: HTMLImageElement | null,
  x: number,
  y: number,
  maxW: number,
  maxH: number
) {
  if (customSigImg && customSigImg.naturalWidth > 0) {
    const ratio = customSigImg.naturalWidth / Math.max(1, customSigImg.naturalHeight);
    let dw = Math.min(maxW, maxH * ratio);
    let dh = dw / ratio;
    if (dh > maxH) {
      dh = maxH;
      dw = dh * ratio;
    }
    ctx.save();
    ctx.drawImage(customSigImg, x, y + (maxH - dh) / 2, dw, dh);
    ctx.restore();
    return;
  }

  const label = sigText.trim();
  if (!label) return;

  ctx.save();
  ctx.fillStyle = sigColor || '#1D4ED8';
  ctx.strokeStyle = sigColor || '#1D4ED8';
  let size = Math.round(maxH * 0.78);
  ctx.font = `italic 700 ${size}px "Caveat", "Brush Script MT", cursive`;
  while (ctx.measureText(label).width > maxW && size > 24) {
    size -= 2;
    ctx.font = `italic 700 ${size}px "Caveat", "Brush Script MT", cursive`;
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + maxH * 0.45, maxW);

  // Confident pen-ink underline flourish under signature
  const sigW = Math.min(maxW, ctx.measureText(label).width);
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 2, y + maxH * 0.8);
  ctx.quadraticCurveTo(x + sigW * 0.45, y + maxH * 0.72, x + sigW * 0.96, y + maxH * 0.82);
  ctx.stroke();
  ctx.restore();
}

function drawJustifiedOrAlignedLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  leftX: number,
  maxW: number,
  y: number,
  align: HeadlineAlign,
  isLastInParagraph: boolean
) {
  const words = line.trim().split(/\s+/);
  if (align === 'justify' && !isLastInParagraph && words.length >= 2) {
    const widths = words.map((w) => ctx.measureText(w).width);
    const totalWordsW = widths.reduce((a, b) => a + b, 0);
    const space = Math.min(maxW * 0.16, Math.max(4, (maxW - totalWordsW) / (words.length - 1)));
    let cx = leftX;
    ctx.textAlign = 'left';
    for (let i = 0; i < words.length; i++) {
      ctx.fillText(words[i], cx, y);
      cx += widths[i] + space;
    }
    return;
  }

  if (align === 'center') {
    ctx.textAlign = 'center';
    ctx.fillText(line, leftX + maxW / 2, y, maxW);
  } else if (align === 'right') {
    ctx.textAlign = 'right';
    ctx.fillText(line, leftX + maxW, y, maxW);
  } else {
    ctx.textAlign = 'left';
    ctx.fillText(line, leftX, y, maxW);
  }
}

export interface CustomDocRenderArgs {
  ctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  doc: DocumentStudioConfig;
  fontStyle: FontStyleId;
  headlineAlign: HeadlineAlign;
  headlineSize: HeadlineSize;
  headline: string;
  subheadline: string;
  bylineText: string;
  channelLabel: string;
  dateStamp: string;
  locationTag: string;
  footerLink: string;
  enabledSocials: SocialPlatformKey[];
  socialIconStyle: SocialIconStyle;
  activeMedia: HTMLImageElement | HTMLVideoElement | null;
  mediaFilterCss: string;
  mediaFitMode: MediaFitMode;
  mediaFlipX: boolean;
  mediaVignette: number;
  photoZoom: number;
  photoOffsetX: number;
  photoOffsetY: number;
  customEmblemImg: HTMLImageElement | null;
  customSigImg: HTMLImageElement | null;
  showWatermarkMark: boolean;
  showOuterBorder: boolean;
  outerBorderColor: string;
  outerBorderWidth: number;
  isLightHex: (hex: string) => boolean;
  wrapCanvasText: (ctx: CanvasRenderingContext2D, text: string, maxW: number) => string[];
  drawCoverImageInRect: (
    ctx: CanvasRenderingContext2D,
    media: HTMLImageElement | HTMLVideoElement,
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    zoom?: number,
    offsetXPct?: number,
    offsetYPct?: number,
    canvasFilter?: string,
    fitMode?: MediaFitMode,
    flipX?: boolean,
    solidFillColor?: string
  ) => void;
  drawSocialGlyph: (
    ctx: CanvasRenderingContext2D,
    platform: SocialPlatformKey,
    cx: number,
    cy: number,
    size: number
  ) => void;
  drawWhiteCircleSocialGlyph: (
    ctx: CanvasRenderingContext2D,
    platform: SocialPlatformKey,
    cx: number,
    cy: number,
    size: number,
    glyphColor?: string
  ) => void;
}

function getFontFamilyFromId(id: FontStyleId): { family: string; weight: string } {
  switch (id) {
    case 'montserrat':
      return { family: '"Montserrat", system-ui, sans-serif', weight: '800' };
    case 'oswald':
      return { family: '"Oswald", system-ui, sans-serif', weight: '700' };
    case 'bebas':
      return { family: '"Bebas Neue", system-ui, sans-serif', weight: '400' };
    case 'anton':
      return { family: '"Anton", system-ui, sans-serif', weight: '400' };
    case 'space':
      return { family: '"Space Grotesk", system-ui, sans-serif', weight: '700' };
    case 'serif':
      return { family: '"Fraunces", Georgia, serif', weight: '700' };
    case 'playfair':
      return { family: '"Playfair Display", Georgia, serif', weight: '700' };
    case 'merriweather':
      return { family: '"Merriweather", Georgia, serif', weight: '700' };
    case 'cormorant':
      return { family: '"Cormorant Garamond", Georgia, serif', weight: '700' };
    case 'lora':
      return { family: '"Lora", Georgia, serif', weight: '600' };
    case 'caveat':
      return { family: '"Caveat", cursive', weight: '700' };
    default:
      return { family: '"Plus Jakarta Sans", system-ui, sans-serif', weight: '700' };
  }
}

function wrapParagraphPreservingBlocks(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  wrapCanvasText: (ctx: CanvasRenderingContext2D, text: string, maxW: number) => string[]
): { line: string; isLastInPara: boolean }[] {
  const blocks = text.split('\n');
  const out: { line: string; isLastInPara: boolean }[] = [];
  for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
    const raw = blocks[bIdx].trim();
    if (!raw) {
      if (out.length > 0 && out[out.length - 1].line !== '') {
        out.push({ line: '', isLastInPara: true });
      }
      continue;
    }
    const wrapped = wrapCanvasText(ctx, raw, maxWidth);
    for (let i = 0; i < wrapped.length; i++) {
      out.push({ line: wrapped[i], isLastInPara: i === wrapped.length - 1 });
    }
  }
  return out;
}

export function renderQuoteEditorialPoster(args: CustomDocRenderArgs): {
  stageTop: number;
  stageBottom: number;
} {
  const {
    ctx,
    W,
    H,
    doc,
    fontStyle,
    headlineAlign,
    headlineSize,
    headline,
    subheadline,
    bylineText,
    channelLabel,
    activeMedia,
    mediaFilterCss,
    mediaFitMode,
    mediaFlipX,
    mediaVignette,
    photoZoom,
    photoOffsetX,
    photoOffsetY,
    customEmblemImg,
    showWatermarkMark,
    showOuterBorder,
    outerBorderColor,
    outerBorderWidth,
    isLightHex,
    wrapCanvasText,
    drawCoverImageInRect,
  } = args;

  const isDarkPaper = !isLightHex(doc.paperBg || '#DFD5C8');
  const sansFont = '"Plus Jakarta Sans", system-ui, sans-serif';
  const fontCfg = getFontFamilyFromId(fontStyle);

  // 1. Clean warm academic editorial paper canvas + subtle grain gradient depth
  const paperGrad = ctx.createLinearGradient(0, 0, W, H);
  paperGrad.addColorStop(0, doc.paperBg || '#DFD5C8');
  paperGrad.addColorStop(1, doc.paperBg || '#DFD5C8');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, W, H);

  // Soft vignette glow for editorial depth
  const glow = ctx.createRadialGradient(W * 0.3, H * 0.45, 20, W * 0.5, H * 0.5, W * 0.9);
  glow.addColorStop(0, isDarkPaper ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.28)');
  glow.addColorStop(1, isDarkPaper ? 'rgba(0,0,0,0.16)' : 'rgba(0,0,0,0.03)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  if (showWatermarkMark && doc.watermarkMode !== 'none') {
    drawDocumentWatermark(ctx, doc, customEmblemImg, W, H, sansFont, isDarkPaper);
  }

  const padX = Math.round(W * 0.064);
  const topY = Math.round(H * 0.095);

  // 2. Top Editorial Masthead (Left) + Crisp Horizontal Accent Rule (Right)
  const masthead = (doc.headerLine1.trim() || channelLabel.trim() || 'MALOSHA PRESS').toUpperCase();
  ctx.save();
  ctx.font = `800 ${Math.round(W * 0.034)}px ${sansFont}`;
  ctx.fillStyle = doc.accentColor || '#0A254E';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const mastheadW = ctx.measureText(masthead).width;
  ctx.fillText(masthead, padX, topY, W * 0.42);

  // Horizontal editorial bar extending from center to right edge
  const barStartX = Math.max(padX + mastheadW + 28, Math.round(W * 0.485));
  const barH = Math.max(8, Math.round(H * 0.01));
  if (W - barStartX > 40) {
    ctx.fillStyle = doc.accentColor || '#0A254E';
    ctx.fillRect(barStartX, topY - barH / 2, W - barStartX, barH);
  }
  ctx.restore();

  // Optional small emblem on far top right if selected
  if (doc.emblemStyle !== 'none' || customEmblemImg) {
    drawVectorEmblem(
      ctx,
      doc.emblemStyle === 'none' ? 'malosha_crest' : doc.emblemStyle,
      customEmblemImg,
      W - padX - 24,
      topY - 34,
      44,
      doc.accentColor
    );
  }

  // 3. Asymmetric Split Stage: Left Architectural Portrait Card + Right Quote Prose
  const contentTop = topY + Math.round(H * 0.045);
  const contentBottom = H - Math.round(H * 0.072);
  const contentH = contentBottom - contentTop;

  const photoX = padX;
  const photoY = contentTop + Math.round(H * 0.012);
  const photoW = Math.round(W * 0.42);
  const photoH = Math.max(260, contentBottom - photoY);

  // Draw portrait architectural container (default: bottom-right large smooth curve matching reference)
  const drawMaskedPortraitContainer = () => {
    ctx.beginPath();
    if (doc.quoteShape === 'circle') {
      const side = Math.min(photoW, photoH);
      ctx.arc(photoX + photoW / 2, photoY + side / 2 + (photoH - side) * 0.25, side / 2, 0, Math.PI * 2);
    } else if (doc.quoteShape === 'rounded_all') {
      ctx.roundRect(photoX, photoY, photoW, photoH, 28);
    } else if (doc.quoteShape === 'square') {
      ctx.rect(photoX, photoY, photoW, photoH);
    } else {
      // 'arch_br' — Crisp square top-left, top-right, bottom-left; large rounded architectural bottom-right corner
      const brRadius = Math.round(photoW * 0.46);
      ctx.moveTo(photoX, photoY);
      ctx.lineTo(photoX + photoW, photoY);
      ctx.lineTo(photoX + photoW, photoY + photoH - brRadius);
      ctx.quadraticCurveTo(photoX + photoW, photoY + photoH, photoX + photoW - brRadius, photoY + photoH);
      ctx.lineTo(photoX, photoY + photoH);
      ctx.closePath();
    }
  };

  ctx.save();
  ctx.shadowColor = isDarkPaper ? 'rgba(0,0,0,0.48)' : 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = isDarkPaper ? '#1E293B' : '#EAE3D9';
  drawMaskedPortraitContainer();
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawMaskedPortraitContainer();
  ctx.clip();
  if (activeMedia) {
    drawCoverImageInRect(
      ctx,
      activeMedia,
      photoX,
      photoY,
      photoW,
      photoH,
      photoZoom,
      photoOffsetX,
      photoOffsetY,
      mediaFilterCss,
      mediaFitMode,
      mediaFlipX,
      isDarkPaper ? '#1E293B' : '#E5DCCF'
    );
  } else {
    // Clean tasteful academic silhouette placeholder
    const phGrad = ctx.createLinearGradient(photoX, photoY, photoX, photoY + photoH);
    phGrad.addColorStop(0, isDarkPaper ? '#334155' : '#D5CBBF');
    phGrad.addColorStop(1, isDarkPaper ? '#1E293B' : '#C2B6A6');
    ctx.fillStyle = phGrad;
    ctx.fillRect(photoX, photoY, photoW, photoH);

    // Subtle portrait silhouette bust
    const cx = photoX + photoW / 2;
    const cy = photoY + photoH * 0.44;
    ctx.fillStyle = isDarkPaper ? 'rgba(255,255,255,0.16)' : 'rgba(10, 37, 78, 0.14)';
    ctx.beginPath();
    ctx.arc(cx, cy - photoW * 0.12, photoW * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy + photoW * 0.42, photoW * 0.34, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isDarkPaper ? 'rgba(255,255,255,0.65)' : 'rgba(15, 23, 42, 0.52)';
    ctx.font = `600 ${Math.round(W * 0.022)}px ${sansFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAKIA PICHA YA MHUSIKA', cx, photoY + photoH * 0.78, photoW - 24);
  }

  if (mediaVignette > 0 && activeMedia) {
    const vig = ctx.createLinearGradient(photoX, photoY + photoH * 0.55, photoX, photoY + photoH);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${Math.min(0.75, (mediaVignette / 100) * 0.72).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(photoX, photoY, photoW, photoH);
  }
  ctx.restore();

  // Thin crisp frame highlight around portrait card
  ctx.save();
  drawMaskedPortraitContainer();
  ctx.strokeStyle = isDarkPaper ? 'rgba(255,255,255,0.15)' : 'rgba(10,37,78,0.1)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // 4. Right Editorial Quote Block
  const quoteColX = photoX + photoW + Math.round(W * 0.055);
  const quoteColW = Math.max(180, W - padX - quoteColX);

  // Oversized bold editorial opening quotation mark in accent color
  const quoteGlyphSize = Math.round(W * 0.21);
  ctx.save();
  ctx.fillStyle = doc.accentColor || '#0A254E';
  ctx.font = `900 ${quoteGlyphSize}px "Fraunces", Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('“', quoteColX - Math.round(W * 0.045), contentTop - Math.round(H * 0.03));
  ctx.restore();

  const speakerName = (bylineText.trim() || doc.signerName.trim() || 'Mzungumzaji').trim();
  const speakerRole = (subheadline.trim() || doc.signerTitle.trim() || '').trim();
  const speakerReserve = (speakerName ? 34 : 0) + (speakerRole ? 28 : 0) + 28;
  const quoteStartY = contentTop + Math.round(H * 0.14);
  const availQuoteH = Math.max(120, contentBottom - speakerReserve - quoteStartY);

  const quoteBody = headline.trim() || doc.bodyText.trim() || 'Andika nukuu hapa...';
  let fitFont =
    headlineSize === 'xlarge'
      ? Math.round(W * 0.046)
      : headlineSize === 'large'
        ? Math.round(W * 0.041)
        : headlineSize === 'normal'
          ? Math.round(W * 0.036)
          : Math.round(W * 0.031);

  let qLines: { line: string; isLastInPara: boolean }[] = [];
  let qLineH = Math.round(fitFont * 1.38);

  while (fitFont >= 18) {
    ctx.font = `400 ${fitFont}px ${fontCfg.family}`;
    qLineH = Math.round(fitFont * 1.38);
    qLines = wrapParagraphPreservingBlocks(ctx, quoteBody, quoteColW, wrapCanvasText);
    if (qLines.length * qLineH <= availQuoteH || fitFont <= 18) break;
    fitFont -= 2;
  }

  ctx.save();
  ctx.fillStyle = doc.inkColor || '#111827';
  ctx.font = `500 ${fitFont}px ${fontCfg.family}`;
  ctx.textBaseline = 'top';
  let cursorY = quoteStartY;
  const maxLines = Math.max(1, Math.floor(availQuoteH / qLineH));
  const clipped = qLines.slice(0, maxLines);
  for (let i = 0; i < clipped.length; i++) {
    const item = clipped[i];
    if (!item.line) {
      cursorY += Math.round(qLineH * 0.45);
      continue;
    }
    let txt = item.line;
    if (i === maxLines - 1 && qLines.length > maxLines && txt.length > 4) {
      txt = `${txt.slice(0, -3)}...`;
    }
    drawJustifiedOrAlignedLine(
      ctx,
      txt,
      quoteColX,
      quoteColW,
      cursorY,
      headlineAlign,
      item.isLastInPara
    );
    cursorY += qLineH;
  }
  ctx.restore();

  // Speaker attribution at bottom of right column (aligned with bottom edge of portrait)
  const attrBaseY = contentBottom - (speakerRole ? 48 : 26);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  if (speakerName) {
    ctx.fillStyle = doc.inkColor || '#111827';
    ctx.font = `800 ${Math.round(W * 0.024)}px ${sansFont}`;
    ctx.fillText(speakerName, quoteColX, attrBaseY, quoteColW);
  }
  if (speakerRole) {
    ctx.fillStyle = doc.mutedColor || '#374151';
    ctx.font = `500 ${Math.round(W * 0.02)}px ${sansFont}`;
    ctx.fillText(speakerRole, quoteColX, attrBaseY + Math.round(W * 0.03), quoteColW);
  }
  ctx.restore();

  // Optional QR code tucked cleanly bottom-right corner if turned on
  if (doc.showQr) {
    const qrSz = Math.round(W * 0.088);
    drawScannableQrCanvas(
      ctx,
      doc.qrValue || 'https://maloshaforums.web.app',
      W - padX - qrSz,
      H - qrSz - 24,
      qrSz,
      doc.inkColor || '#0F172A',
      '#FFFFFF'
    );
  }

  if (showOuterBorder && outerBorderWidth > 0) {
    ctx.save();
    ctx.strokeStyle = outerBorderColor;
    ctx.lineWidth = outerBorderWidth;
    ctx.strokeRect(
      outerBorderWidth / 2,
      outerBorderWidth / 2,
      W - outerBorderWidth,
      H - outerBorderWidth
    );
    ctx.restore();
  }

  return { stageTop: topY, stageBottom: H - 24 };
}

export function renderInstitutionalLetterPoster(args: CustomDocRenderArgs): {
  stageTop: number;
  stageBottom: number;
} {
  const {
    ctx,
    W,
    H,
    doc,
    fontStyle,
    headlineAlign,
    headlineSize,
    headline,
    dateStamp,
    customEmblemImg,
    customSigImg,
    showWatermarkMark,
    showOuterBorder,
    outerBorderColor,
    outerBorderWidth,
    isLightHex,
    wrapCanvasText,
  } = args;

  const isDarkPaper = !isLightHex(doc.paperBg || '#FFFFFF');
  const serifFont =
    fontStyle === 'serif' ||
    fontStyle === 'playfair' ||
    fontStyle === 'merriweather' ||
    fontStyle === 'cormorant' ||
    fontStyle === 'lora'
      ? getFontFamilyFromId(fontStyle).family
      : '"Lora", "Merriweather", Georgia, serif';
  const sansFont = '"Plus Jakarta Sans", system-ui, sans-serif';

  // 1. Crisp white / archival paper surface
  ctx.fillStyle = doc.paperBg || '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  if (showWatermarkMark && doc.watermarkMode !== 'none') {
    drawDocumentWatermark(ctx, doc, customEmblemImg, W, H, sansFont, isDarkPaper);
  }

  const marginX = Math.round(W * 0.078);
  const innerW = W - marginX * 2;
  let y = Math.round(H * 0.042);

  // 2. Centered Circular Seal / Logo Emblem
  if (doc.emblemStyle !== 'none' || customEmblemImg) {
    const embD = Math.round(Math.min(W, H) * 0.115);
    drawVectorEmblem(
      ctx,
      doc.emblemStyle === 'none' ? 'malosha_crest' : doc.emblemStyle,
      customEmblemImg,
      W / 2,
      y + embD / 2,
      embD,
      doc.accentColor
    );
    y += embD + Math.round(H * 0.015);
  } else {
    y += Math.round(H * 0.02);
  }

  // 3. Organization Masthead (Bold Navy Serif) + Address Line
  const orgTitle = (doc.headerLine1.trim() || 'MALOSHA FAMILY').toUpperCase();
  ctx.save();
  ctx.fillStyle = doc.accentColor || '#0A3678';
  ctx.font = `800 ${Math.round(W * 0.042)}px "Merriweather", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(orgTitle, W / 2, y, innerW);
  y += Math.round(W * 0.048);

  if (doc.headerLine2.trim()) {
    ctx.fillStyle = doc.accentColor || '#0A3678';
    ctx.font = `700 ${Math.round(W * 0.022)}px ${serifFont}`;
    ctx.fillText(doc.headerLine2.trim(), W / 2, y, innerW);
    y += Math.round(W * 0.032);
  } else {
    y += 10;
  }

  // Horizontal Navy Rule Divider
  y += 4;
  ctx.fillStyle = doc.accentColor || '#0A3678';
  ctx.fillRect(marginX, y, innerW, 2.5);
  y += Math.round(H * 0.022);

  // 4. Reference Number (Left) & Date (Right)
  const leftMeta = doc.metaLeft.trim();
  const rightMeta = (doc.metaRight.trim() || dateStamp.trim()).trim();
  if (leftMeta || rightMeta) {
    ctx.fillStyle = doc.inkColor || '#111827';
    ctx.font = `700 ${Math.round(W * 0.023)}px ${serifFont}`;
    ctx.textBaseline = 'top';
    if (leftMeta) {
      ctx.textAlign = 'left';
      ctx.fillText(leftMeta, marginX, y, innerW * 0.56);
    }
    if (rightMeta) {
      ctx.textAlign = 'right';
      ctx.fillText(rightMeta, W - marginX, y, innerW * 0.42);
    }
    y += Math.round(H * 0.044);
  }

  // 5. Centered Bold Underlined Subject (YAH: ...)
  const subj = (doc.subject.trim() || headline.trim()).trim();
  if (subj) {
    const subjSize = Math.round(W * 0.027);
    const subjLineH = Math.round(subjSize * 1.38);
    ctx.font = `800 ${subjSize}px ${serifFont}`;
    ctx.fillStyle = doc.inkColor || '#111827';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    const subjParagraphs = subj.split('\n');
    const subjLines: string[] = [];
    for (const sp of subjParagraphs) {
      const clean = sp.trim();
      if (!clean) continue;
      subjLines.push(...wrapCanvasText(ctx, clean, innerW * 0.9));
    }
    for (const sLine of subjLines.slice(0, 3)) {
      ctx.fillText(sLine, W / 2, y, innerW);
      if (doc.subjectUnderline) {
        const lineW = Math.min(innerW, ctx.measureText(sLine).width);
        ctx.fillRect(W / 2 - lineW / 2, y + subjSize + 3, lineW, 1.8);
      }
      y += subjLineH;
    }
    y += Math.round(H * 0.026);
  }

  // Reserve space for Signature + Signer Title + QR Code + Bottom Navy Accent Strip
  const bottomBarH = Math.max(12, Math.round(H * 0.014));
  const footerBlockH = Math.round(H * 0.215);
  const bodyMaxY = H - bottomBarH - footerBlockH;

  // 6. Multi-Paragraph Formal Letter Body (Auto-Sizing Serif)
  const bodyText = (doc.bodyText || '').trim();
  if (bodyText) {
    const baseSize =
      headlineSize === 'xlarge'
        ? 23
        : headlineSize === 'large'
          ? 21
          : headlineSize === 'small'
            ? 17
            : 19;
    let bodyFont = Math.round((baseSize * W) / 960);
    let bodyLineH = Math.round(bodyFont * 1.48);
    let wrappedRows: { line: string; isLastInPara: boolean }[] = [];

    while (bodyFont >= 13) {
      ctx.font = `400 ${bodyFont}px ${serifFont}`;
      bodyLineH = Math.round(bodyFont * 1.48);
      wrappedRows = wrapParagraphPreservingBlocks(ctx, bodyText, innerW, wrapCanvasText);
      const totalH = wrappedRows.reduce(
        (sum, r) => sum + (r.line === '' ? Math.round(bodyLineH * 0.55) : bodyLineH),
        0
      );
      if (totalH <= bodyMaxY - y || bodyFont <= 13) break;
      bodyFont -= 1;
    }

    ctx.fillStyle = doc.inkColor || '#111827';
    ctx.font = `400 ${bodyFont}px ${serifFont}`;
    ctx.textBaseline = 'top';
    let cursorY = y;
    for (const row of wrappedRows) {
      if (cursorY + bodyLineH > bodyMaxY) break;
      if (!row.line) {
        cursorY += Math.round(bodyLineH * 0.55);
        continue;
      }
      drawJustifiedOrAlignedLine(
        ctx,
        row.line,
        marginX,
        innerW,
        cursorY,
        headlineAlign,
        row.isLastInPara
      );
      cursorY += bodyLineH;
    }
  }

  // 7. Bottom Left: Closing Sign-off, Cursive Blue Ink Signature, Signer Name & Title
  let footY = H - bottomBarH - footerBlockH + 14;
  if (doc.closingPhrase.trim()) {
    ctx.fillStyle = doc.inkColor || '#111827';
    ctx.font = `800 ${Math.round(W * 0.026)}px ${serifFont}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(doc.closingPhrase.trim(), marginX, footY, innerW * 0.62);
    footY += Math.round(H * 0.036);
  }

  const sigH = Math.round(H * 0.064);
  drawInkSignature(
    ctx,
    doc.signatureText,
    doc.signatureColor || '#1D4ED8',
    customSigImg,
    marginX + 6,
    footY,
    innerW * 0.52,
    sigH
  );
  footY += sigH + 8;

  if (doc.signerName.trim()) {
    ctx.fillStyle = doc.inkColor || '#111827';
    ctx.font = `800 ${Math.round(W * 0.024)}px ${serifFont}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(doc.signerName.trim().toUpperCase(), marginX, footY, innerW * 0.62);
    footY += Math.round(W * 0.031);
  }

  if (doc.signerTitle.trim()) {
    ctx.fillStyle = doc.inkColor || '#111827';
    ctx.font = `700 ${Math.round(W * 0.019)}px ${serifFont}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(doc.signerTitle.trim().toUpperCase(), marginX, footY, innerW * 0.62);
  }

  // 8. Bottom Right: Crisp Scannable QR Code + "SCAN TO VERIFY"
  if (doc.showQr) {
    const qrSz = Math.round(Math.min(W, H) * 0.13);
    const qrX = W - marginX - qrSz - 6;
    const qrY = H - bottomBarH - qrSz - Math.round(H * 0.038);
    drawScannableQrCanvas(
      ctx,
      doc.qrValue || 'https://maloshaforums.web.app',
      qrX,
      qrY,
      qrSz,
      '#0F172A',
      '#FFFFFF'
    );
    if (doc.qrLabel.trim()) {
      ctx.fillStyle = doc.accentColor || '#0A3678';
      ctx.font = `700 ${Math.round(W * 0.0155)}px ${serifFont}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(doc.qrLabel.trim().toUpperCase(), qrX + qrSz / 2, qrY + qrSz + 4, qrSz + 24);
    }
  }

  // 9. Solid Navy Footer Accent Bar
  ctx.fillStyle = doc.accentColor || '#0A3678';
  ctx.fillRect(0, H - bottomBarH, W, bottomBarH);
  ctx.restore();

  if (showOuterBorder && outerBorderWidth > 0) {
    ctx.save();
    ctx.strokeStyle = outerBorderColor;
    ctx.lineWidth = outerBorderWidth;
    ctx.strokeRect(
      outerBorderWidth / 2,
      outerBorderWidth / 2,
      W - outerBorderWidth,
      H - outerBorderWidth
    );
    ctx.restore();
  }

  return { stageTop: Math.round(H * 0.18), stageBottom: H - bottomBarH - 20 };
}

export function renderOfficialStatementPoster(args: CustomDocRenderArgs): {
  stageTop: number;
  stageBottom: number;
} {
  const {
    ctx,
    W,
    H,
    doc,
    fontStyle,
    headlineAlign,
    headlineSize,
    headline,
    dateStamp,
    enabledSocials,
    socialIconStyle,
    customEmblemImg,
    customSigImg,
    showWatermarkMark,
    showOuterBorder,
    outerBorderColor,
    outerBorderWidth,
    isLightHex,
    wrapCanvasText,
    drawSocialGlyph,
    drawWhiteCircleSocialGlyph,
  } = args;

  const isDarkPaper = !isLightHex(doc.paperBg || '#FFFFFF');
  const serifFont =
    fontStyle === 'serif' ||
    fontStyle === 'playfair' ||
    fontStyle === 'merriweather' ||
    fontStyle === 'cormorant' ||
    fontStyle === 'lora'
      ? getFontFamilyFromId(fontStyle).family
      : '"Merriweather", "Lora", Georgia, serif';
  const sansFont = '"Plus Jakarta Sans", system-ui, sans-serif';

  // 1. Crisp Formal Paper Sheet
  ctx.fillStyle = doc.paperBg || '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  if (showWatermarkMark && doc.watermarkMode !== 'none') {
    drawDocumentWatermark(ctx, doc, customEmblemImg, W, H, sansFont, isDarkPaper);
  }

  const marginX = Math.round(W * 0.088);
  const innerW = W - marginX * 2;
  let y = Math.round(H * 0.04);

  // 2. Centered Dual-Line Formal Institution Masthead
  ctx.save();
  ctx.fillStyle = doc.inkColor || '#0F172A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  if (doc.headerLine1.trim()) {
    ctx.font = `800 ${Math.round(W * 0.0255)}px ${serifFont}`;
    ctx.fillText(doc.headerLine1.trim().toUpperCase(), W / 2, y, innerW);
    y += Math.round(W * 0.031);
  }
  if (doc.headerLine2.trim()) {
    ctx.font = `800 ${Math.round(W * 0.0255)}px ${serifFont}`;
    ctx.fillText(doc.headerLine2.trim().toUpperCase(), W / 2, y, innerW);
    y += Math.round(W * 0.032);
  }

  // 3. Centered Crest / Coat of Arms
  if (doc.emblemStyle !== 'none' || customEmblemImg) {
    y += 4;
    const crestSize = Math.round(Math.min(W, H) * 0.082);
    drawVectorEmblem(
      ctx,
      doc.emblemStyle === 'none' ? 'state_arms' : doc.emblemStyle,
      customEmblemImg,
      W / 2,
      y + crestSize / 2,
      crestSize,
      doc.accentColor
    );
    y += crestSize + 8;
  } else {
    y += 10;
  }

  // Helper: Draw Segmented Tricolor Hairline Rule
  const drawSegmentedRule = (ruleY: number, thickness = 2.5) => {
    const segs = doc.tricolorColors || ['#15803D', '#FACC15', '#1E293B', '#0284C7'];
    const p1 = Math.round(innerW * 0.36);
    const p2 = Math.round(innerW * 0.12);
    const p3 = Math.round(innerW * 0.08);
    const p4 = innerW - p1 - p2 - p3;
    ctx.fillStyle = segs[0];
    ctx.fillRect(marginX, ruleY, p1, thickness);
    ctx.fillStyle = segs[1];
    ctx.fillRect(marginX + p1, ruleY, p2, thickness);
    ctx.fillStyle = segs[2];
    ctx.fillRect(marginX + p1 + p2, ruleY, p3, thickness);
    ctx.fillStyle = segs[3];
    ctx.fillRect(marginX + p1 + p2 + p3, ruleY, p4, thickness);
  };

  if (doc.tricolorBar) {
    drawSegmentedRule(y, 2.5);
  } else {
    ctx.fillStyle = doc.accentColor || '#0A3678';
    ctx.fillRect(marginX, y, innerW, 2);
  }
  y += 10;

  // 4. Italic Location + Date (Left) & Small Contact/Email (Right)
  const leftMetaLines = (doc.metaLeft.trim() || dateStamp.trim()).split('\n').filter(Boolean);
  const rightContact = doc.metaRight.trim();
  ctx.fillStyle = doc.inkColor || '#0F172A';
  ctx.font = `italic 600 ${Math.round(W * 0.0175)}px ${serifFont}`;
  ctx.textBaseline = 'top';
  let metaEndY = y;
  leftMetaLines.slice(0, 2).forEach((ln, idx) => {
    ctx.textAlign = 'left';
    const ly = y + idx * Math.round(W * 0.022);
    ctx.fillText(ln, marginX, ly, innerW * 0.56);
    metaEndY = Math.max(metaEndY, ly + Math.round(W * 0.024));
  });
  if (rightContact) {
    ctx.textAlign = 'right';
    ctx.font = `500 ${Math.round(W * 0.0135)}px ${serifFont}`;
    ctx.fillStyle = doc.mutedColor || '#475569';
    ctx.fillText(rightContact, W - marginX, y + 2, innerW * 0.42);
  }
  y = Math.max(y + Math.round(H * 0.055), metaEndY + Math.round(H * 0.04));

  // 5. Centered Official Statement Title
  const titleText = (doc.subject.trim() || headline.trim()).toUpperCase();
  if (titleText) {
    ctx.fillStyle = doc.inkColor || '#0F172A';
    ctx.font = `800 ${Math.round(W * 0.026)}px ${serifFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const tLines = wrapCanvasText(ctx, titleText, innerW * 0.9).slice(0, 2);
    for (const tl of tLines) {
      ctx.fillText(tl, W / 2, y, innerW);
      if (doc.subjectUnderline) {
        const lw = Math.min(innerW, ctx.measureText(tl).width);
        ctx.fillRect(W / 2 - lw / 2, y + Math.round(W * 0.028), lw, 1.8);
      }
      y += Math.round(W * 0.032);
    }
    y += Math.round(H * 0.022);
  }

  // Footer reservation
  const footerStripH = Math.round(H * 0.088);
  const sigBlockH = Math.round(H * 0.13);
  const bodyMaxY = H - footerStripH - sigBlockH - 12;

  // 6. Formal Letter Body Paragraphs
  const bodyText = (doc.bodyText || '').trim();
  let lastTextBottomY = y;
  if (bodyText) {
    const baseSize =
      headlineSize === 'xlarge'
        ? 21
        : headlineSize === 'large'
          ? 19
          : headlineSize === 'small'
            ? 15
            : 17;
    let bodyFont = Math.round((baseSize * W) / 960);
    let bodyLineH = Math.round(bodyFont * 1.44);
    let wrappedRows: { line: string; isLastInPara: boolean }[] = [];

    while (bodyFont >= 12) {
      ctx.font = `400 ${bodyFont}px ${serifFont}`;
      bodyLineH = Math.round(bodyFont * 1.44);
      wrappedRows = wrapParagraphPreservingBlocks(ctx, bodyText, innerW, wrapCanvasText);
      const totalH = wrappedRows.reduce(
        (sum, r) => sum + (r.line === '' ? Math.round(bodyLineH * 0.52) : bodyLineH),
        0
      );
      if (totalH <= bodyMaxY - y || bodyFont <= 12) break;
      bodyFont -= 1;
    }

    ctx.fillStyle = doc.inkColor || '#0F172A';
    ctx.font = `400 ${bodyFont}px ${serifFont}`;
    ctx.textBaseline = 'top';
    let cursorY = y;
    for (const row of wrappedRows) {
      if (cursorY + bodyLineH > bodyMaxY) break;
      if (!row.line) {
        cursorY += Math.round(bodyLineH * 0.52);
        continue;
      }
      drawJustifiedOrAlignedLine(
        ctx,
        row.line,
        marginX,
        innerW,
        cursorY,
        headlineAlign,
        row.isLastInPara
      );
      cursorY += bodyLineH;
    }
    lastTextBottomY = cursorY;
  }

  // 7. Signature & Signer Title (sits cleanly beneath paragraphs or anchored above footer bar)
  let sigY = Math.min(bodyMaxY + 6, lastTextBottomY + Math.round(H * 0.018));
  if (doc.closingPhrase.trim()) {
    ctx.fillStyle = doc.inkColor || '#0F172A';
    ctx.font = `600 ${Math.round(W * 0.019)}px ${serifFont}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(doc.closingPhrase.trim(), marginX, sigY, innerW * 0.7);
    sigY += Math.round(H * 0.028);
  }
  const sigBoxH = Math.round(H * 0.048);
  drawInkSignature(
    ctx,
    doc.signatureText,
    doc.signatureColor || '#1D4ED8',
    customSigImg,
    marginX,
    sigY,
    innerW * 0.45,
    sigBoxH
  );
  sigY += sigBoxH + 4;
  if (doc.signerName.trim()) {
    ctx.fillStyle = doc.inkColor || '#0F172A';
    ctx.font = `600 ${Math.round(W * 0.0185)}px ${serifFont}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(doc.signerName.trim(), marginX, sigY, innerW * 0.75);
    sigY += Math.round(W * 0.023);
  }
  if (doc.signerTitle.trim()) {
    ctx.fillStyle = doc.inkColor || '#0F172A';
    ctx.font = `400 ${Math.round(W * 0.0175)}px ${serifFont}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(doc.signerTitle.trim(), marginX, sigY, innerW * 0.78);
  }

  // 8. Bottom Segmented Divider + Social Icons/Handles (Left) + Scannable QR Code (Right)
  const footerRuleY = H - footerStripH;
  if (doc.tricolorBar) {
    drawSegmentedRule(footerRuleY, 2.2);
  } else {
    ctx.fillStyle = doc.accentColor || '#0A3678';
    ctx.fillRect(marginX, footerRuleY, innerW, 2);
  }

  const iconsY = footerRuleY + Math.round(W * 0.022);
  if (enabledSocials.length > 0) {
    const iconSize = Math.round(W * 0.024);
    const iconGap = 6;
    let ix = marginX;
    for (const sp of enabledSocials) {
      if (socialIconStyle === 'white_circle') {
        drawWhiteCircleSocialGlyph(ctx, sp, ix + iconSize / 2, iconsY, iconSize, doc.inkColor || '#0F172A');
      } else {
        drawSocialGlyph(ctx, sp, ix + iconSize / 2, iconsY, iconSize);
      }
      ix += iconSize + iconGap;
    }
  }

  if (doc.socialHandlesText.trim()) {
    const hLines = doc.socialHandlesText.trim().split('\n').slice(0, 2);
    ctx.fillStyle = doc.mutedColor || '#334155';
    ctx.font = `italic 500 ${Math.round(W * 0.013)}px ${serifFont}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    hLines.forEach((hl, i) => {
      ctx.fillText(hl, marginX, iconsY + Math.round(W * 0.018) + i * Math.round(W * 0.016), innerW * 0.76);
    });
  }

  if (doc.showQr) {
    const qrSz = Math.round(Math.min(W, H) * 0.056);
    drawScannableQrCanvas(
      ctx,
      doc.qrValue || 'https://maloshaforums.web.app',
      W - marginX - qrSz,
      footerRuleY + 8,
      qrSz,
      '#0F172A',
      '#FFFFFF'
    );
  }

  ctx.restore();

  if (showOuterBorder && outerBorderWidth > 0) {
    ctx.save();
    ctx.strokeStyle = outerBorderColor;
    ctx.lineWidth = outerBorderWidth;
    ctx.strokeRect(
      outerBorderWidth / 2,
      outerBorderWidth / 2,
      W - outerBorderWidth,
      H - outerBorderWidth
    );
    ctx.restore();
  }

  return { stageTop: Math.round(H * 0.16), stageBottom: footerRuleY - 8 };
}
