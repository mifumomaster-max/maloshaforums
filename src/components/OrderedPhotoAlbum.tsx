import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Images,
  LayoutGrid,
  Loader2,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  X,
} from 'lucide-react';
import { FEED_CLOUDINARY_WIDTH, optimizeCloudinaryUrl } from '../services/cloudinaryService';
import { useLanguage } from '../context/LanguageContext';
import { KijiweniAppearanceSettings } from '../types';
import {
  getKijiweniImageBackdropClass,
  getKijiweniImageFrameClasses,
  getKijiweniImageFullWidthBalancedClass,
  getKijiweniImageMaxHeightClass,
} from '../utils/kijiweniAppearance';
import { isImagePreloaded } from '../utils/imagePreloader';
import { downloadPhotoWithMaloshaWatermark } from '../utils/watermarkedDownload';

interface OrderedPhotoAlbumProps {
  images: string[];
  altBase: string;
  initialPreviewLimit?: number;
  className?: string;
  enableDoubleTapLike?: boolean;
  onDoubleTapLike?: () => void;
  enableWatermarkedDownload?: boolean;
  eagerLoad?: boolean;
  eagerImageCount?: number;
  priorityLoad?: boolean;
  variant?: 'default' | 'poster_card';
  hdCleanMode?: boolean;
  flushTop?: boolean;
  flushEdge?: boolean;
  kijiweniAppearance?: KijiweniAppearanceSettings;
  onToast?: (message: string, kind?: 'success' | 'error') => void;
  onAllImagesFailed?: () => void;
}

interface FloatingHeart {
  id: number;
  x: number;
  y: number;
  tiltDeg: number;
  scale: number;
}

const AUTO_SLIDE_INTERVAL_MS = 4500;
const HEART_TILTS = [-16, -8, 0, 8, 16];
const HEART_SCALES = [0.95, 1.05, 1.15, 1.25];

export const OrderedPhotoAlbum: React.FC<OrderedPhotoAlbumProps> = ({
  images,
  altBase,
  initialPreviewLimit = 6,
  className = '',
  enableDoubleTapLike = false,
  onDoubleTapLike,
  enableWatermarkedDownload = false,
  eagerLoad = false,
  eagerImageCount,
  priorityLoad = false,
  variant = 'default',
  hdCleanMode = false,
  flushTop = false,
  flushEdge = false,
  kijiweniAppearance,
  onToast,
  onAllImagesFailed,
}) => {
  const { tr } = useLanguage();
  const isEdgeHero = flushTop || flushEdge;
  const effectiveEagerCount =
    typeof eagerImageCount === 'number'
      ? Math.max(0, Math.min(images.length, eagerImageCount))
      : eagerLoad || isEdgeHero || hdCleanMode
        ? images.length
        : priorityLoad
          ? Math.min(images.length, 1)
          : 0;
  const hasEagerImages = effectiveEagerCount > 0;
  const [expanded, setExpanded] = useState(false);
  const [expandedLimit, setExpandedLimit] = useState(30);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [downloadingIdx, setDownloadingIdx] = useState<number | null>(null);
  const [failedUrls, setFailedUrls] = useState<Set<number>>(() => new Set());
  const [loadedUrls, setLoadedUrls] = useState<Set<number>>(() => new Set());
  const [proxiedUrls, setProxiedUrls] = useState<Set<number>>(() => new Set());
  const [weservUrls, setWeservUrls] = useState<Set<number>>(() => new Set());
  const [rawCloudinaryUrls, setRawCloudinaryUrls] = useState<Set<number>>(() => new Set());
  const [naturalRatioByIdx, setNaturalRatioByIdx] = useState<Record<number, number>>({});
  const [viewMode, setViewMode] = useState<'slide' | 'grid'>('slide');
  const [activeSlide, setActiveSlide] = useState(0);
  const [autoPlay, setAutoPlay] = useState(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return true;
  });
  const [isPausedByPointer, setIsPausedByPointer] = useState(false);
  const firstFeedUrl = optimizeCloudinaryUrl(images[0] || '', FEED_CLOUDINARY_WIDTH, {
    quality: 'good',
  });
  const [hasEnteredViewport, setHasEnteredViewport] = useState(
    () =>
      hdCleanMode ||
      isEdgeHero ||
      hasEagerImages ||
      isImagePreloaded(firstFeedUrl) ||
      typeof IntersectionObserver === 'undefined'
  );
  const [isInView, setIsInView] = useState(true);
  const [floatingHearts, setFloatingHearts] = useState<FloatingHeart[]>([]);
  const albumRootRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const thumbStripRef = useRef<HTMLDivElement | null>(null);
  const lastTapAtRef = useRef(0);
  const lastBurstAtRef = useRef(0);
  const singleTapTimerRef = useRef<number | null>(null);
  const heartIdRef = useRef(0);
  const heartTimersRef = useRef<number[]>([]);

  const total = images.length;
  const imagesSignature = images.join('|');

  useEffect(() => {
    setFailedUrls(new Set());
    setLoadedUrls(new Set());
    setProxiedUrls(new Set());
    setWeservUrls(new Set());
    setRawCloudinaryUrls(new Set());
  }, [imagesSignature]);

  useEffect(() => {
    if (hdCleanMode || isEdgeHero || hasEagerImages || isImagePreloaded(firstFeedUrl)) {
      setHasEnteredViewport(true);
    }
  }, [hdCleanMode, isEdgeHero, hasEagerImages, firstFeedUrl]);

  useEffect(() => {
    const el = albumRootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const nearObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasEnteredViewport(true);
          nearObserver.disconnect();
        }
      },
      { rootMargin: '480px 0px' }
    );
    nearObserver.observe(el);

    const viewObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsInView(entry.isIntersecting && entry.intersectionRatio >= 0.08);
        }
      },
      { threshold: [0, 0.08, 0.25] }
    );
    viewObserver.observe(el);

    return () => {
      nearObserver.disconnect();
      viewObserver.disconnect();
    };
  }, [imagesSignature]);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
      }
      heartTimersRef.current.forEach((t) => window.clearTimeout(t));
      heartTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    setExpanded(false);
    setExpandedLimit(30);
    setLightboxIdx(null);
    setFailedUrls(new Set());
    setLoadedUrls(new Set());
    setProxiedUrls(new Set());
    setWeservUrls(new Set());
    setNaturalRatioByIdx({});
    setActiveSlide(0);
  }, [imagesSignature]);

  useEffect(() => {
    if (!kijiweniAppearance) return;
    if (kijiweniAppearance.albumDefaultMode === 'grid') {
      setViewMode('grid');
    } else if (kijiweniAppearance.albumDefaultMode === 'slide') {
      setViewMode('slide');
    }
  }, [kijiweniAppearance?.albumDefaultMode]);

  useEffect(() => {
    if (!kijiweniAppearance) return;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setAutoPlay(false);
    } else {
      setAutoPlay(kijiweniAppearance.albumAutoSlide);
    }
  }, [kijiweniAppearance?.albumAutoSlide]);

  useEffect(() => {
    if (
      total <= 1 ||
      viewMode !== 'slide' ||
      !autoPlay ||
      !isInView ||
      isPausedByPointer ||
      lightboxIdx !== null
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveSlide((curr) => (curr + 1) % total);
    }, AUTO_SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [total, viewMode, autoPlay, isInView, isPausedByPointer, lightboxIdx]);

  // Keep active thumbnail smoothly visible inside the horizontal strip without vertical page scroll
  useEffect(() => {
    if (viewMode !== 'slide' || total <= 1) return;
    const container = thumbStripRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(`[data-thumb-index="${activeSlide}"]`);
    if (!activeEl) return;
    const targetLeft =
      activeEl.offsetLeft - container.clientWidth / 2 + activeEl.clientWidth / 2;
    container.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [activeSlide, viewMode, total]);

  const handleSlidePrev = useCallback(() => {
    if (total <= 1) return;
    setActiveSlide((curr) => (curr - 1 + total) % total);
  }, [total]);

  const handleSlideNext = useCallback(() => {
    if (total <= 1) return;
    setActiveSlide((curr) => (curr + 1) % total);
  }, [total]);

  const handleCloseLightbox = useCallback(() => {
    setLightboxIdx(null);
  }, []);

  const handlePrev = useCallback(() => {
    setLightboxIdx((curr) => {
      if (curr === null || total === 0) return curr;
      return (curr - 1 + total) % total;
    });
  }, [total]);

  const handleNext = useCallback(() => {
    setLightboxIdx((curr) => {
      if (curr === null || total === 0) return curr;
      return (curr + 1) % total;
    });
  }, [total]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseLightbox();
      else if (e.key === 'ArrowLeft') handlePrev();
      else if (e.key === 'ArrowRight') handleNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIdx, handleCloseLightbox, handlePrev, handleNext]);

  const spawnFloatingHeart = useCallback((x: number, y: number) => {
    const id = ++heartIdRef.current;
    const tiltDeg = HEART_TILTS[Math.floor(Math.random() * HEART_TILTS.length)] ?? 0;
    const scale = HEART_SCALES[Math.floor(Math.random() * HEART_SCALES.length)] ?? 1;
    const jitterX = (Math.random() - 0.5) * 20;
    const jitterY = (Math.random() - 0.5) * 14;
    setFloatingHearts((prev) => [
      ...prev.slice(-14),
      { id, x: x + jitterX, y: y + jitterY, tiltDeg, scale },
    ]);
    const timer = window.setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((item) => item.id !== id));
      heartTimersRef.current = heartTimersRef.current.filter((t) => t !== timer);
    }, 900);
    heartTimersRef.current.push(timer);
  }, []);

  const handleMediaTap = useCallback(
    (e: React.MouseEvent<HTMLElement>, indexToOpen: number) => {
      if (!enableDoubleTapLike) {
        setLightboxIdx(indexToOpen);
        return;
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const hasPointerCoords = e.clientX !== 0 || e.clientY !== 0;
      const x = hasPointerCoords ? e.clientX - rect.left : rect.width / 2;
      const y = hasPointerCoords ? e.clientY - rect.top : rect.height / 2;

      const now = Date.now();
      const isDoubleOrBurstTap =
        now - lastTapAtRef.current <= 360 || now - lastBurstAtRef.current <= 550;

      if (isDoubleOrBurstTap) {
        if (singleTapTimerRef.current !== null) {
          window.clearTimeout(singleTapTimerRef.current);
          singleTapTimerRef.current = null;
        }
        lastBurstAtRef.current = now;
        lastTapAtRef.current = now;
        onDoubleTapLike?.();
        spawnFloatingHeart(x, y);
        return;
      }

      lastTapAtRef.current = now;
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
      }
      singleTapTimerRef.current = window.setTimeout(() => {
        singleTapTimerRef.current = null;
        setLightboxIdx(indexToOpen);
      }, 250);
    },
    [enableDoubleTapLike, onDoubleTapLike, spawnFloatingHeart]
  );

  const handleDownloadWatermarked = useCallback(
    async (imageUrl: string, idx: number) => {
      if (!imageUrl || downloadingIdx !== null) return;
      setDownloadingIdx(idx);
      try {
        await downloadPhotoWithMaloshaWatermark(imageUrl, altBase);
        onToast?.(
          tr(
            'Picha imepakuliwa ikiwa na alama ya @maloshadavid.',
            'Photo downloaded with @maloshadavid watermark.'
          )
        );
      } catch {
        onToast?.(
          tr(
            'Imeshindwa kupakua picha hii. Tafadhali jaribu tena.',
            'Failed to download this photo. Please try again.'
          ),
          'error'
        );
      } finally {
        setDownloadingIdx(null);
      }
    },
    [altBase, downloadingIdx, onToast, tr]
  );

  const renderFloatingHeartsOverlay = () => {
    if (floatingHearts.length === 0) return null;
    return (
      <div
        className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
        aria-hidden="true"
      >
        {floatingHearts.map((heart) => (
          <div
            key={heart.id}
            style={
              {
                left: `${heart.x}px`,
                top: `${heart.y}px`,
                '--heart-tilt': `${heart.tiltDeg}deg`,
                '--heart-scale': String(heart.scale),
              } as React.CSSProperties
            }
            className="animate-kijiweni-heart-pop absolute"
          >
            <Heart className="h-14 w-14 fill-rose-500 text-rose-500 drop-shadow-[0_6px_14px_rgba(244,63,94,0.45)]" />
          </div>
        ))}
      </div>
    );
  };

  if (total === 0) return null;

  const studioFrame = kijiweniAppearance
    ? getKijiweniImageFrameClasses(kijiweniAppearance)
    : null;
  const studioMaxHeightCls = kijiweniAppearance
    ? getKijiweniImageMaxHeightClass(kijiweniAppearance.imageHeightPreset)
    : '';
  const studioBackdropCls = kijiweniAppearance
    ? getKijiweniImageBackdropClass(kijiweniAppearance.imageBackdropStyle)
    : 'bg-black';
  const fitPresentation = kijiweniAppearance?.imageFitPresentation;
  const isGalleryPadded = fitPresentation === 'gallery_padding';
  const isExplicitContainMode =
    fitPresentation === 'contain_full' || fitPresentation === 'gallery_padding';
  const isFullWidthMode =
    fitPresentation === 'full_width_balanced' ||
    fitPresentation === 'full_width_natural' ||
    !isExplicitContainMode;
  const useStudioBlurAmbience =
    kijiweniAppearance?.imageBackdropStyle === 'blur_ambience';

  const shouldRenderAmbienceCanvas = (idx: number): boolean => {
    if (hdCleanMode) return false;
    if (!isExplicitContainMode) return false;
    if (kijiweniAppearance?.imageBackdropStyle === 'clean_white') return false;
    if (useStudioBlurAmbience) return true;
    const ratio = naturalRatioByIdx[idx];
    return typeof ratio === 'number' && ratio < 0.96;
  };

  const recordNaturalRatio = (idx: number, imgEl: HTMLImageElement) => {
    if (!imgEl.naturalWidth || !imgEl.naturalHeight) return;
    const ratio = imgEl.naturalWidth / imgEl.naturalHeight;
    setNaturalRatioByIdx((prev) =>
      prev[idx] === ratio ? prev : { ...prev, [idx]: ratio }
    );
  };

  const markImageLoaded = (idx: number, imgEl: HTMLImageElement) => {
    if (!imgEl.naturalWidth || !imgEl.naturalHeight || imgEl.naturalWidth < 36 || imgEl.naturalHeight < 36) {
      handleImageLoadError(images[idx] || '', idx);
      return;
    }
    setLoadedUrls((prev) => {
      if (prev.has(idx)) return prev;
      const next = new Set(prev);
      next.add(idx);
      return next;
    });
    recordNaturalRatio(idx, imgEl);
  };

  const canUseNewsImageProxy = (rawUrl: string): boolean => {
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return false;
    if (rawUrl.includes('res.cloudinary.com')) return false;
    if (typeof window !== 'undefined') {
      const host = window.location.hostname.toLowerCase();
      if (host.endsWith('.web.app') || host.endsWith('.firebaseapp.com')) return false;
    }
    return true;
  };

  const stripCloudinaryTransforms = (rawUrl: string): string => {
    const marker = '/image/upload/';
    const idx = rawUrl.indexOf(marker);
    if (idx === -1) return rawUrl;
    const head = rawUrl.slice(0, idx + marker.length);
    const tail = rawUrl.slice(idx + marker.length);
    const versionMatch = tail.match(/(?:^|\/)(v\d+\/.+)$/);
    if (versionMatch?.[1]) return `${head}${versionMatch[1]}`;
    const stripped = tail.replace(/^(?:[a-z_]+:[^/]+,?)+(\/|$)/i, '').replace(/^f_auto[^/]*\//i, '');
    return stripped ? `${head}${stripped}` : rawUrl;
  };

  // Load optimized Cloudinary/CDN URL first; fall back to raw Cloudinary -> proxy -> weserv -> report failure cleanly
  const resolveDisplaySrc = (
    origUrl: string,
    idx: number,
    width: number,
    quality: 'ultra' | 'good' | 'eco'
  ): string => {
    if (rawCloudinaryUrls.has(idx) && origUrl.includes('res.cloudinary.com/')) {
      return stripCloudinaryTransforms(origUrl);
    }
    if (
      weservUrls.has(idx) &&
      /^https?:\/\//i.test(origUrl) &&
      !origUrl.includes('res.cloudinary.com')
    ) {
      return `https://images.weserv.nl/?url=${encodeURIComponent(origUrl)}&w=${width}&output=webp`;
    }
    if (proxiedUrls.has(idx) && canUseNewsImageProxy(origUrl)) {
      return `/api/news-image-proxy?url=${encodeURIComponent(origUrl)}`;
    }
    return optimizeCloudinaryUrl(origUrl, width, { quality });
  };

  const handleImageLoadError = useCallback((origUrl: string, idx: number) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }
    if (origUrl.includes('res.cloudinary.com/') && !rawCloudinaryUrls.has(idx)) {
      const stripped = stripCloudinaryTransforms(origUrl);
      const optimized = optimizeCloudinaryUrl(origUrl, FEED_CLOUDINARY_WIDTH, { quality: 'good' });
      if (stripped && stripped !== optimized) {
        setRawCloudinaryUrls((prev) => {
          if (prev.has(idx)) return prev;
          const next = new Set(prev);
          next.add(idx);
          return next;
        });
        return;
      }
    }
    if (!proxiedUrls.has(idx) && canUseNewsImageProxy(origUrl)) {
      setProxiedUrls((prev) => {
        if (prev.has(idx)) return prev;
        const next = new Set(prev);
        next.add(idx);
        return next;
      });
      return;
    }
    if (
      !weservUrls.has(idx) &&
      /^https?:\/\//i.test(origUrl) &&
      !origUrl.includes('res.cloudinary.com')
    ) {
      setWeservUrls((prev) => {
        if (prev.has(idx)) return prev;
        const next = new Set(prev);
        next.add(idx);
        return next;
      });
      return;
    }
    setFailedUrls((prev) => {
      if (prev.has(idx)) return prev;
      const next = new Set(prev);
      next.add(idx);
      return next;
    });
  }, [proxiedUrls, weservUrls, rawCloudinaryUrls]);

  useEffect(() => {
    const handleOnlineRetry = () => {
      setFailedUrls((prev) => (prev.size > 0 ? new Set() : prev));
      setRawCloudinaryUrls((prev) => (prev.size > 0 ? new Set() : prev));
    };
    window.addEventListener('online', handleOnlineRetry);
    return () => window.removeEventListener('online', handleOnlineRetry);
  }, []);

  // Auto-advance hung/stalled image requests after 12s so slow mobile feeds stay resilient
  const activeStageIdx = total === 1 ? 0 : Math.min(activeSlide, Math.max(0, total - 1));
  const activeStageOrigUrl = images[activeStageIdx] || '';
  const activeStageAttemptKey = `${activeStageIdx}:${rawCloudinaryUrls.has(activeStageIdx) ? 'r' : 'o'}:${proxiedUrls.has(activeStageIdx) ? 'p' : 'd'}:${weservUrls.has(activeStageIdx) ? 'w' : 'n'}`;
  const singleImgRef = useRef<HTMLImageElement | null>(null);
  const slideImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!hasEnteredViewport || loadedUrls.has(activeStageIdx)) return;
    const el = total === 1 ? singleImgRef.current : slideImgRef.current;
    if (el && el.complete && el.naturalWidth >= 36) {
      markImageLoaded(activeStageIdx, el);
    }
  }, [hasEnteredViewport, total, activeStageIdx, activeStageAttemptKey, loadedUrls]);
  // Notify parent when non-Cloudinary external photos genuinely fail while online.
  // Verified Cloudinary posts show an in-place retry card instead of vanishing mid-scroll and lowering feed counts.
  const notifiedAllFailedRef = useRef(false);
  useEffect(() => {
    notifiedAllFailedRef.current = false;
  }, [imagesSignature]);
  useEffect(() => {
    const hasCloudinaryPhoto = images.some((u) => u.includes('res.cloudinary.com/'));
    if (
      total > 0 &&
      !hasCloudinaryPhoto &&
      failedUrls.size >= total &&
      !notifiedAllFailedRef.current &&
      (typeof navigator === 'undefined' || navigator.onLine !== false)
    ) {
      notifiedAllFailedRef.current = true;
      onAllImagesFailed?.();
    }
  }, [total, failedUrls.size, images, onAllImagesFailed]);

  useEffect(() => {
    if (
      !hasEnteredViewport ||
      !activeStageOrigUrl ||
      loadedUrls.has(activeStageIdx) ||
      failedUrls.has(activeStageIdx)
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      handleImageLoadError(activeStageOrigUrl, activeStageIdx);
    }, 20000);
    return () => window.clearTimeout(timer);
  }, [
    hasEnteredViewport,
    activeStageIdx,
    activeStageOrigUrl,
    activeStageAttemptKey,
    loadedUrls,
    failedUrls,
    handleImageLoadError,
  ]);

  const getStageImgClass = (_idx: number, isMultiSlide = false): string => {
    if (isEdgeHero && !isMultiSlide) {
      return 'block h-auto w-full object-contain select-none';
    }
    if (hdCleanMode && !isMultiSlide) {
      return 'block h-auto w-full object-contain select-none';
    }
    if (
      fitPresentation === 'full_width_natural' ||
      fitPresentation === 'full_width_balanced' ||
      !isExplicitContainMode
    ) {
      return 'block h-auto w-full object-contain select-none';
    }
    if (isMultiSlide) {
      return `mx-auto block h-auto w-full object-contain select-none ${
        studioMaxHeightCls || getKijiweniImageFullWidthBalancedClass('natural')
      }`;
    }
    return `mx-auto block h-auto w-full object-contain select-none ${studioMaxHeightCls || ''}`;
  };

  // Single photo: uncropped full-frame rendering + in-place retry for transient Cloudinary slowness
  if (total === 1) {
    if (failedUrls.has(0)) {
      if (!images[0].includes('res.cloudinary.com/')) return null;
      return (
        <div
          ref={albumRootRef}
          className={`${className} relative w-full ${
            isEdgeHero
              ? 'px-0'
              : hdCleanMode
                ? 'px-3.5 sm:px-5'
                : studioFrame
                  ? studioFrame.outerWrapClass
                  : ''
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setFailedUrls(new Set());
              setRawCloudinaryUrls(new Set());
              setLoadedUrls(new Set());
            }}
            className={`flex min-h-[160px] w-full flex-col items-center justify-center gap-2 border-y border-slate-200 bg-slate-100/90 px-4 py-6 text-center text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-200/70 ${
              hdCleanMode ? 'rounded-xl border' : ''
            }`}
          >
            <RefreshCw className="h-5 w-5 text-[#075E54]" aria-hidden="true" />
            <span>{tr('Picha inachelewa kufunguka · Gusa kujaribu tena', 'Photo loading delayed · Tap to retry')}</span>
          </button>
        </div>
      );
    }
    const singleImgSrc = resolveDisplaySrc(
      images[0],
      0,
      FEED_CLOUDINARY_WIDTH,
      'good'
    );
    const singleLoaded = loadedUrls.has(0);
    const showSingleBlur = !isEdgeHero && singleLoaded && shouldRenderAmbienceCanvas(0);
    return (
      <>
        <div
          ref={albumRootRef}
          className={`${className} relative w-full ${
            isEdgeHero
              ? 'px-0'
              : hdCleanMode
                ? 'px-3.5 sm:px-5'
                : studioFrame
                  ? studioFrame.outerWrapClass
                  : ''
          }`}
        >
          <div
            className={`relative w-full overflow-hidden ${
              flushTop
                ? 'rounded-t-2xl bg-slate-100'
                : flushEdge
                  ? 'border-y border-slate-100 bg-slate-100'
                  : hdCleanMode
                    ? 'rounded-xl border border-slate-200 bg-slate-50 shadow-xs'
                    : studioFrame
                      ? `${studioFrame.innerCornerClass} ${
                          isGalleryPadded
                            ? 'border border-slate-200/80 shadow-xs'
                            : 'border-y border-slate-200/80'
                        } ${studioBackdropCls}`
                      : 'border-y border-slate-200 bg-slate-100'
            }`}
          >
            {showSingleBlur && hasEnteredViewport && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-900/10 via-slate-950/15 to-slate-900/10"
              />
            )}
            <button
              type="button"
              onClick={(e) => handleMediaTap(e, 0)}
              aria-label={tr('Fungua picha kwa ukubwa kamili', 'Open full-size photo')}
              className="relative z-[1] block w-full cursor-zoom-in touch-manipulation focus-visible:outline-2 focus-visible:outline-[#1D4E89]"
            >
              {hasEnteredViewport ? (
                <div className="relative w-full">
                  {!singleLoaded && (
                    <div
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 animate-pulse bg-slate-200/75 ${
                        hdCleanMode ? 'min-h-[200px]' : 'min-h-[180px]'
                      }`}
                    />
                  )}
                  <img
                    ref={singleImgRef}
                    src={singleImgSrc}
                    alt={singleLoaded ? altBase : ''}
                    loading={priorityLoad || eagerLoad || effectiveEagerCount > 0 ? 'eager' : 'lazy'}
                    fetchPriority={priorityLoad ? 'high' : 'auto'}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onLoad={(e) => markImageLoaded(0, e.currentTarget)}
                    onError={() => handleImageLoadError(images[0], 0)}
                    className={`${getStageImgClass(0, false)} ${
                      singleLoaded ? 'opacity-100 transition-opacity duration-150' : 'min-h-[200px] opacity-0'
                    }`}
                  />
                </div>
              ) : (
                <div className={hdCleanMode ? 'aspect-[16/9] w-full bg-slate-100' : 'aspect-[4/3] w-full bg-slate-100'} />
              )}
            </button>
            {renderFloatingHeartsOverlay()}
            {enableWatermarkedDownload && (
              <button
                type="button"
                disabled={downloadingIdx !== null}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDownloadWatermarked(singleImgSrc, 0);
                }}
                aria-label={tr('Pakua picha yenye nembo ya @maloshadavid', 'Download watermarked photo')}
                title={tr('Pakua picha', 'Download photo')}
                className="absolute right-2.5 bottom-2.5 z-10 inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-[11px] font-bold text-white ring-1 ring-white/25 backdrop-blur-xs transition-colors hover:bg-black/90 disabled:opacity-60"
              >
                {downloadingIdx === 0 ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                )}
                <span>{downloadingIdx === 0 ? tr('Inapakua...', 'Saving...') : tr('Pakua', 'Download')}</span>
              </button>
            )}
          </div>
        </div>

        {lightboxIdx !== null && (
          <LightboxModal
            images={images}
            activeIndex={lightboxIdx}
            altBase={altBase}
            onClose={handleCloseLightbox}
            onPrev={handlePrev}
            onNext={handleNext}
            onSelectIndex={setLightboxIdx}
            enableWatermarkedDownload={enableWatermarkedDownload}
            downloading={downloadingIdx === lightboxIdx}
            onDownloadActive={() =>
              void handleDownloadWatermarked(
                resolveDisplaySrc(images[lightboxIdx] || '', lightboxIdx, 2048, 'ultra'),
                lightboxIdx
              )
            }
          />
        )}
      </>
    );
  }

  const safeSlideIndex = Math.min(activeSlide, total - 1);
  const currentSlideUrl = images[safeSlideIndex] || '';
  const slideFailed = failedUrls.has(safeSlideIndex);
  const visibleCount = expanded ? Math.min(total, expandedLimit) : Math.min(total, initialPreviewLimit);
  const visibleImages = images.slice(0, visibleCount);
  const hiddenRemaining = Math.max(0, total - visibleCount);

  return (
    <>
      <div
        ref={albumRootRef}
        onMouseEnter={() => setIsPausedByPointer(true)}
        onMouseLeave={() => setIsPausedByPointer(false)}
        className={`${className} w-full overflow-hidden border-y border-slate-200 bg-white`}
      >
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/75 px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0E2640] tabular-nums">
            <Images className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />
            <span>
              {viewMode === 'slide'
                ? tr(
                    `Slide #${safeSlideIndex + 1} / ${total}`,
                    `Slide #${safeSlideIndex + 1} / ${total}`
                  )
                : tr(
                    `Albamu ya picha ${total} (#1–#${total})`,
                    `${total} photo album (#1–#${total})`
                  )}
            </span>
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            {viewMode === 'slide' && (
              <button
                type="button"
                onClick={() => setAutoPlay((prev) => !prev)}
                aria-pressed={autoPlay}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  autoPlay
                    ? 'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-300 hover:bg-emerald-200'
                    : 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100'
                }`}
              >
                {autoPlay ? (
                  <>
                    <Pause className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Auto-Slide', 'Auto-Slide')}</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Endeleza Slide', 'Play Slide')}</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setViewMode((prev) => (prev === 'slide' ? 'grid' : 'slide'))}
              className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#1D4E89] transition-colors hover:bg-sky-50"
            >
              {viewMode === 'slide' ? (
                <>
                  <LayoutGrid className="h-3 w-3" aria-hidden="true" />
                  <span>{tr(`Gridi (${total})`, `Grid (${total})`)}</span>
                </>
              ) : (
                <>
                  <Images className="h-3 w-3" aria-hidden="true" />
                  <span>{tr('Hali ya Slide', 'Slide View')}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {viewMode === 'slide' ? (
          <div>
            {/* Active Auto-Slide Stage — Full Width Matching Single Photo */}
            <div
              onTouchStart={(e) => {
                touchStartXRef.current = e.touches[0]?.clientX ?? null;
                setIsPausedByPointer(true);
              }}
              onTouchEnd={(e) => {
                const startX = touchStartXRef.current;
                const endX = e.changedTouches[0]?.clientX ?? null;
                touchStartXRef.current = null;
                setIsPausedByPointer(false);
                if (startX !== null && endX !== null) {
                  const delta = endX - startX;
                  if (delta >= 40) handleSlidePrev();
                  else if (delta <= -40) handleSlideNext();
                }
              }}
              className={
                variant === 'poster_card' && isGalleryPadded && !isFullWidthMode
                  ? 'relative w-full overflow-hidden bg-gradient-to-br from-slate-100 via-slate-50 to-slate-200/80 p-3 sm:p-4'
                  : `relative w-full overflow-hidden ${studioFrame ? studioFrame.outerWrapClass : ''}`
              }
            >
              <div
                className={
                  variant === 'poster_card' && isGalleryPadded && !isFullWidthMode
                    ? 'relative overflow-hidden rounded-xl bg-white shadow-[0_12px_28px_-10px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/10'
                    : studioFrame
                      ? `relative w-full overflow-hidden ${studioFrame.innerCornerClass} ${studioBackdropCls}`
                      : 'relative w-full bg-slate-100'
                }
              >
              {shouldRenderAmbienceCanvas(safeSlideIndex) && hasEnteredViewport && currentSlideUrl && !slideFailed && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-900/10 via-slate-950/15 to-slate-900/10"
                />
              )}
              {!slideFailed ? (
                <button
                  type="button"
                  onClick={(e) => handleMediaTap(e, safeSlideIndex)}
                  aria-label={tr(
                    `Fungua picha #${safeSlideIndex + 1} kwa ukubwa kamili`,
                    `Open photo #${safeSlideIndex + 1} fullscreen`
                  )}
                  className="relative z-[1] block w-full cursor-zoom-in touch-manipulation focus-visible:outline-2 focus-visible:outline-[#1D4E89]"
                >
                  {hasEnteredViewport ? (
                    <img
                      ref={slideImgRef}
                      src={resolveDisplaySrc(currentSlideUrl, safeSlideIndex, FEED_CLOUDINARY_WIDTH, 'good')}
                      alt={loadedUrls.has(safeSlideIndex) ? `${altBase} #${safeSlideIndex + 1}` : ''}
                      loading={safeSlideIndex < effectiveEagerCount ? 'eager' : 'lazy'}
                      fetchPriority={priorityLoad ? 'high' : 'auto'}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onLoad={(e) => markImageLoaded(safeSlideIndex, e.currentTarget)}
                      onError={() => handleImageLoadError(currentSlideUrl, safeSlideIndex)}
                      className={`${getStageImgClass(safeSlideIndex, true)} ${
                        loadedUrls.has(safeSlideIndex)
                          ? 'opacity-100 transition-opacity duration-100'
                          : 'min-h-[160px] bg-slate-50/60 opacity-0'
                      }`}
                    />
                  ) : (
                    <div className="aspect-[4/3] w-full bg-slate-50" />
                  )}
                </button>
              ) : (
                <div className="flex min-h-[260px] w-full items-center justify-center text-xs font-semibold text-slate-400">
                  #{safeSlideIndex + 1}
                </div>
              )}

              {renderFloatingHeartsOverlay()}
              </div>

              {/* Top Slide Counter & Fullscreen / Download Controls */}
              <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-10 flex items-center justify-between gap-2">
                <span className="rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums backdrop-blur-xs">
                  #{safeSlideIndex + 1} / {total}
                </span>
                <div className="pointer-events-auto flex items-center gap-1.5">
                  {enableWatermarkedDownload && currentSlideUrl && !slideFailed && (
                    <button
                      type="button"
                      disabled={downloadingIdx !== null}
                      onClick={() => void handleDownloadWatermarked(currentSlideUrl, safeSlideIndex)}
                      aria-label={tr('Pakua picha hii', 'Download this photo')}
                      className="inline-flex h-8 items-center gap-1 rounded-full bg-black/70 px-2.5 text-[11px] font-semibold text-white ring-1 ring-white/25 backdrop-blur-xs hover:bg-black/90 disabled:opacity-60"
                    >
                      {downloadingIdx === safeSlideIndex ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="h-3 w-3 text-amber-300" aria-hidden="true" />
                      )}
                      <span>{downloadingIdx === safeSlideIndex ? tr('Inapakua...', 'Saving...') : tr('Pakua', 'Download')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLightboxIdx(safeSlideIndex)}
                    aria-label={tr('Panua picha', 'Expand photo')}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-black/65 px-2.5 text-[11px] font-semibold text-white ring-1 ring-white/20 backdrop-blur-xs hover:bg-black/85"
                  >
                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                    <span className="hidden sm:inline">{tr('Kuza', 'Zoom')}</span>
                  </button>
                </div>
              </div>

              {/* Left / Right Manual Navigation Buttons */}
              <button
                type="button"
                onClick={handleSlidePrev}
                aria-label={tr('Picha iliyotangulia', 'Previous photo')}
                className="absolute top-1/2 left-2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white ring-1 ring-white/20 backdrop-blur-xs transition-colors hover:bg-black/85"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleSlideNext}
                aria-label={tr('Picha inayofuata', 'Next photo')}
                className="absolute top-1/2 right-2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white ring-1 ring-white/20 backdrop-blur-xs transition-colors hover:bg-black/85"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>

              {/* Progress Dot Indicator */}
              {total <= 12 && (
                <div className="pointer-events-none absolute right-0 bottom-2.5 left-0 z-10 flex items-center justify-center gap-1.5 px-3">
                  {images.map((_, idx) => (
                    <button
                      key={`dot-${idx}`}
                      type="button"
                      onClick={() => setActiveSlide(idx)}
                      aria-label={`${tr('Nenda picha', 'Go to photo')} #${idx + 1}`}
                      className={`pointer-events-auto h-1.5 rounded-full transition-all ${
                        idx === safeSlideIndex
                          ? 'w-5 bg-amber-400 shadow-xs'
                          : 'w-1.5 bg-white/50 hover:bg-white/80'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Horizontal Clickable Thumbnail Strip */}
            <div
              ref={thumbStripRef}
              className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 bg-slate-50/60 px-3 py-2"
            >
              {(hasEnteredViewport || hasEagerImages) &&
                images.map((url, idx) => {
                if (total > 24 && Math.abs(idx - safeSlideIndex) > 12 && idx !== 0 && idx !== total - 1) {
                  return null;
                }
                const isActive = idx === safeSlideIndex;
                const failed = failedUrls.has(idx);
                return (
                  <button
                    key={`thumb-${idx}-${url}`}
                    type="button"
                    data-thumb-index={idx}
                    onClick={() => setActiveSlide(idx)}
                    aria-label={`${altBase} #${idx + 1}`}
                    className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-md border-2 transition-all sm:h-14 sm:w-14 ${
                      isActive
                        ? 'border-[#1D4E89] ring-2 ring-[#1D4E89]/25'
                        : 'border-slate-200 opacity-75 hover:opacity-100'
                    }`}
                  >
                    {!failed && (idx < effectiveEagerCount || Math.abs(idx - safeSlideIndex) <= 1) ? (
                      <img
                        src={optimizeCloudinaryUrl(url, 160, { quality: 'good' })}
                        alt={`#${idx + 1}`}
                        loading={idx < effectiveEagerCount ? 'eager' : 'lazy'}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setFailedUrls((prev) => new Set(prev).add(idx))}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center bg-slate-200 text-[10px] font-bold text-slate-600">
                        #{idx + 1}
                      </span>
                    )}
                    <span
                      className={`absolute right-0 bottom-0 rounded-tl px-1 text-[9px] font-bold text-white tabular-nums ${
                        isActive ? 'bg-[#1D4E89]' : 'bg-black/70'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-2.5 sm:p-3">
            <div
              className={`grid gap-1.5 sm:gap-2 ${
                total === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'
              }`}
            >
              {visibleImages.map((url, idx) => {
                const isOverflowTile =
                  !expanded && hiddenRemaining > 0 && idx === visibleImages.length - 1;
                const failed = failedUrls.has(idx);
                return (
                  <div
                    key={`${idx}-${url}`}
                    className="group relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (isOverflowTile) {
                          setExpanded(true);
                        } else {
                          setActiveSlide(idx);
                          setLightboxIdx(idx);
                        }
                      }}
                      aria-label={
                        isOverflowTile
                          ? tr(`Onyesha picha ${hiddenRemaining} zilizobaki`, `Show ${hiddenRemaining} more photos`)
                          : `${altBase} #${idx + 1}`
                      }
                      className="relative block h-full w-full focus-visible:outline-2 focus-visible:outline-[#1D4E89]"
                    >
                      {!failed && (hasEnteredViewport || idx < effectiveEagerCount) ? (
                        <img
                          src={optimizeCloudinaryUrl(url, 800, { quality: 'ultra' })}
                          alt={`${altBase} #${idx + 1}`}
                          loading={idx < effectiveEagerCount ? 'eager' : 'lazy'}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() => setFailedUrls((prev) => new Set(prev).add(idx))}
                          className="h-full w-full bg-slate-100 object-contain"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[11px] font-medium text-slate-400">
                          #{idx + 1}
                        </div>
                      )}

                      <span className="absolute top-1.5 left-1.5 rounded bg-[#0E2640]/85 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums shadow-xs">
                        #{idx + 1}
                      </span>

                      {isOverflowTile && (
                        <span className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/60 text-white backdrop-blur-[1px] transition-colors group-hover:bg-slate-950/70">
                          <span className="font-display text-xl font-extrabold tabular-nums">
                            +{hiddenRemaining}
                          </span>
                          <span className="mt-0.5 text-[11px] font-semibold">
                            {tr('Fungua zote', 'Show all')}
                          </span>
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            {total > initialPreviewLimit && (
              <div className="mt-2.5 flex justify-center gap-2">
                {expanded && hiddenRemaining > 0 ? (
                  <button
                    type="button"
                    onClick={() => setExpandedLimit((prev) => prev + 36)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-bold text-[#0E2640] hover:border-[#1D4E89] hover:text-[#1D4E89]"
                  >
                    <span>
                      {tr(
                        `Pakia picha zaidi (${hiddenRemaining} zimesalia)`,
                        `Load more photos (${hiddenRemaining} remaining)`
                      )}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setExpanded((prev) => !prev);
                      setExpandedLimit(30);
                    }}
                    className="text-[11px] font-bold text-[#1D4E89] hover:underline"
                  >
                    {expanded
                      ? tr('Fupisha albamu', 'Collapse album')
                      : tr(`Onyesha zote (${total})`, `View all (${total})`)}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {lightboxIdx !== null && (
        <LightboxModal
          images={images}
          activeIndex={lightboxIdx}
          altBase={altBase}
          onClose={handleCloseLightbox}
          onPrev={handlePrev}
          onNext={handleNext}
          onSelectIndex={setLightboxIdx}
          enableWatermarkedDownload={enableWatermarkedDownload}
          downloading={downloadingIdx === lightboxIdx}
          onDownloadActive={() =>
            void handleDownloadWatermarked(
              resolveDisplaySrc(images[lightboxIdx] || '', lightboxIdx, 2048, 'ultra'),
              lightboxIdx
            )
          }
        />
      )}
    </>
  );
};

interface LightboxModalProps {
  images: string[];
  activeIndex: number;
  altBase: string;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSelectIndex: (idx: number) => void;
  enableWatermarkedDownload?: boolean;
  downloading?: boolean;
  onDownloadActive?: () => void;
}

const LightboxModal: React.FC<LightboxModalProps> = ({
  images,
  activeIndex,
  altBase,
  onClose,
  onPrev,
  onNext,
  onSelectIndex,
  enableWatermarkedDownload = false,
  downloading = false,
  onDownloadActive,
}) => {
  const { tr } = useLanguage();
  const total = images.length;
  const activeUrl = images[activeIndex] || '';
  const [lightboxAutoSlide, setLightboxAutoSlide] = useState(false);
  const [lightboxProxied, setLightboxProxied] = useState<Set<number>>(() => new Set());

  const canProxyLightboxUrl = (rawUrl: string): boolean => {
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) return false;
    if (rawUrl.includes('res.cloudinary.com')) return false;
    if (typeof window !== 'undefined') {
      const host = window.location.hostname.toLowerCase();
      if (host.endsWith('.web.app') || host.endsWith('.firebaseapp.com')) return false;
    }
    return true;
  };

  useEffect(() => {
    if (!lightboxAutoSlide || total <= 1) return;
    const timer = window.setInterval(() => {
      onNext();
    }, AUTO_SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [lightboxAutoSlide, total, onNext]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr(`Picha ${activeIndex + 1} kati ya ${total}`, `Photo ${activeIndex + 1} of ${total}`)}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex flex-col bg-slate-950/95 text-white backdrop-blur-sm"
    >
      {/* Top Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3"
      >
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-white/10 px-3 py-1 text-xs font-bold tabular-nums">
            #{activeIndex + 1} / {total}
          </span>
          {total > 1 && (
            <button
              type="button"
              onClick={() => setLightboxAutoSlide((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                lightboxAutoSlide
                  ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/50'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {lightboxAutoSlide ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Simama Slide', 'Pause Slide')}</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Auto-Slide', 'Auto-Slide')}</span>
                </>
              )}
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {enableWatermarkedDownload && onDownloadActive && (
            <button
              type="button"
              disabled={downloading}
              onClick={onDownloadActive}
              aria-label={tr('Pakua picha yenye nembo ya @maloshadavid', 'Download watermarked photo')}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-amber-500 px-3.5 text-xs font-bold text-[#0B1F35] transition-colors hover:bg-amber-400 disabled:opacity-60"
            >
              {downloading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{downloading ? tr('Inapakua...', 'Downloading...') : tr('Pakua Picha', 'Download')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Funga picha', 'Close viewer')}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Image Stage */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex min-h-0 flex-1 items-center justify-center p-3 sm:p-6"
      >
        {total > 1 && (
          <button
            type="button"
            onClick={onPrev}
            aria-label={tr('Picha iliyotangulia', 'Previous photo')}
            className="absolute left-2 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/20 hover:bg-black/80 sm:left-5"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        <img
          src={
            canProxyLightboxUrl(activeUrl) && lightboxProxied.has(activeIndex)
              ? `/api/news-image-proxy?url=${encodeURIComponent(activeUrl)}`
              : optimizeCloudinaryUrl(activeUrl, 2048, { quality: 'ultra' })
          }
          alt={`${altBase} #${activeIndex + 1}`}
          referrerPolicy="no-referrer"
          onError={() => {
            if (canProxyLightboxUrl(activeUrl) && !lightboxProxied.has(activeIndex)) {
              setLightboxProxied((prev) => new Set(prev).add(activeIndex));
            }
          }}
          className="max-h-full max-w-full rounded-lg object-contain select-none"
        />

        {total > 1 && (
          <button
            type="button"
            onClick={onNext}
            aria-label={tr('Picha inayofuata', 'Next photo')}
            className="absolute right-2 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/20 hover:bg-black/80 sm:right-5"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>

      {/* Quick Thumbnail Window Strip for Large Albums */}
      {total > 1 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="border-t border-white/10 bg-black/50 px-4 py-2.5"
        >
          <div className="mx-auto flex max-w-4xl items-center gap-1.5 overflow-x-auto pb-0.5">
            {images.map((url, idx) => {
              if (total > 40 && Math.abs(idx - activeIndex) > 15 && idx !== 0 && idx !== total - 1) {
                return null;
              }
              const isCurrent = idx === activeIndex;
              return (
                <button
                  key={`${idx}-${url}`}
                  type="button"
                  onClick={() => onSelectIndex(idx)}
                  aria-label={`#${idx + 1}`}
                  className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-md border-2 transition-all ${
                    isCurrent ? 'border-amber-400 scale-105' : 'border-transparent opacity-60 hover:opacity-100'
                  }`}
                >
                  <img
                    src={optimizeCloudinaryUrl(url, 128)}
                    alt={`#${idx + 1}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute bottom-0 right-0 rounded-tl bg-black/75 px-1 text-[9px] font-bold text-white tabular-nums">
                    {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
