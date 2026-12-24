import React from 'react';
import {
  deriveCloudinaryVideoThumbnail,
  optimizeCloudinaryPhotoUrl,
  optimizeCloudinaryVideoPlaybackUrl,
} from '../services/cloudinaryService';
import { KijiweniFontStyle, getKijiweniFontMeta } from '../types';
import { parseEditorialBlocks, parseStandaloneMediaToken } from '../utils/editorialFormatter';

interface RichTextProps {
  content: string;
  className?: string;
  fontStyle?: KijiweniFontStyle;
  scholarly?: boolean;
  posterCardFrame?: boolean;
  autoStructureParagraphs?: boolean;
  onMentionClick?: (username: string) => void;
  onGroupInviteClick?: (inviteCode: string) => void;
}

const INLINE_TOKEN_PATTERN =
  /(\[color=#[0-9a-fA-F]{3,6}\].+?\[\/color\]|\[bg=#[0-9a-fA-F]{3,6}\].+?\[\/bg\]|\[u\].+?\[\/u\]|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|https?:\/\/[^\s<>"']+|www\.[^\s<>"']+\.[^\s<>"']+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|@[a-zA-Z0-9_]{3,24}\b)/gi;

function splitTrailingPunctuation(raw: string): { core: string; trailing: string } {
  let core = raw;
  let trailing = '';
  while (core.length > 0 && /[.,;:!?)]$/.test(core)) {
    const last = core[core.length - 1];
    if (last === ')') {
      const opens = (core.match(/\(/g) || []).length;
      const closes = (core.match(/\)/g) || []).length;
      if (closes <= opens) break;
    }
    trailing = last + trailing;
    core = core.slice(0, -1);
  }
  return { core, trailing };
}

function toSafeHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  const normalized = /^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function extractFirstUrl(text?: string): string | null {
  if (!text) return null;
  const match = text.match(/(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+\.[^\s<>"']+)/i);
  if (!match) return null;
  const { core } = splitTrailingPunctuation(match[0]);
  return toSafeHref(core);
}

function parseInAppLinkTarget(
  rawHref: string
): { type: 'group'; code: string } | { type: 'username'; username: string } | null {
  try {
    const parsed = new URL(rawHref);
    const currentHost = typeof window !== 'undefined' ? window.location.host : '';
    const isSameOrAppHost =
      !currentHost ||
      parsed.host === currentHost ||
      parsed.hostname.endsWith('.web.app') ||
      parsed.hostname.endsWith('.firebaseapp.com') ||
      parsed.hostname.endsWith('.run.app');
    if (!isSameOrAppHost) return null;

    const gParam = parsed.searchParams.get('g')?.trim();
    if (gParam && /^[a-zA-Z0-9_-]{3,40}$/.test(gParam)) {
      return { type: 'group', code: gParam };
    }
    const gPath = parsed.pathname.match(/^\/g\/([a-zA-Z0-9_-]{3,40})\/?$/i);
    if (gPath?.[1]) {
      return { type: 'group', code: gPath[1] };
    }

    const uParam = parsed.searchParams.get('u')?.trim().replace(/^@+/, '').toLowerCase();
    if (uParam && /^[a-z0-9_]{3,24}$/.test(uParam)) {
      return { type: 'username', username: uParam };
    }
    const uPath = parsed.pathname.match(/^\/u\/([a-zA-Z0-9_]{3,24})\/?$/i);
    if (uPath?.[1]) {
      return { type: 'username', username: uPath[1].toLowerCase() };
    }
  } catch {
    // Ignore malformed URLs
  }
  return null;
}

export function renderLinkedInline(
  text: string,
  onMentionClick?: (username: string) => void,
  onGroupInviteClick?: (inviteCode: string) => void
): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = new RegExp(INLINE_TOKEN_PATTERN.source, 'gi');
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];

    const colorMatch = token.match(/^\[color=(#[0-9a-fA-F]{3,6})\](.+)\[\/color\]$/i);
    const bgMatch = token.match(/^\[bg=(#[0-9a-fA-F]{3,6})\](.+)\[\/bg\]$/i);
    const uMatch = token.match(/^\[u\](.+)\[\/u\]$/i);

    if (colorMatch) {
      tokens.push(
        <span key={keyIdx++} style={{ color: colorMatch[1] }} className="font-medium">
          {renderLinkedInline(colorMatch[2], onMentionClick, onGroupInviteClick)}
        </span>
      );
    } else if (bgMatch) {
      tokens.push(
        <mark
          key={keyIdx++}
          style={{ backgroundColor: bgMatch[1] }}
          className="rounded px-1 py-0.5 text-slate-900"
        >
          {renderLinkedInline(bgMatch[2], onMentionClick, onGroupInviteClick)}
        </mark>
      );
    } else if (uMatch) {
      tokens.push(
        <span key={keyIdx++} className="underline decoration-2 underline-offset-2">
          {renderLinkedInline(uMatch[1], onMentionClick, onGroupInviteClick)}
        </span>
      );
    } else if (token.startsWith('[') && token.includes('](') && token.endsWith(')')) {
      const splitIdx = token.indexOf('](');
      const label = token.slice(1, splitIdx);
      const rawUrl = token.slice(splitIdx + 2, -1);
      const safeHref = toSafeHref(rawUrl);
      if (safeHref) {
        const inAppTarget = parseInAppLinkTarget(safeHref);
        if (inAppTarget?.type === 'group' && onGroupInviteClick) {
          tokens.push(
            <button
              key={keyIdx++}
              type="button"
              data-message-menu-trigger="true"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onGroupInviteClick(inAppTarget.code);
              }}
              className="inline text-left font-semibold text-[#007B5F] underline decoration-[#007B5F]/50 underline-offset-2 break-words hover:text-[#075E54]"
            >
              {label}
            </button>
          );
        } else if (inAppTarget?.type === 'username' && onMentionClick) {
          tokens.push(
            <button
              key={keyIdx++}
              type="button"
              data-message-menu-trigger="true"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onMentionClick(inAppTarget.username);
              }}
              className="inline text-left font-semibold text-[#007B5F] underline decoration-[#007B5F]/50 underline-offset-2 break-words hover:text-[#075E54]"
            >
              {label}
            </button>
          );
        } else {
          tokens.push(
            <a
              key={keyIdx++}
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#1D4E89] underline decoration-[#1D4E89]/50 underline-offset-2 break-words hover:text-[#163A5F]"
            >
              {label}
            </a>
          );
        }
      } else {
        tokens.push(token);
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={keyIdx++} className="font-bold text-[#0B0F14]">
          {renderLinkedInline(token.slice(2, -2), onMentionClick, onGroupInviteClick)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={keyIdx++} className="italic text-[#0B0F14]">
          {renderLinkedInline(token.slice(1, -1), onMentionClick, onGroupInviteClick)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={keyIdx++}
          className="rounded bg-[#E5EBF2] px-1.5 py-0.5 font-mono text-[0.85em] text-[#0F1419] break-words [overflow-wrap:anywhere]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (/^(https?:\/\/|www\.)/i.test(token)) {
      const { core, trailing } = splitTrailingPunctuation(token);
      const safeHref = toSafeHref(core);
      if (safeHref) {
        const inAppTarget = parseInAppLinkTarget(safeHref);
        if (inAppTarget?.type === 'group' && onGroupInviteClick) {
          tokens.push(
            <button
              key={keyIdx++}
              type="button"
              data-message-menu-trigger="true"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onGroupInviteClick(inAppTarget.code);
              }}
              className="inline text-left font-medium text-[#007B5F] underline decoration-[#007B5F]/50 underline-offset-2 break-all hover:text-[#075E54]"
            >
              {core}
            </button>
          );
        } else if (inAppTarget?.type === 'username' && onMentionClick) {
          tokens.push(
            <button
              key={keyIdx++}
              type="button"
              data-message-menu-trigger="true"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onMentionClick(inAppTarget.username);
              }}
              className="inline text-left font-medium text-[#007B5F] underline decoration-[#007B5F]/50 underline-offset-2 break-all hover:text-[#075E54]"
            >
              {core}
            </button>
          );
        } else {
          tokens.push(
            <a
              key={keyIdx++}
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#1D4E89] underline decoration-[#1D4E89]/50 underline-offset-2 break-all hover:text-[#163A5F]"
            >
              {core}
            </a>
          );
        }
        if (trailing) tokens.push(trailing);
      } else {
        tokens.push(token);
      }
    } else if (token.startsWith('@')) {
      const handle = token.slice(1).toLowerCase();
      if (onMentionClick) {
        tokens.push(
          <button
            key={keyIdx++}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMentionClick(handle);
            }}
            className="inline font-semibold text-[#008069] underline decoration-[#008069]/40 underline-offset-2 hover:text-[#075E54]"
          >
            @{handle}
          </button>
        );
      } else {
        tokens.push(
          <span key={keyIdx++} className="font-semibold text-[#008069]">
            @{handle}
          </span>
        );
      }
    } else if (token.includes('@')) {
      const { core, trailing } = splitTrailingPunctuation(token);
      tokens.push(
        <a
          key={keyIdx++}
          href={`mailto:${core}`}
          className="font-medium text-[#1D4E89] underline decoration-[#1D4E89]/50 underline-offset-2 break-all hover:text-[#163A5F]"
        >
          {core}
        </a>
      );
      if (trailing) tokens.push(trailing);
    } else {
      tokens.push(token);
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

export const LinkedText: React.FC<{
  text: string;
  className?: string;
  onMentionClick?: (username: string) => void;
  onGroupInviteClick?: (inviteCode: string) => void;
}> = ({ text, className = '', onMentionClick, onGroupInviteClick }) => (
  <span className={className}>
    {renderLinkedInline(text, onMentionClick, onGroupInviteClick)}
  </span>
);

export const RichText: React.FC<RichTextProps> = ({
  content,
  className = '',
  fontStyle,
  scholarly = false,
  posterCardFrame = false,
  autoStructureParagraphs = false,
  onMentionClick,
}) => {
  const fontMeta = getKijiweniFontMeta(fontStyle);

  if (autoStructureParagraphs) {
    const parsedBlocks = parseEditorialBlocks(content, {
      compactThreshold: 230,
      minSplitSentences: 3,
      promoteKeyValues: true,
      promoteStandaloneQuotes: true,
    });
    const renderedBlocks = parsedBlocks.map((block, idx) => {
      if (block.type === 'divider') {
        return <hr key={`ed-hr-${idx}`} className="my-4 border-slate-200" />;
      }
      if (block.type === 'h2') {
        return (
          <h3
            key={`ed-h2-${idx}`}
            className="mt-4 mb-1.5 font-display text-[17.5px] font-bold leading-[1.3] tracking-[-0.015em] text-[#0F172A]"
          >
            {renderLinkedInline(block.text, onMentionClick)}
          </h3>
        );
      }
      if (block.type === 'h3') {
        return (
          <h4
            key={`ed-h3-${idx}`}
            className="mt-3.5 mb-1 font-sans text-[15px] font-bold leading-[1.35] text-[#0F172A]"
          >
            {renderLinkedInline(block.text, onMentionClick)}
          </h4>
        );
      }
      if (block.type === 'bullets') {
        return (
          <ul
            key={`ed-ul-${idx}`}
            className="my-3 list-disc space-y-1.5 pl-5 font-normal leading-[1.62] text-[#334155]"
          >
            {block.items.map((item, i) => (
              <li key={i}>{renderLinkedInline(item, onMentionClick)}</li>
            ))}
          </ul>
        );
      }
      if (block.type === 'numbered') {
        return (
          <ol
            key={`ed-ol-${idx}`}
            className="my-3 list-decimal space-y-1.5 pl-5 font-normal leading-[1.62] text-[#334155]"
          >
            {block.items.map((item, i) => (
              <li key={i}>{renderLinkedInline(item.text, onMentionClick)}</li>
            ))}
          </ol>
        );
      }
      if (block.type === 'quote') {
        return (
          <blockquote
            key={`ed-q-${idx}`}
            className="my-3.5 border-l-3 border-[#075E54] bg-slate-50/90 px-4 py-2.5 italic leading-[1.62] text-slate-700"
          >
            {block.lines.map((q, i) => (
              <p key={i} className={i > 0 ? 'mt-1.5' : ''}>
                {renderLinkedInline(q, onMentionClick)}
              </p>
            ))}
          </blockquote>
        );
      }
      if (block.type === 'image') {
        const showCaption = Boolean(block.caption && block.caption.toLowerCase() !== 'picha');
        return (
          <figure
            key={`ed-img-${idx}`}
            className="my-3.5 -mx-3.5 overflow-hidden border-y border-slate-200 bg-slate-100 sm:-mx-6"
          >
            <img
              src={optimizeCloudinaryPhotoUrl(block.url)}
              alt={block.caption || 'Picha'}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="block max-h-[540px] w-full bg-slate-100 object-contain"
            />
            {showCaption && (
              <figcaption className="border-t border-[#D5DCE4] bg-[#EAEEF3] px-3.5 py-1.5 text-xs font-medium text-[#3B4A59] sm:px-6">
                {block.caption}
              </figcaption>
            )}
          </figure>
        );
      }
      if (block.type === 'video') {
        const poster = deriveCloudinaryVideoThumbnail(block.url);
        return (
          <figure
            key={`ed-vid-${idx}`}
            className="my-3.5 -mx-3.5 overflow-hidden border-y border-slate-200 bg-black sm:-mx-6"
          >
            <video
              src={optimizeCloudinaryVideoPlaybackUrl(block.url)}
              poster={poster || undefined}
              controls
              playsInline
              preload="metadata"
              className="block max-h-[540px] w-full bg-black object-contain"
            />
            {block.caption && !posterCardFrame && (
              <figcaption className="border-t border-[#D5DCE4] bg-[#EAEEF3] px-3.5 py-1.5 text-xs font-medium text-[#3B4A59] sm:px-6">
                {block.caption}
              </figcaption>
            )}
          </figure>
        );
      }
      return (
        <p
          key={`ed-p-${idx}`}
          className="my-3 font-normal leading-[1.64] text-[#334155] first:mt-0 last:mb-0"
        >
          {renderLinkedInline(block.text, onMentionClick)}
        </p>
      );
    });

    return (
      <div
        style={fontStyle ? { fontFamily: fontMeta.fontFamilyCss } : undefined}
        className={`${fontStyle ? fontMeta.bodySizeClass : 'text-[14.5px]'} w-full min-w-0 max-w-full break-words [overflow-wrap:anywhere] ${className}`}
      >
        {renderedBlocks}
      </div>
    );
  }

  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let numberedItems: { num: string; text: string }[] = [];
  let quoteLines: string[] = [];
  let dropCapApplied = false;

  const flushList = (keyPrefix: number) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul
        key={`list-${keyPrefix}`}
        className={`${scholarly ? 'my-3 space-y-2 leading-[1.72]' : 'my-2.5 space-y-1.5'} list-disc pl-5 font-normal text-[#1E242B]`}
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{renderLinkedInline(item)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  const flushNumbered = (keyPrefix: number) => {
    if (numberedItems.length === 0) return;
    blocks.push(
      <ol
        key={`num-${keyPrefix}`}
        className={`${scholarly ? 'my-3 space-y-2 leading-[1.72]' : 'my-2.5 space-y-1.5'} list-decimal pl-5 font-normal text-[#1E242B]`}
      >
        {numberedItems.map((item, idx) => (
          <li key={idx}>{renderLinkedInline(item.text)}</li>
        ))}
      </ol>
    );
    numberedItems = [];
  };

  const flushQuote = (keyPrefix: number) => {
    if (quoteLines.length === 0) return;
    blocks.push(
      <blockquote
        key={`quote-${keyPrefix}`}
        className={
          scholarly
            ? 'my-4 border-y border-[#D5DCE4] bg-[#EAEEF3] px-5 py-3.5 font-medium text-[#0B0F14] italic leading-[1.72]'
            : 'my-3.5 border-y border-[#D5DCE4] bg-[#EAEEF3] px-4 py-3 font-medium text-[#0B0F14] italic'
        }
      >
        {quoteLines.map((q, idx) => (
          <p key={idx} className={idx > 0 ? 'mt-1.5' : ''}>
            {renderLinkedInline(q)}
          </p>
        ))}
      </blockquote>
    );
    quoteLines = [];
  };

  const keepSansHeadings =
    !fontStyle || fontStyle === 'sans' || fontStyle === 'handwriting' || fontStyle === 'mono' || !scholarly;

  lines.forEach((line, index) => {
    const trimmed = line.trim();

    if (/^(?:-{3,}|\*{3,})$/.test(trimmed)) {
      flushList(index);
      flushNumbered(index);
      flushQuote(index);
      blocks.push(<hr key={`hr-${index}`} className="my-4 border-slate-200" />);
      return;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushList(index);
      flushNumbered(index);
      flushQuote(index);
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      blocks.push(
        level <= 2 ? (
          <h3
            key={`h2-${index}`}
            className={`${
              scholarly
                ? 'mt-5 mb-2 border-b border-slate-200 pb-1 text-[18px] tracking-[-0.015em] text-[#141414]'
                : 'mt-4 mb-1.5 text-[17px] text-[#141414]'
            } ${keepSansHeadings ? 'font-sans' : 'font-display'} font-bold`}
          >
            {renderLinkedInline(text)}
          </h3>
        ) : (
          <h4
            key={`h3-${index}`}
            className={`${
              scholarly ? 'mt-4 mb-1.5 text-[16px] text-[#141414]' : 'mt-3 mb-1 text-[15px] text-[#141414]'
            } font-sans font-bold`}
          >
            {renderLinkedInline(text)}
          </h4>
        )
      );
      return;
    }

    const bulletMatch = trimmed.match(/^(?:[-*•▪‣]|–(?=\s))\s+(.+)$/);
    if (bulletMatch) {
      flushQuote(index);
      flushNumbered(index);
      listItems.push(bulletMatch[1]);
      return;
    }

    const numMatch = trimmed.match(/^(\d{1,2})[.)]\s+(.+)$/);
    if (numMatch) {
      flushQuote(index);
      flushList(index);
      numberedItems.push({ num: numMatch[1], text: numMatch[2] });
      return;
    }

    if (trimmed.startsWith('>')) {
      const qText = trimmed.replace(/^>\s*/, '').trim();
      if (qText) {
        flushList(index);
        flushNumbered(index);
        quoteLines.push(qText);
        return;
      }
    }

    flushList(index);
    flushNumbered(index);
    flushQuote(index);

    if (trimmed === '') {
      return;
    }

    const mediaToken = parseStandaloneMediaToken(trimmed);
    if (mediaToken) {
      if (mediaToken.type === 'image') {
        const showCaption = Boolean(
          mediaToken.caption && mediaToken.caption.toLowerCase() !== 'picha'
        );
        blocks.push(
          <figure
            key={`rt-img-${index}`}
            className="my-3.5 -mx-3.5 overflow-hidden border-y border-slate-200 bg-slate-100 sm:-mx-6"
          >
            <img
              src={optimizeCloudinaryPhotoUrl(mediaToken.url)}
              alt={mediaToken.caption || 'Picha'}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="block max-h-[540px] w-full bg-slate-100 object-contain"
            />
            {showCaption && (
              <figcaption className="border-t border-[#D5DCE4] bg-[#EAEEF3] px-3.5 py-1.5 text-xs font-medium text-[#3B4A59] sm:px-6">
                {mediaToken.caption}
              </figcaption>
            )}
          </figure>
        );
      } else {
        const poster = deriveCloudinaryVideoThumbnail(mediaToken.url);
        blocks.push(
          <figure
            key={`rt-vid-${index}`}
            className="my-3.5 -mx-3.5 overflow-hidden border-y border-slate-200 bg-black sm:-mx-6"
          >
            <video
              src={optimizeCloudinaryVideoPlaybackUrl(mediaToken.url)}
              poster={poster || undefined}
              controls
              playsInline
              preload="metadata"
              className="block max-h-[540px] w-full bg-black object-contain"
            />
            {mediaToken.caption && !posterCardFrame && (
              <figcaption className="border-t border-[#D5DCE4] bg-[#EAEEF3] px-3.5 py-1.5 text-xs font-medium text-[#3B4A59] sm:px-6">
                {mediaToken.caption}
              </figcaption>
            )}
          </figure>
        );
      }
      return;
    }

    const useDropCap =
      scholarly &&
      !dropCapApplied &&
      fontStyle !== 'mono' &&
      /^[A-Za-z]/.test(trimmed) &&
      trimmed.length >= 115;
    if (useDropCap) {
      dropCapApplied = true;
    }

    blocks.push(
      <p
        key={`p-${index}`}
        className={`${
          scholarly ? 'my-3 leading-[1.72]' : 'my-2.5 leading-[1.66]'
        } font-normal text-[#1E242B] ${
          useDropCap
            ? 'first-letter:float-left first-letter:mr-2.5 first-letter:mt-1 first-letter:font-display first-letter:text-[2.45rem] first-letter:font-bold first-letter:leading-[0.82] first-letter:text-[#0E2640]'
            : ''
        }`}
      >
        {renderLinkedInline(trimmed)}
      </p>
    );
  });

  flushList(lines.length);
  flushNumbered(lines.length);
  flushQuote(lines.length);

  return (
    <div
      style={fontStyle ? { fontFamily: fontMeta.fontFamilyCss } : undefined}
      className={`${fontStyle ? fontMeta.bodySizeClass : 'text-[15px]'} w-full min-w-0 max-w-full break-words [overflow-wrap:anywhere] ${className}`}
    >
      {blocks}
    </div>
  );
};
