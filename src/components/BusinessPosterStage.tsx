import React, { useRef, useState } from 'react';
import { Move, Store } from 'lucide-react';
import { BusinessXMaoniTheme, BusinessXMaoniVerify } from '../types';
import { optimizeCloudinaryUrl } from '../services/cloudinaryService';
import { useLanguage } from '../context/LanguageContext';

export interface BusinessPosterStageData {
  title: string;
  badgeLabel: string;
  description: string;
  imageUrl: string;
  logoImageUrl: string;
  logoSize: number;
  logoOnCanvas?: boolean;
  logoPosX?: number;
  logoPosY?: number;
  xMaoniEnabled?: boolean;
  xMaoniText?: string;
  xMaoniAuthorName?: string;
  xMaoniHandle?: string;
  xMaoniTheme?: BusinessXMaoniTheme;
  xMaoniVerify?: BusinessXMaoniVerify;
  xMaoniPosX?: number;
  xMaoniPosY?: number;
  xMaoniWidthPct?: number;
  videoUrl?: string;
}

interface BusinessPosterStageProps {
  data: BusinessPosterStageData;
  interactiveDrag?: boolean;
  dragLocked?: boolean;
  onChangeLogoPos?: (x: number, y: number) => void;
  onChangeMaoniPos?: (x: number, y: number) => void;
  onBlockedDrag?: () => void;
  renderVideo?: React.ReactNode;
}

function XVerifiedBadge({ variant }: { variant: BusinessXMaoniVerify }) {
  if (variant === 'none') return null;
  const fill =
    variant === 'gold' ? '#E2B714' : variant === 'gray' ? '#8B98A5' : '#1D9BF0';
  return (
    <svg
      viewBox="0 0 22 22"
      aria-hidden="true"
      className="h-4 w-4 shrink-0"
      style={{ color: fill }}
    >
      <path
        fill="currentColor"
        d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816zM9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z"
      />
    </svg>
  );
}

export const BusinessPosterStage: React.FC<BusinessPosterStageProps> = ({
  data,
  interactiveDrag = false,
  dragLocked = true,
  onChangeLogoPos,
  onChangeMaoniPos,
  onBlockedDrag,
  renderVideo,
}) => {
  const { tr } = useLanguage();
  const stageRef = useRef<HTMLDivElement>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [activeDragTarget, setActiveDragTarget] = useState<'logo' | 'maoni' | null>(null);

  const logoSizePx = Math.max(48, Math.min(160, Number(data.logoSize) || 76));
  const showLogoInMasthead = Boolean(data.logoImageUrl && !logoFailed && data.logoOnCanvas === false);
  const showLogoOnCanvas = Boolean(data.logoImageUrl && !logoFailed && data.logoOnCanvas !== false);
  const showXMaoni = Boolean(data.xMaoniEnabled);
  const hasHeroPhoto = Boolean(data.imageUrl && !imageFailed);
  const showVisualStage = hasHeroPhoto || showLogoOnCanvas || showXMaoni;

  const logoPosX = Math.max(6, Math.min(94, data.logoPosX ?? 14));
  const logoPosY = Math.max(8, Math.min(92, data.logoPosY ?? 18));
  const xMaoniPosX = Math.max(8, Math.min(92, data.xMaoniPosX ?? 50));
  const xMaoniPosY = Math.max(10, Math.min(90, data.xMaoniPosY ?? 78));
  const xMaoniWidthPct = Math.max(44, Math.min(96, data.xMaoniWidthPct ?? 84));
  const xTheme: BusinessXMaoniTheme = data.xMaoniTheme || 'dark';
  const xVerify: BusinessXMaoniVerify = data.xMaoniVerify || 'blue';

  const startPointerDrag = (
    target: 'logo' | 'maoni',
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!interactiveDrag) return;
    if (dragLocked) {
      onBlockedDrag?.();
      return;
    }
    const stageEl = stageRef.current;
    if (!stageEl) return;

    e.preventDefault();
    e.stopPropagation();
    const targetEl = e.currentTarget;
    targetEl.setPointerCapture(e.pointerId);
    setActiveDragTarget(target);

    const updateFromClient = (clientX: number, clientY: number) => {
      const rect = stageEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const pctX = Math.max(6, Math.min(94, Math.round(((clientX - rect.left) / rect.width) * 100)));
      const pctY = Math.max(8, Math.min(92, Math.round(((clientY - rect.top) / rect.height) * 100)));
      if (target === 'logo') {
        onChangeLogoPos?.(pctX, pctY);
      } else {
        onChangeMaoniPos?.(pctX, pctY);
      }
    };

    updateFromClient(e.clientX, e.clientY);

    const handleMove = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      ev.preventDefault();
      updateFromClient(ev.clientX, ev.clientY);
    };

    const handleUp = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      if (targetEl.hasPointerCapture(ev.pointerId)) {
        targetEl.releasePointerCapture(ev.pointerId);
      }
      setActiveDragTarget(null);
      targetEl.removeEventListener('pointermove', handleMove);
      targetEl.removeEventListener('pointerup', handleUp);
      targetEl.removeEventListener('pointercancel', handleUp);
    };

    targetEl.addEventListener('pointermove', handleMove);
    targetEl.addEventListener('pointerup', handleUp);
    targetEl.addEventListener('pointercancel', handleUp);
  };

  const xCardColors =
    xTheme === 'light'
      ? 'border-slate-200 bg-white/95 text-[#0F1419] shadow-xl'
      : xTheme === 'dim'
        ? 'border-[#38444D] bg-[#15202B]/95 text-[#F7F9F9] shadow-xl'
        : 'border-white/20 bg-[#000000]/92 text-[#E7E9EA] shadow-2xl';

  const xMutedColor =
    xTheme === 'light' ? 'text-[#536471]' : xTheme === 'dim' ? 'text-[#8B98A5]' : 'text-[#71767B]';

  const displayAuthorName =
    (data.xMaoniAuthorName || '').trim() || data.title.trim() || tr('Biashara Rasmi', 'Official Business');
  const rawHandle = (data.xMaoniHandle || '').trim();
  const displayHandle = rawHandle
    ? rawHandle.startsWith('@')
      ? rawHandle
      : `@${rawHandle}`
    : '@malosha_biashara';

  return (
    <div>
      {/* Commercial Poster Masthead */}
      <div className="border-b-[3px] border-amber-400 bg-gradient-to-br from-[#091A30] via-[#0F2B4D] to-[#163D6B] px-4 py-4 text-white sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-center gap-4">
          {showLogoInMasthead ? (
            <img
              src={optimizeCloudinaryUrl(data.logoImageUrl, 600, { quality: 'ultra' })}
              alt={data.title}
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              style={{ width: `${logoSizePx}px`, height: `${logoSizePx}px` }}
              className="max-h-[148px] max-w-[36vw] shrink-0 rounded-full object-cover ring-2 ring-amber-400 ring-offset-2 ring-offset-[#0F2B4D] shadow-lg"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-amber-300 ring-2 ring-amber-400/60">
              <Store className="h-5 w-5" aria-hidden="true" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tracking-[0.12em] text-amber-300 uppercase">
              <span>{data.badgeLabel || tr('Biashara Rasmi', 'Official Business')}</span>
              <span aria-hidden="true" className="text-amber-300/45">
                /
              </span>
              <span className="font-medium tracking-normal text-slate-300 normal-case">
                Malosha Commercial Showcase
              </span>
            </div>
            <h3 className="mt-1 font-display text-xl font-extrabold leading-tight tracking-tight text-white [text-wrap:balance] sm:text-2xl">
              {data.title.trim() || tr('Jina la Biashara Yako', 'Your Business Title')}
            </h3>
          </div>
        </div>
      </div>

      {/* Poster Visual Stage + Video + Editorial Offer Body */}
      <div className="space-y-4 p-4 sm:p-6">
        {(renderVideo || showVisualStage) && (
          <div
            className={`grid gap-4 ${
              renderVideo && showVisualStage ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {renderVideo}

            {showVisualStage && (
              <div
                ref={stageRef}
                className={`relative overflow-hidden rounded-xl border select-none ${
                  hasHeroPhoto
                    ? 'border-slate-200/90 bg-slate-950/[0.04]'
                    : 'min-h-[270px] border-amber-400/35 bg-gradient-to-br from-[#091A30] via-[#0F2744] to-[#13355B] sm:min-h-[320px]'
                }`}
              >
                {hasHeroPhoto ? (
                  <img
                    src={optimizeCloudinaryUrl(data.imageUrl, 1600, { quality: 'ultra' })}
                    alt={data.title}
                    draggable={false}
                    referrerPolicy="no-referrer"
                    onError={() => setImageFailed(true)}
                    className="mx-auto block h-auto max-h-[540px] w-full rounded-lg object-contain select-none"
                  />
                ) : (
                  <div className="pointer-events-none flex min-h-[270px] flex-col items-center justify-center px-6 py-8 text-center sm:min-h-[320px]">
                    <span className="rounded-md border border-amber-400/35 bg-amber-400/10 px-2.5 py-1 text-[10px] font-bold tracking-widest text-amber-300 uppercase">
                      {data.badgeLabel || 'Biashara Rasmi'}
                    </span>
                    <p className="mt-2 max-w-md font-display text-lg font-extrabold text-white/90 sm:text-xl">
                      {data.title.trim() || tr('Sehemu ya Poster', 'Poster Stage')}
                    </p>
                  </div>
                )}

                {/* Draggable Circular Logo Overlay */}
                {showLogoOnCanvas && (
                  <div
                    role={interactiveDrag ? 'button' : undefined}
                    aria-label={interactiveDrag ? tr('Buruta picha ya duara', 'Drag circular photo') : undefined}
                    onPointerDown={(e) => startPointerDrag('logo', e)}
                    style={{
                      left: `${logoPosX}%`,
                      top: `${logoPosY}%`,
                      transform: 'translate(-50%, -50%)',
                      touchAction: interactiveDrag && !dragLocked ? 'none' : 'pan-y',
                    }}
                    className={`absolute z-20 rounded-full transition-shadow ${
                      interactiveDrag && !dragLocked
                        ? `cursor-grab active:cursor-grabbing ${
                            activeDragTarget === 'logo' ? 'ring-4 ring-amber-300/70' : ''
                          }`
                        : ''
                    }`}
                  >
                    <img
                      src={optimizeCloudinaryUrl(data.logoImageUrl, 600, { quality: 'ultra' })}
                      alt={data.title}
                      draggable={false}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      style={{
                        width: `${logoSizePx}px`,
                        height: `${logoSizePx}px`,
                        maxWidth: '40vw',
                        maxHeight: '40vw',
                      }}
                      className="block rounded-full object-cover ring-2 ring-amber-400 ring-offset-2 ring-offset-[#091A30] shadow-xl select-none"
                    />
                    {interactiveDrag && !dragLocked && (
                      <span className="pointer-events-none absolute -bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-[#091A30]/95 px-2 py-0.5 text-[9px] font-extrabold text-amber-300 ring-1 ring-amber-400 whitespace-nowrap shadow">
                        <Move className="h-2.5 w-2.5" aria-hidden="true" />
                        <span>{tr('Duara', 'Logo')}</span>
                      </span>
                    )}
                  </div>
                )}

                {/* Draggable X-Style "MAONI" Card Overlay */}
                {showXMaoni && (
                  <div
                    role={interactiveDrag ? 'button' : undefined}
                    aria-label={interactiveDrag ? tr('Buruta kadi ya MAONI ya X', 'Drag X MAONI card') : undefined}
                    onPointerDown={(e) => startPointerDrag('maoni', e)}
                    style={{
                      left: `${xMaoniPosX}%`,
                      top: `${xMaoniPosY}%`,
                      width: `${xMaoniWidthPct}%`,
                      transform: 'translate(-50%, -50%)',
                      touchAction: interactiveDrag && !dragLocked ? 'none' : 'pan-y',
                    }}
                    className={`absolute z-30 min-w-[180px] rounded-2xl border px-3.5 py-2.5 backdrop-blur-md transition-shadow sm:px-4 sm:py-3 ${xCardColors} ${
                      interactiveDrag && !dragLocked
                        ? `cursor-grab border-dashed active:cursor-grabbing ${
                            activeDragTarget === 'maoni' ? 'ring-2 ring-[#1D9BF0]' : 'ring-1 ring-[#1D9BF0]/70'
                          }`
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {data.logoImageUrl && !logoFailed ? (
                          <img
                            src={optimizeCloudinaryUrl(data.logoImageUrl, 200, { quality: 'good' })}
                            alt={displayAuthorName}
                            draggable={false}
                            referrerPolicy="no-referrer"
                            className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-amber-400/70 sm:h-9 sm:w-9"
                          />
                        ) : (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1D9BF0]/15 text-[#1D9BF0] ring-1 ring-[#1D9BF0]/40 sm:h-9 sm:w-9">
                            <Store className="h-4 w-4" aria-hidden="true" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-xs font-extrabold leading-tight sm:text-[13px]">
                              {displayAuthorName}
                            </span>
                            <XVerifiedBadge variant={xVerify} />
                          </div>
                          <p className={`truncate text-[10.5px] font-medium ${xMutedColor}`}>
                            {displayHandle}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded bg-[#1D9BF0]/15 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-[#1D9BF0] uppercase">
                          {tr('MAONI', 'NOTE')}
                        </span>
                        <span
                          aria-hidden="true"
                          className={`font-sans text-sm font-black leading-none ${
                            xTheme === 'light' ? 'text-slate-900' : 'text-white'
                          }`}
                        >
                          𝕏
                        </span>
                      </div>
                    </div>

                    <p className="mt-2 whitespace-pre-wrap break-words text-[12.5px] font-medium leading-[1.38] sm:text-[13.5px]">
                      {(data.xMaoniText || '').trim() ||
                        tr(
                          'Andika maoni au ujumbe wa mteja mtindo wa X hapa...',
                          'Write your X-style comment or customer quote here...'
                        )}
                    </p>

                    {interactiveDrag && !dragLocked && (
                      <div className="mt-1.5 flex items-center justify-end">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#1D9BF0] px-2 py-0.5 text-[9px] font-extrabold text-white">
                          <Move className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>{tr('Buruta MAONI', 'Drag Note')}</span>
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Commercial Value Copy */}
        {data.description.trim() && (
          <div className="border-t border-slate-200/80 pt-3.5">
            <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-slate-800 sm:text-[15px]">
              {data.description}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
