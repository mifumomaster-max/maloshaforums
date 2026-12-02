import { jsPDF } from 'jspdf';
import { optimizeCloudinaryPhotoUrl } from '../services/cloudinaryService';
import { DiaryCategory, DiaryEntry, DiaryMood } from '../types';
import {
  DiaryExportHeaderConfig,
  hexToRgbTuple,
  loadDiaryExportHeaderConfig,
} from './exportHeaderSettings';

const CATEGORY_LABELS: Record<DiaryCategory, { sw: string; en: string }> = {
  notes: { sw: 'Private Notes', en: 'Private Notes' },
  meeting: { sw: 'Meeting Minutes', en: 'Meeting Minutes' },
  prayer: { sw: 'Prayers & Devotion', en: 'Prayers & Devotion' },
  sermon: { sw: 'Sermons & Teachings', en: 'Sermons & Teachings' },
  diary: { sw: 'Daily Diary', en: 'Daily Diary' },
  goals: { sw: 'Goals & Plans', en: 'Goals & Plans' },
  study: { sw: 'Study & Research', en: 'Study & Research' },
};

const MOOD_LABELS: Record<DiaryMood, string> = {
  none: 'Neutral',
  grateful: 'Grateful',
  peaceful: 'Peaceful',
  focused: 'Focused',
  joyful: 'Joyful',
  reflective: 'Reflective',
  determined: 'Determined',
  heavy: 'Challenging',
};

function getSafeBaseName(entry: DiaryEntry): string {
  const raw = (entry.fileName || entry.title || 'my-private-diary')
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return raw || 'my-private-diary';
}

function triggerFileDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 15000);
}

function stripInlineTags(input: string): string {
  return input
    .replace(/\[(?:color|bg)=#[0-9a-fA-F]{3,6}\]/gi, '')
    .replace(/\[\/(?:color|bg|u)\]/gi, '')
    .replace(/\[u\]/gi, '');
}

function normalizePdfText(input: string): string {
  return stripInlineTags(input)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, '$1 ($2)')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a crisp, high-resolution custom PNG emblem logo for
 * "My Private Diary · Malosha Digital Archive" offscreen with zero external requests.
 */
function createDiaryBrandLogoPngDataUrl(): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const size = 240;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Outer rounded shield / medallion
    const r = 44;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(size - r, 0);
    ctx.quadraticCurveTo(size, 0, size, r);
    ctx.lineTo(size, size - r);
    ctx.quadraticCurveTo(size, size, size - r, size);
    ctx.lineTo(r, size);
    ctx.quadraticCurveTo(0, size, 0, size - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();

    const bgGrad = ctx.createLinearGradient(0, 0, size, size);
    bgGrad.addColorStop(0, '#0E2640');
    bgGrad.addColorStop(0.55, '#074B42');
    bgGrad.addColorStop(1, '#075E54');
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Fine gold inner frame
    ctx.strokeStyle = '#E5B84B';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, size - 28, size - 28);

    // Closed hardcover diary notebook icon inside emblem
    // Spine shadow
    ctx.fillStyle = '#06201B';
    ctx.fillRect(54, 46, 20, 148);

    // Notebook front cover
    ctx.fillStyle = '#FCF9F2';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(70, 46, 112, 148, [4, 14, 14, 4]) : ctx.rect(70, 46, 112, 148);
    ctx.fill();

    // Gold spine strip
    ctx.fillStyle = '#D97706';
    ctx.fillRect(66, 46, 12, 148);

    // Bookmark ribbon hanging at bottom
    ctx.fillStyle = '#E11D48';
    ctx.beginPath();
    ctx.moveTo(146, 194);
    ctx.lineTo(146, 218);
    ctx.lineTo(156, 210);
    ctx.lineTo(166, 218);
    ctx.lineTo(166, 194);
    ctx.closePath();
    ctx.fill();

    // Ruled lines on notebook cover / page
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 4;
    for (let ly = 84; ly <= 164; ly += 22) {
      ctx.beginPath();
      ctx.moveTo(90, ly);
      ctx.lineTo(164, ly);
      ctx.stroke();
    }

    // Gold title plate badge
    ctx.fillStyle = '#0E2640';
    ctx.fillRect(88, 62, 78, 16);
    ctx.fillStyle = '#FBBF24';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('DIARY', 127, 74);

    // Small gold lock seal circle bottom-right
    ctx.beginPath();
    ctx.arc(178, 178, 28, 0, Math.PI * 2);
    ctx.fillStyle = '#D97706';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    // Keyhole inside gold seal
    ctx.fillStyle = '#0E2640';
    ctx.beginPath();
    ctx.arc(178, 173, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(175, 177, 6, 11);

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function downloadDiaryEntryAsMarkdown(
  entry: DiaryEntry,
  headerCfg?: DiaryExportHeaderConfig
): void {
  const cfg = headerCfg || loadDiaryExportHeaderConfig();
  const catLabel = CATEGORY_LABELS[entry.category]?.en || entry.category;
  const headerBannerParts = [cfg.mainHeading.trim(), cfg.eyebrowText.trim()].filter(Boolean);
  const metaLines: string[] = [
    cfg.showHeader && headerBannerParts.length > 0 ? `> **${headerBannerParts.join(' · ')}**` : '',
    cfg.showHeader && headerBannerParts.length > 0 ? '' : '',
    `# ${entry.title}`,
    entry.subtitle ? `## ${entry.subtitle}` : '',
    '',
    `- **Category:** ${catLabel}`,
    `- **Folder:** ${entry.folderName || 'General'}`,
    `- **Date:** ${entry.entryDate}`,
    entry.mood && entry.mood !== 'none' ? `- **Mood:** ${MOOD_LABELS[entry.mood]}` : '',
    entry.location ? `- **Location:** ${entry.location}` : '',
    entry.speakerOrChair ? `- **Lead / Chair:** ${entry.speakerOrChair}` : '',
    entry.scriptureOrRef ? `- **Reference / Scripture:** ${entry.scriptureOrRef}` : '',
    entry.tags.length > 0 ? `- **Tags:** ${entry.tags.map((t) => `#${t}`).join(', ')}` : '',
    '',
    '---',
    '',
    stripInlineTags(entry.body),
  ].filter((l) => l !== undefined);

  if (entry.checklist.length > 0) {
    metaLines.push('', '## Action Items & Checklist', '');
    entry.checklist.forEach((item) => {
      metaLines.push(`- [${item.done ? 'x' : ' '}] ${item.text}`);
    });
  }

  if (entry.attachments.length > 0) {
    metaLines.push('', '## Attached Files & Media', '');
    entry.attachments.forEach((att, idx) => {
      metaLines.push(`${idx + 1}. [${att.type.toUpperCase()}] ${att.name}: ${att.url}`);
    });
  }

  const blob = new Blob([metaLines.filter(Boolean).join('\n') + '\n'], {
    type: 'text/markdown;charset=utf-8',
  });
  triggerFileDownload(blob, `${getSafeBaseName(entry)}.md`);
}

export function downloadDiaryEntryAsText(
  entry: DiaryEntry,
  headerCfg?: DiaryExportHeaderConfig
): void {
  const cfg = headerCfg || loadDiaryExportHeaderConfig();
  const catLabel = CATEGORY_LABELS[entry.category]?.en || entry.category;
  const headerBannerParts = [cfg.mainHeading.trim(), cfg.eyebrowText.trim()].filter(Boolean);
  const lines: string[] = [];
  if (cfg.showHeader) {
    lines.push('====================================================================');
    if (headerBannerParts.length > 0) {
      lines.push(`  ${headerBannerParts.join('  |  ')}`);
    }
    if (cfg.showRightMetaBox) {
      lines.push(`  Category: ${catLabel.toUpperCase()}   |   Date: ${entry.entryDate}`);
    }
    lines.push('====================================================================');
  }
  lines.push(`Title: ${entry.title}`);
  if (entry.subtitle) lines.push(`Subtitle: ${entry.subtitle}`);
  lines.push(`Folder: ${entry.folderName || 'General'}`);
  if (entry.mood && entry.mood !== 'none') lines.push(`Mood: ${MOOD_LABELS[entry.mood]}`);
  if (entry.location) lines.push(`Location: ${entry.location}`);
  if (entry.speakerOrChair) lines.push(`Chair / Speaker: ${entry.speakerOrChair}`);
  if (entry.scriptureOrRef) lines.push(`Reference / Scripture: ${entry.scriptureOrRef}`);
  lines.push('--------------------------------------------------------------------', '');

  const plainBody = normalizePdfText(entry.body.replace(/\n/g, '[[NL]]')).replace(
    /\[\[NL\]\]/g,
    '\n'
  );
  lines.push(plainBody || entry.body);

  if (entry.checklist.length > 0) {
    lines.push('', '--- ACTION ITEMS / CHECKLIST ---');
    entry.checklist.forEach((c) => {
      lines.push(`[${c.done ? 'X' : ' '}] ${c.text}`);
    });
  }

  if (entry.attachments.length > 0) {
    lines.push('', '--- ATTACHMENTS ---');
    entry.attachments.forEach((att, idx) => {
      lines.push(`${idx + 1}. (${att.type}) ${att.name} -> ${att.url}`);
    });
  }

  const blob = new Blob([lines.join('\n') + '\n'], {
    type: 'text/plain;charset=utf-8',
  });
  triggerFileDownload(blob, `${getSafeBaseName(entry)}.txt`);
}

export function downloadDiaryEntryAsWordDoc(
  entry: DiaryEntry,
  ownerName = 'Personal Owner',
  headerCfg?: DiaryExportHeaderConfig
): void {
  const cfg = headerCfg || loadDiaryExportHeaderConfig();
  const catLabel = CATEGORY_LABELS[entry.category]?.en || entry.category;
  const logoDataUrl = cfg.showLogo
    ? cfg.customLogoDataUrl || createDiaryBrandLogoPngDataUrl()
    : null;
  const resolvedOwnerText = cfg.ownerLabel.trim() || `Owner: ${ownerName}`;
  const bodyLines = stripInlineTags(entry.body).replace(/\r\n/g, '\n').split('\n');
  const htmlParts: string[] = [];

  let i = 0;
  while (i < bodyLines.length) {
    const rawLine = bodyLines[i];
    const line = rawLine.trim();
    if (!line) {
      i++;
      continue;
    }

    // Fenced code blocks
    if (line.startsWith('```') || line.startsWith('~~~')) {
      const fence = line.slice(0, 3);
      i++;
      const codeLines: string[] = [];
      while (i < bodyLines.length && !bodyLines[i].trim().startsWith(fence)) {
        codeLines.push(bodyLines[i]);
        i++;
      }
      if (i < bodyLines.length) i++;
      htmlParts.push(
        `<pre style="background:#0f172a;color:#e2e8f0;padding:12px 14px;border-radius:6px;font-family:Consolas,monospace;font-size:11px;white-space:pre-wrap;margin:12px 0;">${escapeHtml(
          codeLines.join('\n')
        )}</pre>`
      );
      continue;
    }

    // Markdown table
    if (line.startsWith('|') && line.endsWith('|')) {
      const tableRows: string[][] = [];
      while (i < bodyLines.length && bodyLines[i].trim().startsWith('|')) {
        const rowLine = bodyLines[i].trim();
        if (!/^[\|\-\s:]+$/.test(rowLine)) {
          tableRows.push(
            rowLine
              .replace(/^\||\|$/g, '')
              .split('|')
              .map((c) => c.trim())
          );
        }
        i++;
      }
      if (tableRows.length > 0) {
        htmlParts.push(
          '<table border="1" cellspacing="0" cellpadding="7" style="border-collapse:collapse;width:100%;margin:14px 0;font-size:12px;">'
        );
        tableRows.forEach((cols, rIdx) => {
          htmlParts.push('<tr>');
          cols.forEach((col) => {
            const tag = rIdx === 0 ? 'th' : 'td';
            const bg =
              rIdx === 0
                ? 'background:#0E2640;color:#ffffff;font-weight:bold;'
                : rIdx % 2 === 1
                  ? 'background:#FCFBF7;'
                  : 'background:#ffffff;';
            htmlParts.push(
              `<${tag} style="border:1px solid #cbd5e1;${bg}text-align:left;vertical-align:top;">${escapeHtml(
                col
              )}</${tag}>`
            );
          });
          htmlParts.push('</tr>');
        });
        htmlParts.push('</table>');
      }
      continue;
    }

    if (line.startsWith('## ')) {
      htmlParts.push(
        `<h2 style="color:#0E2640;border-bottom:1.5px solid #e2e8f0;padding-bottom:4px;margin-top:18px;font-family:Georgia,serif;">${escapeHtml(
          line.slice(3)
        )}</h2>`
      );
    } else if (line.startsWith('### ')) {
      htmlParts.push(
        `<h3 style="color:#075E54;margin-top:14px;font-family:Calibri,Arial,sans-serif;">${escapeHtml(
          line.slice(4)
        )}</h3>`
      );
    } else if (line.startsWith('>')) {
      htmlParts.push(
        `<div style="border:1px solid #d1fae5;background:#f0fdf4;padding:10px 14px;margin:10px 0;font-style:italic;color:#1e293b;">${escapeHtml(
          line.replace(/^>\s*/, '')
        )}</div>`
      );
    } else if (/^[-*•]\s+/.test(line)) {
      htmlParts.push(
        `<p style="margin:4px 0 4px 18px;line-height:1.6;">&#8226; ${escapeHtml(
          line.replace(/^[-*•]\s+/, '')
        )}</p>`
      );
    } else {
      const imgMatch = line.match(/^!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)$/i);
      if (imgMatch) {
        htmlParts.push(
          `<p style="text-align:center;margin:14px 0;"><img src="${escapeHtml(
            imgMatch[2]
          )}" style="max-width:520px;height:auto;border:1px solid #e2e8f0;" /><br/><small style="color:#64748b;">${escapeHtml(
            imgMatch[1] || ''
          )}</small></p>`
        );
      } else {
        htmlParts.push(
          `<p style="line-height:1.68;margin:7px 0;color:#1e293b;">${escapeHtml(line)}</p>`
        );
      }
    }
    i++;
  }

  const checklistHtml =
    entry.checklist.length > 0
      ? `<h2 style="color:#0E2640;border-bottom:1.5px solid #e2e8f0;padding-bottom:4px;margin-top:20px;font-family:Georgia,serif;">Action Items &amp; Checklist</h2><table cellspacing="0" cellpadding="5" style="width:100%;border-collapse:collapse;">${entry.checklist
          .map(
            (c) =>
              `<tr><td style="border-bottom:1px solid #f1f5f9;font-size:12px;">${
                c.done ? '&#9745;' : '&#9744;'
              } &nbsp;${escapeHtml(c.text)}</td></tr>`
          )
          .join('')}</table>`
      : '';

  const attachmentsHtml =
    entry.attachments.length > 0
      ? `<h2 style="color:#0E2640;border-bottom:1.5px solid #e2e8f0;padding-bottom:4px;margin-top:20px;font-family:Georgia,serif;">Attached Media &amp; Files (${entry.attachments.length})</h2><ul>${entry.attachments
          .map(
            (a) =>
              `<li style="margin:4px 0;font-size:12px;"><strong>[${escapeHtml(
                a.type.toUpperCase()
              )}]</strong> ${escapeHtml(a.name)} &mdash; <a href="${escapeHtml(a.url)}">${escapeHtml(
                a.url
              )}</a></li>`
          )
          .join('')}</ul>`
      : '';

  const wordHeaderHtml = cfg.showHeader
    ? `<table cellspacing="0" cellpadding="0" style="width:100%;background:${escapeHtml(
        cfg.primaryColorHex
      )};border-bottom:4px solid ${escapeHtml(cfg.accentColorHex)};margin-bottom:18px;">
    <tr>
      ${
        logoDataUrl
          ? `<td style="padding:16px 20px;vertical-align:middle;width:62px;"><img src="${logoDataUrl}" width="52" height="52" alt="Header Logo" style="display:block;border-radius:10px;object-fit:cover;" /></td>`
          : ''
      }
      <td style="padding:16px ${logoDataUrl ? '12px 16px 0' : '20px'};vertical-align:middle;">
        ${
          cfg.eyebrowText.trim()
            ? `<p style="margin:0;font-size:10px;letter-spacing:1.6px;color:#FBBF24;font-weight:bold;text-transform:uppercase;">${escapeHtml(
                cfg.eyebrowText.trim()
              )}</p>`
            : ''
        }
        ${
          cfg.mainHeading.trim()
            ? `<p style="margin:2px 0 0;font-size:20px;font-family:Georgia,serif;color:#ffffff;font-weight:bold;">${escapeHtml(
                cfg.mainHeading.trim()
              )}</p>`
            : ''
        }
        ${
          cfg.showOwnerLine && resolvedOwnerText
            ? `<p style="margin:3px 0 0;font-size:11px;color:#CBD5E1;">${escapeHtml(resolvedOwnerText)}</p>`
            : ''
        }
      </td>
      ${
        cfg.showRightMetaBox
          ? `<td style="padding:16px 20px;vertical-align:middle;text-align:right;">
        <p style="margin:0;font-size:11px;color:#A7F3D0;font-weight:bold;text-transform:uppercase;">${escapeHtml(
          catLabel
        )}</p>
        <p style="margin:3px 0 0;font-size:11px;color:#CBD5E1;">${escapeHtml(
          entry.entryDate
        )}</p>
      </td>`
          : ''
      }
    </tr>
  </table>`
    : '';

  const wordFooterHtml = cfg.footerText.trim()
    ? `<div style="margin-top:28px;border-top:1px solid #cbd5e1;padding-top:10px;font-size:10.5px;color:#64748b;text-align:center;">
    ${escapeHtml(cfg.footerText.trim())} (${escapeHtml(entry.fileName)})
  </div>`
    : '';

  const docHtml = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${escapeHtml(entry.title)}</title></head>
<body style="font-family:Calibri,Arial,sans-serif;color:#1e293b;max-width:760px;margin:20px auto;background:#ffffff;">
  ${wordHeaderHtml}

  <!-- Document Title & Metadata Summary -->
  <div style="border:1px solid #e2e8f0;background:#FCF9F2;padding:16px 20px;margin-bottom:18px;">
    <h1 style="margin:0 0 6px;color:#0E2640;font-family:Georgia,serif;font-size:22px;">${escapeHtml(
      entry.title
    )}</h1>
    ${
      entry.subtitle
        ? `<p style="margin:0 0 10px;color:#475569;font-style:italic;font-size:13px;">${escapeHtml(
            entry.subtitle
          )}</p>`
        : ''
    }
    <p style="font-size:11.5px;color:#475569;margin:0;line-height:1.6;">
      <strong>Folder:</strong> ${escapeHtml(entry.folderName || 'General')}
      &nbsp;&middot;&nbsp; <strong>Date:</strong> ${escapeHtml(entry.entryDate)}
      ${cfg.showOwnerLine ? `&nbsp;&middot;&nbsp; <strong>Owner:</strong> ${escapeHtml(ownerName)}` : ''}
      ${
        entry.mood && entry.mood !== 'none'
          ? `&nbsp;&middot;&nbsp; <strong>Mood:</strong> ${escapeHtml(MOOD_LABELS[entry.mood])}`
          : ''
      }
      ${entry.location ? `<br/><strong>Location:</strong> ${escapeHtml(entry.location)}` : ''}
      ${
        entry.speakerOrChair
          ? `&nbsp;&middot;&nbsp; <strong>Chair/Speaker:</strong> ${escapeHtml(entry.speakerOrChair)}`
          : ''
      }
      ${
        entry.scriptureOrRef
          ? `&nbsp;&middot;&nbsp; <strong>Reference:</strong> ${escapeHtml(entry.scriptureOrRef)}`
          : ''
      }
    </p>
  </div>

  ${htmlParts.join('\n')}
  ${checklistHtml}
  ${attachmentsHtml}

  ${wordFooterHtml}
</body></html>`;

  const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword;charset=utf-8' });
  triggerFileDownload(blob, `${getSafeBaseName(entry)}.doc`);
}

interface LoadedPdfImg {
  dataUrl: string;
  width: number;
  height: number;
}

async function fetchPdfImage(url: string): Promise<LoadedPdfImg | null> {
  try {
    const target = optimizeCloudinaryPhotoUrl(url) || url;
    const res = await fetch(target, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      return await new Promise<LoadedPdfImg | null>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const natW = img.naturalWidth || img.width;
          const natH = img.naturalHeight || img.height;
          if (!natW || !natH) {
            resolve(null);
            return;
          }
          const scale = Math.min(1, 1200 / Math.max(natW, natH));
          const w = Math.max(1, Math.round(natW * scale));
          const h = Math.max(1, Math.round(natH * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.88), width: w, height: h });
        };
        img.onerror = () => resolve(null);
        img.src = objUrl;
      });
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

async function normalizeCustomLogoForPdf(dataUrl: string): Promise<string | null> {
  if (!dataUrl || typeof document === 'undefined') return null;
  try {
    return await new Promise<string | null>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const natW = img.naturalWidth || img.width;
        const natH = img.naturalHeight || img.height;
        if (!natW || !natH) {
          resolve(null);
          return;
        }
        const size = 240;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        const scale = Math.min(size / natW, size / natH);
        const w = natW * scale;
        const h = natH * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  } catch {
    return null;
  }
}

export async function downloadDiaryEntryAsPdf(
  entry: DiaryEntry,
  ownerName = 'Personal Owner',
  headerCfg?: DiaryExportHeaderConfig
): Promise<void> {
  const cfg = headerCfg || loadDiaryExportHeaderConfig();
  const primaryRgb = hexToRgbTuple(cfg.primaryColorHex, [14, 38, 64]);
  const accentRgb = hexToRgbTuple(cfg.accentColorHex, [217, 119, 6]);

  const imageUrls = new Set<string>();
  entry.attachments
    .filter((a) => a.type === 'image' && a.url.startsWith('https://'))
    .forEach((a) => imageUrls.add(a.url));
  entry.body.split('\n').forEach((line) => {
    const m = line.trim().match(/^!\[[^\]]*\]\((https:\/\/[^\s)]+)\)$/i);
    if (m?.[1]) imageUrls.add(m[1]);
  });

  const imgCache = new Map<string, LoadedPdfImg | null>();
  const [customLogoPng] = await Promise.all([
    cfg.showHeader && cfg.showLogo && cfg.customLogoDataUrl
      ? normalizeCustomLogoForPdf(cfg.customLogoDataUrl)
      : Promise.resolve(null),
    ...Array.from(imageUrls)
      .slice(0, 12)
      .map(async (u) => {
        imgCache.set(u, await fetchPdfImage(u));
      }),
  ]);

  const logoDataUrl = cfg.showHeader && cfg.showLogo
    ? customLogoPng || createDiaryBrandLogoPngDataUrl()
    : null;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const maxW = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 19;
  const catLabel = CATEGORY_LABELS[entry.category]?.en || entry.category;

  let y = 18;

  if (cfg.showHeader) {
    // === CUSTOMIZABLE MASTHEAD HEADER WITH OPTIONAL LOGO (PAGE 1) ===
    const headerHeight = 28;
    doc.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
    doc.rect(0, 0, pageWidth, headerHeight, 'F');
    doc.setFillColor(7, 94, 84);
    doc.rect(0, 0, 6, headerHeight, 'F');
    doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.rect(0, headerHeight, pageWidth, 1.4, 'F');

    let textStartX = marginX;
    if (logoDataUrl) {
      doc.addImage(logoDataUrl, 'PNG', marginX, 5.5, 17, 17);
      textStartX = marginX + 21;
    }

    const eyebrowClean = normalizePdfText(cfg.eyebrowText);
    const headingClean = normalizePdfText(cfg.mainHeading);
    const ownerClean = cfg.showOwnerLine
      ? normalizePdfText(cfg.ownerLabel.trim() || `Owner: ${ownerName}`)
      : '';

    const textMaxWidth = cfg.showRightMetaBox ? pageWidth - textStartX - marginX - 62 : pageWidth - textStartX - marginX;

    if (eyebrowClean) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(251, 191, 36);
      doc.text(eyebrowClean.slice(0, 64), textStartX, 11);
    }

    if (headingClean) {
      doc.setFont('times', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(255, 255, 255);
      const headingY = eyebrowClean ? 18.5 : 15;
      const headLines = doc.splitTextToSize(headingClean, Math.max(40, textMaxWidth)) as string[];
      doc.text(headLines[0] || '', textStartX, headingY);
    }

    if (ownerClean) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(203, 213, 225);
      doc.text(ownerClean.slice(0, 56), textStartX, 23.8);
    }

    if (cfg.showRightMetaBox) {
      doc.setFillColor(7, 75, 66);
      doc.roundedRect(pageWidth - marginX - 58, 5.5, 58, 17, 2, 2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(167, 243, 208);
      doc.text(normalizePdfText(catLabel.toUpperCase()), pageWidth - marginX - 3, 11.5, {
        align: 'right',
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      doc.text(normalizePdfText(`Date: ${entry.entryDate}`), pageWidth - marginX - 3, 16.5, {
        align: 'right',
      });
      doc.setFontSize(7);
      doc.setTextColor(226, 232, 240);
      doc.text(normalizePdfText(`Folder: ${entry.folderName || 'General'}`).slice(0, 28), pageWidth - marginX - 3, 20.8, {
        align: 'right',
      });
    }

    y = 38;
  }

  const contHeaderLabel = normalizePdfText(cfg.mainHeading).toUpperCase();

  const ensureSpace = (needed: number) => {
    if (y + needed <= bottomLimit) return;
    doc.addPage();
    if (cfg.showHeader) {
      doc.setFillColor(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
      doc.rect(0, 0, pageWidth, 10, 'F');
      doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
      doc.rect(0, 10, pageWidth, 0.7, 'F');
      if (logoDataUrl) {
        doc.addImage(logoDataUrl, 'PNG', marginX, 1.8, 6.4, 6.4);
      }
      if (contHeaderLabel) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(255, 255, 255);
        doc.text(contHeaderLabel.slice(0, 42), logoDataUrl ? marginX + 9 : marginX, 6.4);
      }
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(203, 213, 225);
      doc.text(
        normalizePdfText(`${entry.title}  ·  ${entry.entryDate}`).slice(0, 58),
        pageWidth - marginX,
        6.4,
        { align: 'right' }
      );
      y = 19;
      return;
    }
    y = 16;
  };

  // === TITLE & NOTEBOOK METADATA CARD ===
  doc.setFont('times', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(14, 38, 64);
  const titleLines = doc.splitTextToSize(normalizePdfText(entry.title), maxW) as string[];
  for (const tl of titleLines) {
    ensureSpace(8);
    doc.text(tl, marginX, y);
    y += 7.2;
  }

  if (entry.subtitle) {
    doc.setFont('times', 'italic');
    doc.setFontSize(11);
    doc.setTextColor(71, 85, 105);
    const subLines = doc.splitTextToSize(normalizePdfText(entry.subtitle), maxW) as string[];
    for (const sl of subLines) {
      ensureSpace(6);
      doc.text(sl, marginX, y);
      y += 5.2;
    }
  }

  const contextDetails: string[] = [];
  if (entry.mood && entry.mood !== 'none') contextDetails.push(`Mood: ${MOOD_LABELS[entry.mood]}`);
  if (entry.location) contextDetails.push(`Location: ${entry.location}`);
  if (entry.speakerOrChair) contextDetails.push(`Chair/Speaker: ${entry.speakerOrChair}`);
  if (entry.scriptureOrRef) contextDetails.push(`Ref: ${entry.scriptureOrRef}`);
  if (entry.tags.length > 0) contextDetails.push(`Tags: ${entry.tags.map((t) => `#${t}`).join(' ')}`);

  if (contextDetails.length > 0) {
    y += 1.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(7, 94, 84);
    const ctxLines = doc.splitTextToSize(normalizePdfText(contextDetails.join('   ·   ')), maxW) as string[];
    for (const cl of ctxLines) {
      ensureSpace(5);
      doc.text(cl, marginX, y);
      y += 4.5;
    }
  }

  y += 2.5;
  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(0.45);
  doc.line(marginX, y, marginX + 26, y);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(marginX + 26, y, pageWidth - marginX, y);
  y += 7;

  // === BODY PARSING ===
  const rawLines = entry.body.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  while (i < rawLines.length) {
    const rawLine = rawLines[i];
    const trimmed = rawLine.trim();
    if (!trimmed) {
      y += 2.5;
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      const fence = trimmed.slice(0, 3);
      i++;
      const codeLines: string[] = [];
      while (i < rawLines.length && !rawLines[i].trim().startsWith(fence)) {
        codeLines.push(rawLines[i]);
        i++;
      }
      if (i < rawLines.length) i++;
      const wrappedCode: string[] = [];
      codeLines.forEach((cl) => {
        const parts = doc.splitTextToSize(cl || ' ', maxW - 8) as string[];
        wrappedCode.push(...parts);
      });
      if (wrappedCode.length > 0) {
        const boxH = Math.min(wrappedCode.length * 4.4 + 6, bottomLimit - y);
        ensureSpace(Math.min(wrappedCode.length * 4.4 + 6, 40));
        doc.setFillColor(241, 245, 249);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(marginX, y - 3.5, maxW, Math.max(10, boxH), 1.5, 1.5, 'FD');
        doc.setFont('courier', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        for (const wc of wrappedCode) {
          ensureSpace(5);
          doc.text(wc, marginX + 4, y);
          y += 4.4;
        }
        y += 4;
      }
      continue;
    }

    // Markdown Table with wrapped multi-line cell text
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const tableRows: string[][] = [];
      while (i < rawLines.length && rawLines[i].trim().startsWith('|')) {
        const rowRaw = rawLines[i].trim();
        if (!/^[\|\-\s:]+$/.test(rowRaw)) {
          tableRows.push(
            rowRaw
              .replace(/^\||\|$/g, '')
              .split('|')
              .map((c) => normalizePdfText(c))
          );
        }
        i++;
      }
      if (tableRows.length > 0) {
        const colCount = Math.max(...tableRows.map((r) => r.length), 1);
        const colW = maxW / colCount;
        tableRows.forEach((cols, rIdx) => {
          doc.setFont('helvetica', rIdx === 0 ? 'bold' : 'normal');
          doc.setFontSize(8.5);
          const wrappedCells = Array.from({ length: colCount }, (_, c) =>
            doc.splitTextToSize(cols[c] || '', Math.max(12, colW - 4)) as string[]
          );
          const maxLineCount = Math.max(...wrappedCells.map((wc) => wc.length), 1);
          const rowHeight = maxLineCount * 4.3 + 3.2;
          ensureSpace(rowHeight + 1);

          if (rIdx === 0) {
            doc.setFillColor(14, 38, 64);
            doc.rect(marginX, y - 3.8, maxW, rowHeight, 'F');
            doc.setTextColor(255, 255, 255);
          } else {
            doc.setFillColor(rIdx % 2 === 1 ? 252 : 255, rIdx % 2 === 1 ? 249 : 255, rIdx % 2 === 1 ? 242 : 255);
            doc.rect(marginX, y - 3.8, maxW, rowHeight, 'F');
            doc.setDrawColor(203, 213, 225);
            doc.rect(marginX, y - 3.8, maxW, rowHeight, 'S');
            for (let c = 1; c < colCount; c++) {
              doc.line(marginX + c * colW, y - 3.8, marginX + c * colW, y - 3.8 + rowHeight);
            }
            doc.setTextColor(30, 41, 59);
          }

          for (let c = 0; c < colCount; c++) {
            wrappedCells[c].forEach((lineStr, lIdx) => {
              doc.text(lineStr, marginX + c * colW + 2, y + lIdx * 4.3);
            });
          }
          y += rowHeight;
        });
        y += 3.5;
      }
      continue;
    }

    // Inline image
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)$/i);
    if (imgMatch) {
      const loaded = imgCache.get(imgMatch[2].trim());
      if (loaded) {
        const ratio = Math.min((maxW - 10) / loaded.width, 95 / loaded.height);
        const drawW = Math.max(24, loaded.width * ratio);
        const drawH = Math.max(18, loaded.height * ratio);
        ensureSpace(drawH + 6);
        doc.addImage(loaded.dataUrl, 'JPEG', marginX, y, drawW, drawH);
        y += drawH + 4;
      }
      i++;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      ensureSpace(10);
      y += 2.5;
      doc.setFont('times', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(14, 38, 64);
      const hLines = doc.splitTextToSize(normalizePdfText(trimmed.slice(3)), maxW) as string[];
      for (const hl of hLines) {
        ensureSpace(6);
        doc.text(hl, marginX, y);
        y += 5.8;
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y - 2, marginX + 42, y - 2);
      y += 2;
      i++;
      continue;
    }

    if (trimmed.startsWith('### ')) {
      ensureSpace(8);
      y += 1;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.8);
      doc.setTextColor(7, 94, 84);
      const shLines = doc.splitTextToSize(normalizePdfText(trimmed.slice(4)), maxW) as string[];
      for (const shl of shLines) {
        ensureSpace(5.5);
        doc.text(shl, marginX, y);
        y += 5.2;
      }
      i++;
      continue;
    }

    if (trimmed.startsWith('>')) {
      ensureSpace(8);
      doc.setFont('times', 'italic');
      doc.setFontSize(10.5);
      doc.setTextColor(51, 65, 85);
      const qLines = doc.splitTextToSize(normalizePdfText(trimmed.slice(1)), maxW - 10) as string[];
      for (const ql of qLines) {
        ensureSpace(5.5);
        doc.setFillColor(240, 253, 244);
        doc.rect(marginX, y - 3.8, maxW, 5.4, 'F');
        doc.setFillColor(7, 94, 84);
        doc.rect(marginX, y - 3.8, 1.4, 5.4, 'F');
        doc.text(ql, marginX + 5, y);
        y += 5.4;
      }
      y += 2;
      i++;
      continue;
    }

    const cleanPara = normalizePdfText(trimmed);
    if (cleanPara) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(30, 41, 59);
      const pLines = doc.splitTextToSize(cleanPara, maxW) as string[];
      for (const pl of pLines) {
        ensureSpace(5.4);
        doc.text(pl, marginX, y);
        y += 5.1;
      }
      y += 1.5;
    }
    i++;
  }

  // Checklist section
  if (entry.checklist.length > 0) {
    ensureSpace(14);
    y += 4;
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(14, 38, 64);
    doc.text('Action Items & Checklist', marginX, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.8);
    doc.setTextColor(30, 41, 59);
    entry.checklist.forEach((c) => {
      const line = `[${c.done ? 'X' : ' '}]  ${normalizePdfText(c.text)}`;
      const cLines = doc.splitTextToSize(line, maxW - 4) as string[];
      cLines.forEach((cl) => {
        ensureSpace(5.5);
        doc.text(cl, marginX + 2, y);
        y += 5;
      });
    });
  }

  // Attached photos gallery in PDF
  const attachedPhotos = entry.attachments.filter((a) => a.type === 'image');
  if (attachedPhotos.length > 0) {
    ensureSpace(14);
    y += 5;
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(14, 38, 64);
    doc.text(`Attached Photos (${attachedPhotos.length})`, marginX, y);
    y += 6;
    for (const photo of attachedPhotos) {
      const loaded = imgCache.get(photo.url);
      if (loaded) {
        const ratio = Math.min((maxW - 10) / loaded.width, 85 / loaded.height);
        const drawW = Math.max(24, loaded.width * ratio);
        const drawH = Math.max(18, loaded.height * ratio);
        ensureSpace(drawH + 10);
        doc.addImage(loaded.dataUrl, 'JPEG', marginX, y, drawW, drawH);
        y += drawH + 3.5;
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(normalizePdfText(photo.name).slice(0, 75), marginX, y);
        y += 5;
      }
    }
  }

  // Other attachments index (videos, audio, documents)
  const otherAtts = entry.attachments.filter((a) => a.type !== 'image');
  if (otherAtts.length > 0) {
    ensureSpace(12);
    y += 4;
    doc.setFont('times', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(14, 38, 64);
    doc.text(`Attached Media & Documents (${otherAtts.length})`, marginX, y);
    y += 5.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    otherAtts.forEach((att, idx) => {
      const line = normalizePdfText(`${idx + 1}. [${att.type.toUpperCase()}] ${att.name}: ${att.url}`);
      const aLines = doc.splitTextToSize(line, maxW) as string[];
      aLines.forEach((al) => {
        ensureSpace(4.8);
        doc.text(al, marginX + 2, y);
        y += 4.5;
      });
    });
  }

  // Custom Footer on every page
  const totalPages = doc.getNumberOfPages();
  const cleanFooter = normalizePdfText(cfg.footerText);
  if (cleanFooter || cfg.showPageNumbers) {
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
      if (cleanFooter) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(7, 94, 84);
        doc.text(cleanFooter.slice(0, 72), marginX, pageHeight - 8);
      }
      if (cfg.showPageNumbers) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 8, {
          align: 'right',
        });
      }
    }
  }

  doc.save(`${getSafeBaseName(entry)}.pdf`);
}

export function exportAllDiaryEntriesAsJsonBackup(
  entries: DiaryEntry[],
  ownerName = 'Member'
): void {
  const payload = {
    app: 'Malosha Mchart - My Private Diary Backup',
    exportedAt: new Date().toISOString(),
    ownerName,
    totalEntries: entries.length,
    entries: entries.map((e) => ({
      title: e.title,
      subtitle: e.subtitle || '',
      category: e.category,
      folderName: e.folderName,
      fileName: e.fileName,
      body: e.body,
      mood: e.mood,
      entryDate: e.entryDate,
      location: e.location || '',
      speakerOrChair: e.speakerOrChair || '',
      scriptureOrRef: e.scriptureOrRef || '',
      tags: e.tags,
      attachments: e.attachments,
      checklist: e.checklist,
      isPinned: e.isPinned,
      isFavorite: e.isFavorite,
    })),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const dateStr = new Date().toISOString().slice(0, 10);
  triggerFileDownload(blob, `my-private-diary-backup-${dateStr}.json`);
}

export interface ImportedDiaryDraft {
  title: string;
  subtitle?: string;
  category: DiaryCategory;
  folderName: string;
  body: string;
  entryDate: string;
  location?: string;
  speakerOrChair?: string;
  scriptureOrRef?: string;
}

export async function parseImportedTextOrMarkdownFile(
  file: File
): Promise<ImportedDiaryDraft> {
  const text = await file.text();
  const cleanTitle = (file.name || 'Imported File')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim()
    .slice(0, 140);

  return {
    title: cleanTitle || 'Imported Diary Entry',
    category: 'notes',
    folderName: 'Imported Files',
    body: text.slice(0, 50000),
    entryDate: new Date().toISOString().slice(0, 10),
  };
}
