import { BusinessAd } from '../types';
import { optimizeCloudinaryUrl } from '../services/cloudinaryService';

export function formatWhatsappHref(rawNumber: string, adTitle?: string): string | null {
  const trimmed = (rawNumber || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('https://wa.me/') || trimmed.startsWith('https://api.whatsapp.com/')) {
    return trimmed;
  }
  let digits = trimmed.replace(/\D/g, '');
  if (!digits || digits.length < 7) return null;
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 10) {
    digits = `255${digits.slice(1)}`;
  }
  const cleanTitle = (adTitle || '').trim();
  if (cleanTitle) {
    const text = `Habari! Nimeona tangazo lenu la "${cleanTitle}" kwenye Malosha Forums.`;
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  }
  return `https://wa.me/${digits}`;
}

export function formatContactHref(raw: string): string | null {
  const clean = (raw || '').trim();
  if (!clean) return null;
  if (clean.startsWith('https://') || clean.startsWith('http://')) return clean;
  const digits = clean.replace(/[^0-9+]/g, '');
  if (digits.length >= 7) {
    return `tel:${digits}`;
  }
  return null;
}

function loadCorsImage(url: string): Promise<HTMLImageElement | null> {
  const clean = (url || '').trim();
  if (!clean) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = clean;
  });
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const lines: string[] = [];
  const paragraphs = (text || '').split(/\r?\n/);
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function triggerFileDownload(blobOrUrl: Blob | string, fileName: string) {
  const a = document.createElement('a');
  if (blobOrUrl instanceof Blob) {
    const objUrl = URL.createObjectURL(blobOrUrl);
    a.href = objUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
  } else {
    a.href = blobOrUrl;
    a.download = fileName;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}

export interface PosterExportInput {
  title: string;
  badgeLabel: string;
  description: string;
  imageUrl: string;
  logoImageUrl?: string;
  logoSize?: number;
  logoOnCanvas?: boolean;
  logoPosX?: number;
  logoPosY?: number;
  xMaoniEnabled?: boolean;
  xMaoniText?: string;
  xMaoniAuthorName?: string;
  xMaoniHandle?: string;
  xMaoniTheme?: 'light' | 'dim' | 'dark';
  xMaoniVerify?: 'blue' | 'gold' | 'gray' | 'none';
  xMaoniPosX?: number;
  xMaoniPosY?: number;
  xMaoniWidthPct?: number;
  whatsappNumber?: string;
  contactInfo?: string;
  linkUrl?: string;
}

function drawXVerifiedBadgeCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  variant: 'blue' | 'gold' | 'gray' | 'none'
) {
  if (variant === 'none') return;
  const fill = variant === 'gold' ? '#E2B714' : variant === 'gray' ? '#8B98A5' : '#1D9BF0';
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(2, radius * 0.22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.42, cy + radius * 0.04);
  ctx.lineTo(cx - radius * 0.1, cy + radius * 0.36);
  ctx.lineTo(cx + radius * 0.46, cy - radius * 0.32);
  ctx.stroke();
  ctx.restore();
}

export async function downloadBusinessPhotoHd(imageUrl: string, title: string): Promise<void> {
  const cleanUrl = (imageUrl || '').trim();
  if (!cleanUrl) {
    throw new Error('Hakuna picha ya kuhifadhi.');
  }
  const slug =
    (title || 'malosha-biashara')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'malosha-biashara';
  try {
    const resp = await fetch(cleanUrl, { mode: 'cors' });
    if (!resp.ok) throw new Error('Fetch failed');
    const blob = await resp.blob();
    const ext =
      blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    triggerFileDownload(blob, `${slug}-hd.${ext}`);
  } catch {
    triggerFileDownload(cleanUrl, `${slug}-hd.jpg`);
  }
}

export async function downloadBusinessPosterHd(
  ad: PosterExportInput | BusinessAd
): Promise<'poster' | 'image'> {
  const W = 1440;
  const PAD = 64;
  const CONTENT_W = W - PAD * 2;

  const hdMainUrl = ad.imageUrl
    ? optimizeCloudinaryUrl(ad.imageUrl, 2000, { quality: 'ultra' })
    : '';
  const hdLogoUrl = ad.logoImageUrl
    ? optimizeCloudinaryUrl(ad.logoImageUrl, 600, { quality: 'ultra' })
    : '';

  const [mainImg, logoImg] = await Promise.all([
    loadCorsImage(hdMainUrl),
    loadCorsImage(hdLogoUrl),
  ]);

  // Pre-measure canvas text layout
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) {
    if (ad.imageUrl) {
      await downloadBusinessPhotoHd(ad.imageUrl, ad.title);
      return 'image';
    }
    throw new Error('Canvas haipatikani kwenye kivinjari hiki.');
  }

  const rawLogoPx = typeof ad.logoSize === 'number' ? ad.logoSize : 76;
  const logoDrawSize = Math.round(Math.max(120, Math.min(320, rawLogoPx * 2.1)));
  const hasLogo = Boolean(logoImg);
  const logoOnCanvas = ad.logoOnCanvas !== false;
  const showLogoInMasthead = hasLogo && !logoOnCanvas;
  const showLogoOnStage = hasLogo && logoOnCanvas;
  const showXMaoni = Boolean(ad.xMaoniEnabled);

  const titleMaxW = showLogoInMasthead ? CONTENT_W - logoDrawSize - 44 : CONTENT_W;
  mctx.font = '800 54px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  const titleLines = wrapCanvasLines(mctx, (ad.title || 'Biashara Rasmi').trim(), titleMaxW);

  mctx.font = '500 30px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  const descLines = ad.description.trim()
    ? wrapCanvasLines(mctx, ad.description.trim(), CONTENT_W)
    : [];

  const headerTopPad = 58;
  const badgeH = ad.badgeLabel.trim() ? 40 : 0;
  const titleBlockH = titleLines.length * 66;
  const mastheadContentH = Math.max(
    showLogoInMasthead ? logoDrawSize + 12 : 0,
    badgeH + titleBlockH + 24
  );
  const mastheadH = headerTopPad + mastheadContentH + 46;

  let imgDrawW = 0;
  let imgDrawH = 0;
  if (mainImg && mainImg.naturalWidth > 0 && mainImg.naturalHeight > 0) {
    const aspect = mainImg.naturalHeight / mainImg.naturalWidth;
    imgDrawW = CONTENT_W;
    imgDrawH = Math.min(1850, Math.max(420, Math.round(imgDrawW * aspect)));
  } else if (showLogoOnStage || showXMaoni) {
    imgDrawW = CONTENT_W;
    imgDrawH = 760;
  }

  const mediaSectionH = imgDrawH > 0 ? imgDrawH + 48 : 0;
  const descSectionH = descLines.length > 0 ? descLines.length * 44 + 64 : 0;

  const contactItems: { label: string; value: string; kind: 'whatsapp' | 'phone' | 'web' }[] = [];
  if (ad.whatsappNumber?.trim()) {
    contactItems.push({
      label: 'WHATSAPP MOJA KWA MOJA',
      value: ad.whatsappNumber.trim(),
      kind: 'whatsapp',
    });
  }
  if (ad.contactInfo?.trim()) {
    contactItems.push({
      label: 'SIMU / MAWASILIANO',
      value: ad.contactInfo.trim(),
      kind: 'phone',
    });
  }
  if (ad.linkUrl?.trim()) {
    contactItems.push({
      label: 'TOVUTI / LINK',
      value: ad.linkUrl.trim(),
      kind: 'web',
    });
  }

  const footerSectionH = contactItems.length > 0 ? contactItems.length * 68 + 116 : 96;
  const totalH = mastheadH + mediaSectionH + descSectionH + footerSectionH;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = Math.min(4800, Math.max(600, totalH));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Overall warm ivory commercial canvas background
  ctx.fillStyle = '#FAFBFD';
  ctx.fillRect(0, 0, W, canvas.height);

  // Executive Navy Masthead Banner
  const headerGrad = ctx.createLinearGradient(0, 0, W, mastheadH);
  headerGrad.addColorStop(0, '#091A30');
  headerGrad.addColorStop(0.55, '#0F2B4D');
  headerGrad.addColorStop(1, '#163D6B');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, W, mastheadH);

  // Subtle gold hairline bar under masthead
  const goldGrad = ctx.createLinearGradient(0, mastheadH - 6, W, mastheadH - 6);
  goldGrad.addColorStop(0, '#D97706');
  goldGrad.addColorStop(0.5, '#FBBF24');
  goldGrad.addColorStop(1, '#F59E0B');
  ctx.fillStyle = goldGrad;
  ctx.fillRect(0, mastheadH - 6, W, 6);

  // Draw circular brand logo in masthead if configured for masthead
  let textStartX = PAD;
  if (showLogoInMasthead && logoImg) {
    const cx = PAD + logoDrawSize / 2;
    const cy = headerTopPad + mastheadContentH / 2 - 4;
    const radius = logoDrawSize / 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 7, 0, Math.PI * 2);
    ctx.fillStyle = '#FBBF24';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, radius + 2, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    const scaleCover = Math.max(
      logoDrawSize / logoImg.naturalWidth,
      logoDrawSize / logoImg.naturalHeight
    );
    const dw = logoImg.naturalWidth * scaleCover;
    const dh = logoImg.naturalHeight * scaleCover;
    ctx.drawImage(logoImg, cx - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();

    textStartX = PAD + logoDrawSize + 40;
  }

  // Category Kicker & Headline
  let cursorY = headerTopPad + 16;
  if (ad.badgeLabel.trim()) {
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#FCD34D';
    ctx.fillText(ad.badgeLabel.trim().toUpperCase(), textStartX, cursorY + 14);
    cursorY += 44;
  }

  ctx.font = '800 54px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  for (const line of titleLines) {
    cursorY += 58;
    ctx.fillText(line, textStartX, cursorY - 6);
  }

  let yPos = mastheadH + 40;

  // Hero Visual Stage (Full Photo OR Commercial Navy Backdrop) + Draggable Logo + X-style MAONI Card
  if (imgDrawH > 0) {
    const stageX = PAD;
    const stageY = yPos;
    const stageW = CONTENT_W;
    const stageH = imgDrawH;

    drawRoundedRectPath(ctx, stageX, stageY, stageW, stageH, 24);
    ctx.save();
    if (mainImg) {
      ctx.fillStyle = '#0B1320';
      ctx.fill();
      ctx.clip();
      const fitScale = Math.min(stageW / mainImg.naturalWidth, stageH / mainImg.naturalHeight);
      const fw = mainImg.naturalWidth * fitScale;
      const fh = mainImg.naturalHeight * fitScale;
      ctx.drawImage(
        mainImg,
        stageX + (stageW - fw) / 2,
        stageY + (stageH - fh) / 2,
        fw,
        fh
      );
    } else {
      const stageGrad = ctx.createLinearGradient(stageX, stageY, stageX + stageW, stageY + stageH);
      stageGrad.addColorStop(0, '#091A30');
      stageGrad.addColorStop(0.55, '#0F2744');
      stageGrad.addColorStop(1, '#13355B');
      ctx.fillStyle = stageGrad;
      ctx.fill();
      ctx.clip();
    }

    // 1. Draggable Circular Brand Logo on Hero Stage
    if (showLogoOnStage && logoImg) {
      const lPctX = Math.max(6, Math.min(94, ad.logoPosX ?? 14)) / 100;
      const lPctY = Math.max(8, Math.min(92, ad.logoPosY ?? 18)) / 100;
      const cx = stageX + stageW * lPctX;
      const cy = stageY + stageH * lPctY;
      const radius = logoDrawSize / 2;

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 8;

      ctx.beginPath();
      ctx.arc(cx, cy, radius + 7, 0, Math.PI * 2);
      ctx.fillStyle = '#FBBF24';
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.beginPath();
      ctx.arc(cx, cy, radius + 2, 0, Math.PI * 2);
      ctx.fillStyle = '#091A30';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      const scaleCover = Math.max(
        logoDrawSize / logoImg.naturalWidth,
        logoDrawSize / logoImg.naturalHeight
      );
      const dw = logoImg.naturalWidth * scaleCover;
      const dh = logoImg.naturalHeight * scaleCover;
      ctx.drawImage(logoImg, cx - dw / 2, cy - dh / 2, dw, dh);
      ctx.restore();
    }

    // 2. Draggable X-Style "MAONI" Card Overlay
    if (showXMaoni) {
      const mTheme = ad.xMaoniTheme || 'dark';
      const mVerify = ad.xMaoniVerify || 'blue';
      const wPct = Math.max(44, Math.min(96, ad.xMaoniWidthPct ?? 84)) / 100;
      const cardW = Math.round(stageW * wPct);
      const cardPad = 34;
      const innerW = cardW - cardPad * 2;
      const maoniCopy =
        (ad.xMaoniText || '').trim() ||
        'Andika maoni au ujumbe wa mteja mtindo wa X hapa...';

      ctx.font = '500 28px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      const bodyLines = wrapCanvasLines(ctx, maoniCopy, innerW);
      const cardH = Math.max(170, 118 + bodyLines.length * 38 + 26);

      const mPctX = Math.max(8, Math.min(92, ad.xMaoniPosX ?? 50)) / 100;
      const mPctY = Math.max(10, Math.min(90, ad.xMaoniPosY ?? 78)) / 100;
      const rawCardX = stageX + stageW * mPctX - cardW / 2;
      const rawCardY = stageY + stageH * mPctY - cardH / 2;
      const cardX = Math.max(stageX + 18, Math.min(stageX + stageW - cardW - 18, rawCardX));
      const cardY = Math.max(stageY + 18, Math.min(stageY + stageH - cardH - 18, rawCardY));

      const cardBg =
        mTheme === 'light'
          ? 'rgba(255,255,255,0.96)'
          : mTheme === 'dim'
            ? 'rgba(21,32,43,0.95)'
            : 'rgba(0,0,0,0.92)';
      const cardBorder =
        mTheme === 'light'
          ? 'rgba(203,213,225,1)'
          : mTheme === 'dim'
            ? 'rgba(56,68,77,1)'
            : 'rgba(255,255,255,0.22)';
      const textPrimary = mTheme === 'light' ? '#0F1419' : '#F7F9F9';
      const textMuted = mTheme === 'light' ? '#536471' : '#8B98A5';

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.42)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 12;
      drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 28);
      ctx.fillStyle = cardBg;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Card avatar
      const avatarR = 32;
      const avCx = cardX + cardPad + avatarR;
      const avCy = cardY + cardPad + avatarR;
      if (logoImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(avCx, avCy, avatarR, 0, Math.PI * 2);
        ctx.clip();
        const s = Math.max((avatarR * 2) / logoImg.naturalWidth, (avatarR * 2) / logoImg.naturalHeight);
        const aw = logoImg.naturalWidth * s;
        const ah = logoImg.naturalHeight * s;
        ctx.drawImage(logoImg, avCx - aw / 2, avCy - ah / 2, aw, ah);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(avCx, avCy, avatarR, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(29,155,240,0.18)';
        ctx.fill();
      }

      const nameStartX = avCx + avatarR + 18;
      const authorLabel = (ad.xMaoniAuthorName || '').trim() || ad.title.trim() || 'Biashara Rasmi';
      ctx.font = '800 26px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = textPrimary;
      ctx.fillText(authorLabel, nameStartX, cardY + cardPad + 26);

      const authorW = ctx.measureText(authorLabel).width;
      drawXVerifiedBadgeCanvas(ctx, nameStartX + authorW + 18, cardY + cardPad + 18, 12, mVerify);

      const rawHandle = (ad.xMaoniHandle || '').trim();
      const handleLabel = rawHandle ? (rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`) : '@malosha_biashara';
      ctx.font = '500 21px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = textMuted;
      ctx.fillText(handleLabel, nameStartX, cardY + cardPad + 54);

      // Right "MAONI" badge + 𝕏 glyph
      ctx.font = '900 30px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = textPrimary;
      ctx.fillText('𝕏', cardX + cardW - cardPad - 26, cardY + cardPad + 32);

      // Body copy
      ctx.font = '500 28px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
      ctx.fillStyle = textPrimary;
      let lineY = cardY + cardPad + 106;
      for (const bl of bodyLines) {
        if (bl) ctx.fillText(bl, cardX + cardPad, lineY);
        lineY += 38;
      }

      ctx.restore();
    }

    ctx.restore();

    drawRoundedRectPath(ctx, stageX, stageY, stageW, stageH, 24);
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();

    yPos += stageH + 40;
  }

  // Promotional Description Copy
  if (descLines.length > 0) {
    ctx.font = '500 30px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#1E293B';
    for (const line of descLines) {
      yPos += 44;
      if (line) {
        ctx.fillText(line, PAD, yPos - 8);
      }
    }
    yPos += 36;
  }

  // Commercial Contact Strip Footer
  if (contactItems.length > 0) {
    const stripH = contactItems.length * 68 + 38;
    drawRoundedRectPath(ctx, PAD, yPos, CONTENT_W, stripH, 20);
    ctx.fillStyle = '#F1F5F9';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.stroke();

    let itemY = yPos + 46;
    for (const item of contactItems) {
      ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle =
        item.kind === 'whatsapp' ? '#15803D' : item.kind === 'phone' ? '#0F2B4D' : '#B45309';
      ctx.fillText(item.label, PAD + 28, itemY);

      ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#0F172A';
      const maxValW = CONTENT_W - 56;
      let val = item.value;
      while (ctx.measureText(val).width > maxValW && val.length > 10) {
        val = `${val.slice(0, -4)}...`;
      }
      ctx.fillText(val, PAD + 28, itemY + 32);
      itemY += 68;
    }
    yPos += stripH + 22;
  }

  // Quiet Brand Signature Footer
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText('Malosha Forums · Tangazo Rasmi la Biashara', PAD, canvas.height - 28);

  const slug =
    (ad.title || 'malosha-biashara')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'malosha-biashara';

  try {
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (pngBlob) {
      triggerFileDownload(pngBlob, `${slug}-poster-hd.png`);
      return 'poster';
    }
  } catch {
    // Tainted canvas fallback to direct photo download
  }

  if (ad.imageUrl) {
    await downloadBusinessPhotoHd(ad.imageUrl, ad.title);
    return 'image';
  }
  throw new Error('Imeshindwa kutengeneza picha ya poster.');
}
