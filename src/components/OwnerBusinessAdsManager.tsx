import React, { useRef, useState } from 'react';
import {
  BadgeCheck,
  Check,
  Crop,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  ImagePlus,
  Link2,
  ListChecks,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquareQuote,
  Phone,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Unlock,
  Upload,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import { BusinessAd, BusinessXMaoniTheme, BusinessXMaoniVerify } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  optimizeCloudinaryUrl,
  prepareSharedImageFile,
  uploadImageToCloudinary,
  uploadVideoToCloudinary,
} from '../services/cloudinaryService';
import { BusinessAdInput } from '../services/forumService';
import {
  downloadBusinessPosterHd,
  formatContactHref,
  formatWhatsappHref,
} from '../utils/businessPosterExport';
import { BusinessPosterStage } from './BusinessPosterStage';
import { ImageResizeModal } from './ImageResizeModal';
import { SafeRangeSlider, StudioAccordion } from './StudioUiPrimitives';

interface OwnerBusinessAdsManagerProps {
  ads: BusinessAd[];
  hideBusinessIcon: boolean;
  hideBusinessIconInMchart: boolean;
  onToggleHideBusinessIcon: () => Promise<void>;
  onToggleHideBusinessIconInMchart: () => Promise<void>;
  onSetAllBusinessIconsHidden?: (hideAll: boolean) => Promise<void>;
  onCreateAd: (input: BusinessAdInput) => Promise<void>;
  onUpdateAd: (adId: string, input: BusinessAdInput) => Promise<void>;
  onToggleAdActive: (adId: string, nextActive: boolean) => Promise<void>;
  onDeleteAd: (adId: string) => Promise<void>;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

export const OwnerBusinessAdsManager: React.FC<OwnerBusinessAdsManagerProps> = ({
  ads,
  hideBusinessIcon,
  hideBusinessIconInMchart,
  onToggleHideBusinessIcon,
  onToggleHideBusinessIconInMchart,
  onSetAllBusinessIconsHidden,
  onCreateAd,
  onUpdateAd,
  onToggleAdActive,
  onDeleteAd,
  onToast,
}) => {
  const { tr } = useLanguage();
  const formTopRef = useRef<HTMLFormElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [badgeLabel, setBadgeLabel] = useState('Biashara Rasmi');
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [logoImageUrl, setLogoImageUrl] = useState('');
  const [logoSize, setLogoSize] = useState<number>(80);
  const [logoOnCanvas, setLogoOnCanvas] = useState(true);
  const [logoPosX, setLogoPosX] = useState<number>(14);
  const [logoPosY, setLogoPosY] = useState<number>(18);

  const [xMaoniEnabled, setXMaoniEnabled] = useState(false);
  const [xMaoniText, setXMaoniText] = useState('');
  const [xMaoniAuthorName, setXMaoniAuthorName] = useState('');
  const [xMaoniHandle, setXMaoniHandle] = useState('');
  const [xMaoniTheme, setXMaoniTheme] = useState<BusinessXMaoniTheme>('dark');
  const [xMaoniVerify, setXMaoniVerify] = useState<BusinessXMaoniVerify>('blue');
  const [xMaoniPosX, setXMaoniPosX] = useState<number>(50);
  const [xMaoniPosY, setXMaoniPosY] = useState<number>(78);
  const [xMaoniWidthPct, setXMaoniWidthPct] = useState<number>(84);

  const [dragLocked, setDragLocked] = useState(true);
  const [videoUrl, setVideoUrl] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null);
  const [pendingCropTarget, setPendingCropTarget] = useState<'cover' | 'logo'>('cover');
  const [preparingRecropTarget, setPreparingRecropTarget] = useState<'cover' | 'logo' | null>(null);
  const [downloadingPoster, setDownloadingPoster] = useState(false);

  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [togglingGlobal, setTogglingGlobal] = useState(false);
  const [togglingMchart, setTogglingMchart] = useState(false);
  const [togglingAll, setTogglingAll] = useState(false);
  const [busyAdId, setBusyAdId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const resetForm = () => {
    setEditingAdId(null);
    setTitle('');
    setBadgeLabel('Biashara Rasmi');
    setDescription('');
    setLinkUrl('');
    setCtaLabel('');
    setContactInfo('');
    setWhatsappNumber('');
    setImageUrl('');
    setLogoImageUrl('');
    setLogoSize(80);
    setLogoOnCanvas(true);
    setLogoPosX(14);
    setLogoPosY(18);
    setXMaoniEnabled(false);
    setXMaoniText('');
    setXMaoniAuthorName('');
    setXMaoniHandle('');
    setXMaoniTheme('dark');
    setXMaoniVerify('blue');
    setXMaoniPosX(50);
    setXMaoniPosY(78);
    setXMaoniWidthPct(84);
    setDragLocked(true);
    setVideoUrl('');
    setIsActive(true);
  };

  const startEdit = (ad: BusinessAd) => {
    setEditingAdId(ad.adId);
    setTitle(ad.title || '');
    setBadgeLabel(ad.badgeLabel || 'Biashara Rasmi');
    setDescription(ad.description || '');
    setLinkUrl(ad.linkUrl || '');
    setCtaLabel(ad.ctaLabel || '');
    setContactInfo(ad.contactInfo || '');
    setWhatsappNumber(ad.whatsappNumber || '');
    setImageUrl(ad.imageUrl || '');
    setLogoImageUrl(ad.logoImageUrl || '');
    setLogoSize(typeof ad.logoSize === 'number' && ad.logoSize >= 48 ? ad.logoSize : 80);
    setLogoOnCanvas(ad.logoOnCanvas !== false);
    setLogoPosX(typeof ad.logoPosX === 'number' ? ad.logoPosX : 14);
    setLogoPosY(typeof ad.logoPosY === 'number' ? ad.logoPosY : 18);
    setXMaoniEnabled(Boolean(ad.xMaoniEnabled));
    setXMaoniText(ad.xMaoniText || '');
    setXMaoniAuthorName(ad.xMaoniAuthorName || '');
    setXMaoniHandle(ad.xMaoniHandle || '');
    setXMaoniTheme(ad.xMaoniTheme || 'dark');
    setXMaoniVerify(ad.xMaoniVerify || 'blue');
    setXMaoniPosX(typeof ad.xMaoniPosX === 'number' ? ad.xMaoniPosX : 50);
    setXMaoniPosY(typeof ad.xMaoniPosY === 'number' ? ad.xMaoniPosY : 78);
    setXMaoniWidthPct(typeof ad.xMaoniWidthPct === 'number' ? ad.xMaoniWidthPct : 84);
    setDragLocked(true);
    setVideoUrl(ad.videoUrl || '');
    setIsActive(Boolean(ad.isActive));
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    onToast(tr(`Unahariri: ${ad.title}. Gusa sehemu za accordion hapa chini.`, `Editing: ${ad.title}. Tap any accordion section below.`));
  };

  const notifyLockedDrag = () => {
    onToast(
      tr(
        'Ulinzi umewashwa kuzuia kuburuta kimakosa. Gusa "Fungua Kuburuta" kwanza ili kusogeza.',
        'Drag protection is ON to prevent accidental movement. Tap "Unlock Drag" first.'
      )
    );
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPendingCropTarget('cover');
    setPendingCropFile(file);
  };

  const handleLogoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPendingCropTarget('logo');
    setPendingCropFile(file);
  };

  const handleOpenRecrop = async (target: 'cover' | 'logo', sourceUrl: string) => {
    if (!sourceUrl.trim() || preparingRecropTarget) return;
    setPreparingRecropTarget(target);
    try {
      const resp = await fetch(sourceUrl.trim(), { mode: 'cors' });
      if (!resp.ok) throw new Error('Fetch failed');
      const blob = await resp.blob();
      const mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
      const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
      const file = new File([blob], `${target}-edit.${ext}`, { type: mime });
      setPendingCropTarget(target);
      setPendingCropFile(file);
    } catch {
      onToast(
        tr(
          'Picha hii ya kiungo cha nje haiwezi kukatwa moja kwa moja. Pakia faili kutoka kwenye simu/kompyuta ili ku-crop.',
          'External image URL cannot be cropped directly. Please upload the photo file to crop.'
        ),
        'error'
      );
    } finally {
      setPreparingRecropTarget(null);
    }
  };

  const handleCropConfirmed = async (croppedFile: File) => {
    const target = pendingCropTarget;
    setPendingCropFile(null);
    if (target === 'logo') {
      setUploadingLogo(true);
    } else {
      setUploadingImage(true);
    }
    try {
      const prepared = await prepareSharedImageFile(croppedFile);
      const url = await uploadImageToCloudinary(prepared);
      if (target === 'logo') {
        setLogoImageUrl(url);
        setLogoOnCanvas(true);
        onToast(tr('Picha ya duara (logo) imepakiwa!', 'Circular brand photo uploaded!'));
      } else {
        setImageUrl(url);
        onToast(tr('Picha ya biashara imepakiwa kikamilifu!', 'Business photo uploaded!'));
      }
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kupakia picha.', 'Failed to upload image.'),
        'error'
      );
    } finally {
      if (target === 'logo') {
        setUploadingLogo(false);
      } else {
        setUploadingImage(false);
      }
    }
  };

  const handleVideoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingVideo(true);
    setVideoProgress(2);
    try {
      const res = await uploadVideoToCloudinary(file, (pct) => setVideoProgress(pct));
      setVideoUrl(res.secureUrl);
      if (!imageUrl && res.thumbnailUrl) {
        setImageUrl(res.thumbnailUrl);
      }
      onToast(tr('Video ya tangazo imepakiwa!', 'Ad video uploaded!'));
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kupakia video.', 'Failed to upload video.'),
        'error'
      );
    } finally {
      setUploadingVideo(false);
      setVideoProgress(0);
    }
  };

  const handleDownloadPreviewPoster = async () => {
    if (!title.trim() && !imageUrl.trim() && !logoImageUrl.trim() && !xMaoniEnabled) {
      onToast(tr('Weka kichwa au picha ya tangazo kwanza.', 'Add a business title or image first.'), 'error');
      return;
    }
    setDownloadingPoster(true);
    try {
      const mode = await downloadBusinessPosterHd({
        title: title.trim() || 'Biashara Rasmi',
        badgeLabel: badgeLabel.trim() || 'Biashara Rasmi',
        description: description.trim(),
        imageUrl: imageUrl.trim(),
        logoImageUrl: logoImageUrl.trim(),
        logoSize,
        logoOnCanvas,
        logoPosX,
        logoPosY,
        xMaoniEnabled,
        xMaoniText: xMaoniText.trim(),
        xMaoniAuthorName: xMaoniAuthorName.trim(),
        xMaoniHandle: xMaoniHandle.trim(),
        xMaoniTheme,
        xMaoniVerify,
        xMaoniPosX,
        xMaoniPosY,
        xMaoniWidthPct,
        whatsappNumber: whatsappNumber.trim(),
        contactInfo: contactInfo.trim(),
        linkUrl: linkUrl.trim(),
      });
      onToast(
        mode === 'poster'
          ? tr('Poster ya biashara (HD) imehifadhiwa!', 'HD Business Poster saved!')
          : tr('Picha ya ubora wa juu imehifadhiwa!', 'High-resolution photo saved!')
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kuhifadhi poster.', 'Failed to save poster.'),
        'error'
      );
    } finally {
      setDownloadingPoster(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onToast(tr('Weka jina la biashara kwanza.', 'Please enter a business name first.'), 'error');
      return;
    }
    setSubmitting(true);
    try {
      const payload: BusinessAdInput = {
        title: title.trim(),
        badgeLabel: badgeLabel.trim() || 'Biashara Rasmi',
        description: description.trim(),
        imageUrl: imageUrl.trim(),
        logoImageUrl: logoImageUrl.trim(),
        logoSize,
        logoOnCanvas,
        logoPosX,
        logoPosY,
        xMaoniEnabled,
        xMaoniText: xMaoniText.trim(),
        xMaoniAuthorName: xMaoniAuthorName.trim(),
        xMaoniHandle: xMaoniHandle.trim(),
        xMaoniTheme,
        xMaoniVerify,
        xMaoniPosX,
        xMaoniPosY,
        xMaoniWidthPct,
        videoUrl: videoUrl.trim(),
        linkUrl: linkUrl.trim(),
        ctaLabel: ctaLabel.trim(),
        contactInfo: contactInfo.trim(),
        whatsappNumber: whatsappNumber.trim(),
        isActive,
      };
      if (editingAdId) {
        await onUpdateAd(editingAdId, payload);
      } else {
        await onCreateAd(payload);
      }
      resetForm();
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kuhifadhi tangazo la biashara.', 'Failed to save business ad.'),
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappPreviewHref = formatWhatsappHref(whatsappNumber, title);
  const contactPreviewHref = contactInfo ? formatContactHref(contactInfo) : null;

  return (
    <div className="space-y-3">
      <form
        ref={formTopRef}
        onSubmit={handleSubmit}
        className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <div className="flex items-center gap-2">
            <Store className="h-4 w-4 text-amber-700" aria-hidden="true" />
            <h3 className="text-sm font-extrabold text-slate-900">
              {editingAdId
                ? tr(`Hariri: ${title || 'Tangazo'}`, `Editing: ${title || 'Business Ad'}`)
                : tr('Studio ya Matangazo ya Biashara', 'Commercial Business Studio')}
            </h3>
          </div>
          {editingAdId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Ghairi Kuhariri', 'Cancel Edit')}</span>
            </button>
          )}
        </div>

        <input
          ref={imageInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handleImagePick}
          className="sr-only"
        />
        <input
          ref={logoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handleLogoPick}
          className="sr-only"
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/3gpp,video/x-matroska"
          onChange={handleVideoPick}
          className="sr-only"
        />

        {/* 1. LIVE POSTER PREVIEW + DRAG PROTECTION + DRAGGABLE CIRCLE & X-MAONI */}
        <StudioAccordion
          title={tr('Hakiki Poster Live & Buruta Duara / MAONI', 'Live Poster Preview & Drag Canvas')}
          subtitle={
            dragLocked
              ? tr('Ulinzi umewashwa · Gusa kuona unavyoandaa tangazo', 'Drag protection ON · Tap to preview & position')
              : tr('Buruta wazi · Sogeza picha ya duara & kadi ya MAONI', 'Unlocked · Drag circular logo & X MAONI card')
          }
          icon={<Eye className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
          tone="navy"
          defaultOpen={false}
          headerRight={
            <span
              className={`rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase ${
                dragLocked
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-200 text-amber-950'
              }`}
            >
              {dragLocked ? tr('Imefungwa', 'Locked') : tr('Buruta Wazi', 'Drag ON')}
            </span>
          }
        >
          <div className="space-y-3">
            {/* Drag Protection Lock Bar */}
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                dragLocked
                  ? 'border-emerald-200 bg-emerald-50/90 text-emerald-950'
                  : 'border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <ShieldCheck
                  className={`h-4 w-4 shrink-0 ${dragLocked ? 'text-emerald-700' : 'text-amber-700'}`}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-bold leading-snug">
                  {dragLocked
                    ? tr(
                        'Ulinzi Umewashwa — duara na kadi ya MAONI haviwezi kusogea kimakosa.',
                        'Drag Lock ON — circular photo & X MAONI cannot move accidentally.'
                      )
                    : tr(
                        'Ulinzi Umezimwa — buruta picha ya duara au kadi ya MAONI popote kwenye poster.',
                        'Unlocked — drag the circular photo or X MAONI card anywhere on the poster.'
                      )}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setDragLocked((prev) => !prev)}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                  dragLocked
                    ? 'bg-[#0E2640] text-amber-300 hover:bg-[#163A5F]'
                    : 'border border-amber-400 bg-white text-amber-950 hover:bg-amber-100'
                }`}
              >
                {dragLocked ? (
                  <>
                    <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Fungua Kuburuta', 'Unlock Drag')}</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Funga Ulinzi', 'Lock Position')}</span>
                  </>
                )}
              </button>
            </div>

            {/* WYSIWYG Commercial Poster Live Canvas */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#FAFBFD] shadow-sm">
              <BusinessPosterStage
                data={{
                  title,
                  badgeLabel,
                  description,
                  imageUrl,
                  logoImageUrl,
                  logoSize,
                  logoOnCanvas,
                  logoPosX,
                  logoPosY,
                  xMaoniEnabled,
                  xMaoniText,
                  xMaoniAuthorName,
                  xMaoniHandle,
                  xMaoniTheme,
                  xMaoniVerify,
                  xMaoniPosX,
                  xMaoniPosY,
                  xMaoniWidthPct,
                  videoUrl,
                }}
                interactiveDrag
                dragLocked={dragLocked}
                onChangeLogoPos={(x, y) => {
                  setLogoPosX(x);
                  setLogoPosY(y);
                }}
                onChangeMaoniPos={(x, y) => {
                  setXMaoniPosX(x);
                  setXMaoniPosY(y);
                }}
                onBlockedDrag={notifyLockedDrag}
                renderVideo={
                  videoUrl ? (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                      <video
                        src={videoUrl}
                        controls
                        playsInline
                        preload="metadata"
                        className="max-h-[320px] w-full object-contain"
                      />
                    </div>
                  ) : undefined
                }
              />

              {(whatsappPreviewHref || linkUrl.trim() || contactInfo.trim()) && (
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-100/80 px-4 py-3">
                  {whatsappPreviewHref && (
                    <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#128C7E] px-3 py-1.5 text-[11px] font-extrabold text-white">
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{tr('Chat WhatsApp Sasa', 'WhatsApp Now')}</span>
                    </span>
                  )}
                  {linkUrl.trim() && (
                    <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#091A30] px-3 py-1.5 text-[11px] font-bold text-amber-300">
                      <span>{ctaLabel.trim() || tr('Tembelea Biashara', 'Visit Business')}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </span>
                  )}
                  {contactInfo.trim() && (
                    <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-800">
                      <Phone className="h-3 w-3 text-[#091A30]" aria-hidden="true" />
                      <span>{contactPreviewHref ? contactInfo.trim() : contactInfo.trim()}</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setLogoPosX(14);
                  setLogoPosY(18);
                  setXMaoniPosX(50);
                  setXMaoniPosY(78);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-bold text-slate-700 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>{tr('Rejesha Nafasi Mwanzo', 'Reset Positions')}</span>
              </button>

              <button
                type="button"
                disabled={downloadingPoster}
                onClick={() => void handleDownloadPreviewPoster()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-60"
              >
                {downloadingPoster ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{tr('Pakua Hakiki (HD PNG)', 'Save Preview HD PNG')}</span>
              </button>
            </div>
          </div>
        </StudioAccordion>

        {/* 2. VISIBILITY TOGGLES (KIJIWENI VS MCHART) */}
        <StudioAccordion
          title={tr('Muonekano wa Icon (Kijiweni & Mchart)', 'Business Icon Visibility (Kijiweni & Mchart)')}
          subtitle={`${tr('Kijiweni', 'Kijiweni')}: ${hideBusinessIcon ? tr('Imefichwa', 'Hidden') : tr('Inaonekana', 'Visible')} · Mchart: ${hideBusinessIconInMchart ? tr('Imefichwa', 'Hidden') : tr('Inaonekana', 'Visible')}`}
          icon={<Store className="h-4 w-4 text-amber-700" aria-hidden="true" />}
          tone="slate"
          defaultOpen={true}
        >
          {onSetAllBusinessIconsHidden && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-slate-900">
                  {hideBusinessIcon && hideBusinessIconInMchart
                    ? tr('Icon ya biashara imefichwa kote (Kijiweni & Mchart)', 'Business icon hidden everywhere (Kijiweni & Mchart)')
                    : tr('Ficha au Onyesha Icon Kote kwa Pamoja', 'Hide or Show Business Icon Everywhere')}
                </p>
                <p className="text-[11px] text-slate-500">
                  {tr(
                    'Bonyeza mara moja kuficha au kuonyesha Kijiweni, Fursa, Makala na Mchart.',
                    'One tap to hide or show across Kijiweni, Fursa, Makala & Mchart.'
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={togglingAll || togglingGlobal || togglingMchart}
                onClick={async () => {
                  const shouldHideAll = !(hideBusinessIcon && hideBusinessIconInMchart);
                  setTogglingAll(true);
                  try {
                    await onSetAllBusinessIconsHidden(shouldHideAll);
                  } catch (err) {
                    onToast(
                      err instanceof Error
                        ? err.message
                        : tr('Imeshindwa kubadili muonekano.', 'Failed to toggle visibility.'),
                      'error'
                    );
                  } finally {
                    setTogglingAll(false);
                  }
                }}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors disabled:opacity-60 ${
                  hideBusinessIcon && hideBusinessIconInMchart
                    ? 'bg-[#0E2640] text-amber-300 hover:bg-[#163A5F]'
                    : 'bg-amber-600 text-white hover:bg-amber-700'
                }`}
              >
                {togglingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : hideBusinessIcon && hideBusinessIconInMchart ? (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {hideBusinessIcon && hideBusinessIconInMchart
                    ? tr('Onyesha Icon Kote', 'Show Everywhere')
                    : tr('Ficha Icon Kote', 'Hide Everywhere')}
                </span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {/* Kijiweni Toggle */}
            <div
              className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 ${
                hideBusinessIcon
                  ? 'border-amber-200 bg-amber-50/70'
                  : 'border-emerald-200 bg-emerald-50/60'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-bold text-slate-900">
                    {tr('Icon ya Biashara Kijiweni', 'Business Icon on Kijiweni')}
                  </p>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      hideBusinessIcon
                        ? 'bg-amber-200 text-amber-950'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {hideBusinessIcon ? tr('Imefichwa', 'Hidden') : tr('Inaonekana', 'Visible')}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600">
                  {hideBusinessIcon
                    ? tr('Imefichwa Kijiweni, Fursa na Makala.', 'Hidden on Kijiweni, Fursa & Makala feeds.')
                    : tr('Inaonekana kwa watumiaji wote Kijiweni, Fursa na Makala.', 'Visible to all users on Kijiweni, Fursa & Makala.')}
                </p>
              </div>
              <button
                type="button"
                disabled={togglingGlobal || togglingAll}
                onClick={async () => {
                  setTogglingGlobal(true);
                  try {
                    await onToggleHideBusinessIcon();
                  } catch (err) {
                    onToast(
                      err instanceof Error
                        ? err.message
                        : tr('Imeshindwa kubadili icon Kijiweni.', 'Failed to toggle Kijiweni icon.'),
                      'error'
                    );
                  } finally {
                    setTogglingGlobal(false);
                  }
                }}
                className={`inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                  hideBusinessIcon
                    ? 'bg-[#0E2640] text-amber-300 hover:bg-[#163A5F]'
                    : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-50'
                }`}
              >
                {togglingGlobal ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : hideBusinessIcon ? (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {hideBusinessIcon
                    ? tr('Onyesha Icon Kijiweni', 'Show Icon on Kijiweni')
                    : tr('Ficha Icon Kijiweni', 'Hide Icon on Kijiweni')}
                </span>
              </button>
            </div>

            {/* Mchart Toggle */}
            <div
              className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 ${
                hideBusinessIconInMchart
                  ? 'border-amber-200 bg-amber-50/70'
                  : 'border-emerald-200 bg-emerald-50/60'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-bold text-slate-900">
                    {tr('Icon ya Biashara Mchart', 'Business Icon in Mchart')}
                  </p>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      hideBusinessIconInMchart
                        ? 'bg-amber-200 text-amber-950'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {hideBusinessIconInMchart ? tr('Imefichwa', 'Hidden') : tr('Inaonekana', 'Visible')}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600">
                  {hideBusinessIconInMchart
                    ? tr('Imefichwa ndani ya Mchart pekee.', 'Hidden inside Mchart groups & DMs only.')
                    : tr('Inaonekana kwenye makundi na akaunti za watumiaji Mchart.', 'Visible across Mchart groups and user DMs.')}
                </p>
              </div>
              <button
                type="button"
                disabled={togglingMchart || togglingAll}
                onClick={async () => {
                  setTogglingMchart(true);
                  try {
                    await onToggleHideBusinessIconInMchart();
                  } catch (err) {
                    onToast(
                      err instanceof Error
                        ? err.message
                        : tr('Imeshindwa kubadili icon Mchart.', 'Failed to toggle Mchart icon.'),
                      'error'
                    );
                  } finally {
                    setTogglingMchart(false);
                  }
                }}
                className={`inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                  hideBusinessIconInMchart
                    ? 'bg-[#0E2640] text-amber-300 hover:bg-[#163A5F]'
                    : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-50'
                }`}
              >
                {togglingMchart ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : hideBusinessIconInMchart ? (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {hideBusinessIconInMchart
                    ? tr('Onyesha Icon Mchart', 'Show Icon in Mchart')
                    : tr('Ficha Icon Mchart', 'Hide Icon in Mchart')}
                </span>
              </button>
            </div>
          </div>
        </StudioAccordion>

        {/* 3. TITLE, BADGE & COPY */}
        <StudioAccordion
          title={tr('Jina, Lebo & Maelezo ya Tangazo *', 'Business Title, Tag & Promotional Copy *')}
          subtitle={title.trim() ? title.trim() : tr('Bado hujaandika jina la biashara', 'No title entered yet')}
          icon={<FileText className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />}
          tone="white"
          defaultOpen={false}
        >
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="biz-title" className="block text-xs font-bold text-slate-700">
                  {tr('Jina la Biashara / Tangazo *', 'Business / Ad Title *')}
                </label>
                <input
                  id="biz-title"
                  type="text"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={tr('Mfano: Duka la Vifaa vya Kisasa TZ', 'e.g. Malosha Tech Store')}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="biz-badge" className="block text-xs font-bold text-slate-700">
                  {tr('Aina / Lebo ya Biashara', 'Category / Tag Label')}
                </label>
                <input
                  id="biz-badge"
                  type="text"
                  maxLength={40}
                  value={badgeLabel}
                  onChange={(e) => setBadgeLabel(e.target.value)}
                  placeholder={tr('Mfano: Biashara Rasmi, Huduma, Ofa', 'e.g. Official Business, Service')}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="biz-desc" className="block text-xs font-bold text-slate-700">
                {tr('Maelezo ya Biashara (Maneno ya Tangazo)', 'Business Description / Promotional Copy')}
              </label>
              <textarea
                id="biz-desc"
                rows={3}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={tr(
                  'Eleza bidhaa au huduma zako, bei, eneo, na faida kwa wateja...',
                  'Describe your products or services, pricing, location, and benefits...'
                )}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
              />
            </div>
          </div>
        </StudioAccordion>

        {/* 4. WHATSAPP, PHONE & LINK */}
        <StudioAccordion
          title={tr('WhatsApp, Simu & Link ya Biashara', 'WhatsApp, Phone & Business URL')}
          subtitle={
            whatsappNumber.trim()
              ? `WhatsApp: ${whatsappNumber.trim()}`
              : tr('Weka namba ya WhatsApp, simu au tovuti', 'Configure direct WhatsApp, phone, and website link')
          }
          icon={<MessageCircle className="h-4 w-4 text-emerald-700" aria-hidden="true" />}
          tone="white"
          defaultOpen={false}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="biz-whatsapp" className="block text-xs font-bold text-emerald-800">
                {tr('Namba ya WhatsApp (Moja kwa Moja)', 'WhatsApp Number (Direct Chat)')}
              </label>
              <div className="relative mt-1">
                <MessageCircle
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-emerald-600"
                  aria-hidden="true"
                />
                <input
                  id="biz-whatsapp"
                  type="text"
                  maxLength={40}
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="+255 712 345 678"
                  className="min-h-[42px] w-full rounded-lg border border-emerald-300 bg-white py-2 pr-3 pl-8 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
              {whatsappNumber.trim() && formatWhatsappHref(whatsappNumber, title) && (
                <p className="mt-1 text-[10.5px] font-semibold text-emerald-700">
                  {tr('Akigusa inampeleka WhatsApp moja kwa moja ✓', 'Tapping opens WhatsApp directly ✓')}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="biz-contact" className="block text-xs font-bold text-slate-700">
                {tr('Simu ya Kawaida (Hiari)', 'Phone Call Number (Optional)')}
              </label>
              <div className="relative mt-1">
                <Phone
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="biz-contact"
                  type="text"
                  maxLength={60}
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  placeholder="+255 7..."
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="biz-link" className="block text-xs font-bold text-slate-700">
                {tr('Link ya Biashara (Tovuti / Duka)', 'Website / Shop URL (Optional)')}
              </label>
              <div className="relative mt-1">
                <Link2
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="biz-link"
                  type="text"
                  maxLength={500}
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://duka..."
                  className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="biz-cta" className="block text-xs font-bold text-slate-700">
                {tr('Maandishi ya Kitufe cha Link', 'Link Button Label')}
              </label>
              <input
                id="biz-cta"
                type="text"
                maxLength={50}
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder={tr('Mfano: Agiza Sasa / Tembelea', 'e.g. Shop Now / Visit Site')}
                className="mt-1 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none"
              />
            </div>
          </div>
        </StudioAccordion>

        {/* 5. MAIN HERO PHOTO (FULL & CROP) */}
        <StudioAccordion
          title={tr('Picha Kuu ya Poster (Full & Crop)', 'Main Poster Photo (Full & Crop)')}
          subtitle={
            imageUrl ? tr('Picha kuu imewekwa (Full bila kukatwa)', 'Main poster photo attached') : tr('Hiari · Pakia & crop picha ya biashara', 'Optional · Upload & crop main photo')
          }
          icon={<ImagePlus className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
          tone="white"
          defaultOpen={false}
        >
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => imageInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#163A5F] disabled:opacity-60"
                >
                  {uploadingImage ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  )}
                  <span>
                    {uploadingImage
                      ? tr('Inapakia...', 'Uploading...')
                      : tr('Pakia & Crop Picha', 'Upload & Crop')}
                  </span>
                </button>

                {imageUrl && (
                  <button
                    type="button"
                    disabled={preparingRecropTarget === 'cover' || uploadingImage}
                    onClick={() => void handleOpenRecrop('cover', imageUrl)}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                  >
                    {preparingRecropTarget === 'cover' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Crop className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{tr('Crop Tena', 'Re-crop')}</span>
                  </button>
                )}
              </div>

              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="text-[11px] font-bold text-rose-600 hover:underline"
                >
                  {tr('Ondoa Picha', 'Remove')}
                </button>
              )}
            </div>

            <input
              type="url"
              maxLength={500}
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder={tr('Au weka https:// link ya picha', 'Or paste https:// photo URL')}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#1D4E89] focus:outline-none"
            />

            {imageUrl && (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950/[0.04] p-1.5">
                <img
                  src={optimizeCloudinaryUrl(imageUrl, 1200, { quality: 'ultra' })}
                  alt={title || 'Preview'}
                  referrerPolicy="no-referrer"
                  className="mx-auto block h-auto max-h-72 w-full rounded-lg object-contain"
                />
                <p className="mt-1 text-center text-[10.5px] font-medium text-slate-500">
                  {tr('Inaonekana full bila kukatwa', 'Full uncropped preview')}
                </p>
              </div>
            )}
          </div>
        </StudioAccordion>

        {/* 6. CIRCULAR BRAND PHOTO (CROP, SIZE & DRAGGABLE POSITION) */}
        <StudioAccordion
          title={tr('Picha ya Duara / Nembo (Crop, Ukubwa & Buruta)', 'Circular Brand Photo (Crop, Size & Position)')}
          subtitle={
            logoImageUrl
              ? `${logoSize}px · X ${logoPosX}% · Y ${logoPosY}%`
              : tr('Hiari · Pakia picha ya duara na uburute kwenye poster', 'Optional · Upload circle photo & drag onto poster')
          }
          icon={<Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />}
          tone="amber"
          defaultOpen={false}
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={() => logoInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-[#163A5F] disabled:opacity-60"
                >
                  {uploadingLogo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {uploadingLogo
                      ? tr('Inapakia...', 'Uploading...')
                      : tr('Pakia Picha ya Duara', 'Upload Circle Photo')}
                  </span>
                </button>

                {logoImageUrl && (
                  <button
                    type="button"
                    disabled={preparingRecropTarget === 'logo' || uploadingLogo}
                    onClick={() => void handleOpenRecrop('logo', logoImageUrl)}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                  >
                    {preparingRecropTarget === 'logo' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Crop className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{tr('Crop Duara', 'Crop Circle')}</span>
                  </button>
                )}
              </div>

              {logoImageUrl && (
                <button
                  type="button"
                  onClick={() => setLogoImageUrl('')}
                  className="text-[11px] font-bold text-rose-600 hover:underline"
                >
                  {tr('Ondoa Duara', 'Remove')}
                </button>
              )}
            </div>

            <input
              type="url"
              maxLength={500}
              value={logoImageUrl}
              onChange={(e) => setLogoImageUrl(e.target.value)}
              placeholder={tr('Au weka https:// link ya nembo', 'Or paste https:// logo URL')}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#1D4E89] focus:outline-none"
            />

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={logoOnCanvas}
                onChange={(e) => setLogoOnCanvas(e.target.checked)}
                className="h-4 w-4 rounded accent-[#0E2640]"
              />
              <span>
                {tr(
                  'Weka duara juu ya Poster (liweze kuburutwa popote)',
                  'Place circular photo on Poster Stage (draggable anywhere)'
                )}
              </span>
            </label>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/90 p-2.5">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: tr('Ndogo', 'S'), size: 56 },
                  { label: tr('Kati', 'M'), size: 80 },
                  { label: tr('Kubwa', 'L'), size: 108 },
                  { label: tr('Kubwa+', 'XL'), size: 136 },
                ].map((opt) => (
                  <button
                    key={opt.size}
                    type="button"
                    onClick={() => setLogoSize(opt.size)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      logoSize === opt.size
                        ? 'bg-[#0E2640] text-amber-300'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label} ({opt.size}px)
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <SafeRangeSlider
                  label={tr('Ukubwa wa Duara', 'Circle Size')}
                  valueText={`${logoSize}px`}
                  value={logoSize}
                  min={48}
                  max={152}
                  step={4}
                  locked={false}
                  accentClass="accent-amber-500"
                  onChange={setLogoSize}
                />
                {logoOnCanvas && (
                  <>
                    <SafeRangeSlider
                      label={tr('Nafasi X (Kushoto/Kulia)', 'Pos X')}
                      valueText={`${logoPosX}%`}
                      value={logoPosX}
                      min={6}
                      max={94}
                      step={1}
                      locked={dragLocked}
                      onRequestUnlock={() => setDragLocked(false)}
                      accentClass="accent-[#0E2640]"
                      onChange={setLogoPosX}
                    />
                    <SafeRangeSlider
                      label={tr('Nafasi Y (Juu/Chini)', 'Pos Y')}
                      valueText={`${logoPosY}%`}
                      value={logoPosY}
                      min={8}
                      max={92}
                      step={1}
                      locked={dragLocked}
                      onRequestUnlock={() => setDragLocked(false)}
                      accentClass="accent-[#0E2640]"
                      onChange={setLogoPosY}
                    />
                  </>
                )}
              </div>
            </div>
          </div>
        </StudioAccordion>

        {/* 7. X-STYLE "MAONI" CARD (DRAGGABLE WITH PROTECTIVE LOCK) */}
        <StudioAccordion
          title={tr('Kadi ya MAONI Mtindo wa X (Inaburutwa)', 'X-Style MAONI Card (Draggable)')}
          subtitle={
            xMaoniEnabled
              ? tr('Imewashwa · Buruta kwenye Hakiki Live', 'Active · Drag inside Live Preview')
              : tr('Hiari · Ongeza kadi ya maoni/nukuu mtindo wa mtandao wa X', 'Optional · Add draggable X-style comment card')
          }
          icon={<MessageSquareQuote className="h-4 w-4 text-[#1D9BF0]" aria-hidden="true" />}
          tone="sky"
          defaultOpen={false}
          headerRight={
            <span
              className={`rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase ${
                xMaoniEnabled ? 'bg-sky-100 text-[#0E2640]' : 'bg-slate-200 text-slate-600'
              }`}
            >
              {xMaoniEnabled ? tr('Wazi', 'ON') : tr('Zima', 'OFF')}
            </span>
          }
        >
          <div className="space-y-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={xMaoniEnabled}
                onChange={(e) => setXMaoniEnabled(e.target.checked)}
                className="h-4 w-4 rounded accent-[#1D9BF0]"
              />
              <span>{tr('Onyesha Kadi ya MAONI (Mtindo wa X) kwenye Poster', 'Show X-Style MAONI Card on Poster')}</span>
            </label>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label htmlFor="biz-x-author" className="block text-[11px] font-bold text-slate-700">
                  {tr('Jina Kwenye Kadi ya X', 'X Card Display Name')}
                </label>
                <input
                  id="biz-x-author"
                  type="text"
                  maxLength={60}
                  value={xMaoniAuthorName}
                  onChange={(e) => {
                    setXMaoniAuthorName(e.target.value);
                    setXMaoniEnabled(true);
                  }}
                  placeholder={title || tr('Mfano: Malosha Store Official', 'e.g. Malosha Store Official')}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#1D9BF0] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="biz-x-handle" className="block text-[11px] font-bold text-slate-700">
                  {tr('Akaunti (@handle)', '@handle')}
                </label>
                <input
                  id="biz-x-handle"
                  type="text"
                  maxLength={40}
                  value={xMaoniHandle}
                  onChange={(e) => {
                    setXMaoniHandle(e.target.value);
                    setXMaoniEnabled(true);
                  }}
                  placeholder="@malosha_biashara"
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-[#1D9BF0] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="biz-x-text" className="block text-[11px] font-bold text-slate-700">
                {tr('Maneno ya MAONI (Mtindo wa X)', 'MAONI Text (X Style)')}
              </label>
              <textarea
                id="biz-x-text"
                rows={3}
                maxLength={280}
                value={xMaoniText}
                onChange={(e) => {
                  setXMaoniText(e.target.value);
                  setXMaoniEnabled(true);
                }}
                placeholder={tr(
                  'Mfano: "Huduma zetu zinapatikana Tanzania nzima kwa ubora wa kimataifa..."',
                  'e.g. "Quality products delivered countrywide with warranty..."'
                )}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:border-[#1D9BF0] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <span className="block text-[11px] font-bold text-slate-700">
                  {tr('Mandhari ya Kadi ya X', 'X Card Theme')}
                </span>
                <div className="mt-1 flex gap-1.5">
                  {(
                    [
                      { id: 'dark', label: tr('Giza (Black)', 'Black') },
                      { id: 'dim', label: tr('Bluu Giza (Dim)', 'Dim') },
                      { id: 'light', label: tr('Nyeupe (Light)', 'Light') },
                    ] as const
                  ).map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => {
                        setXMaoniTheme(th.id);
                        setXMaoniEnabled(true);
                      }}
                      className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                        xMaoniTheme === th.id
                          ? 'border-[#1D9BF0] bg-[#1D9BF0] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {th.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="flex items-center gap-1 text-[11px] font-bold text-slate-700">
                  <BadgeCheck className="h-3.5 w-3.5 text-[#1D9BF0]" aria-hidden="true" />
                  <span>{tr('Alama ya Uhakiki (Tick)', 'Verification Tick')}</span>
                </span>
                <div className="mt-1 flex gap-1.5">
                  {(
                    [
                      { id: 'blue', label: tr('Bluu', 'Blue') },
                      { id: 'gold', label: tr('Dhahabu', 'Gold') },
                      { id: 'gray', label: tr('Kijivu', 'Gray') },
                      { id: 'none', label: tr('Hakuna', 'None') },
                    ] as const
                  ).map((vf) => (
                    <button
                      key={vf.id}
                      type="button"
                      onClick={() => {
                        setXMaoniVerify(vf.id);
                        setXMaoniEnabled(true);
                      }}
                      className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                        xMaoniVerify === vf.id
                          ? 'border-[#0E2640] bg-[#0E2640] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {vf.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <SafeRangeSlider
                label={tr('Upana wa Kadi', 'Width')}
                valueText={`${xMaoniWidthPct}%`}
                value={xMaoniWidthPct}
                min={44}
                max={96}
                step={2}
                locked={false}
                accentClass="accent-[#1D9BF0]"
                onChange={(v) => {
                  setXMaoniWidthPct(v);
                  setXMaoniEnabled(true);
                }}
              />
              <SafeRangeSlider
                label={tr('Nafasi X (Kushoto/Kulia)', 'Pos X')}
                valueText={`${xMaoniPosX}%`}
                value={xMaoniPosX}
                min={8}
                max={92}
                step={1}
                locked={dragLocked}
                onRequestUnlock={() => setDragLocked(false)}
                accentClass="accent-[#0E2640]"
                onChange={setXMaoniPosX}
              />
              <SafeRangeSlider
                label={tr('Nafasi Y (Juu/Chini)', 'Pos Y')}
                valueText={`${xMaoniPosY}%`}
                value={xMaoniPosY}
                min={10}
                max={90}
                step={1}
                locked={dragLocked}
                onRequestUnlock={() => setDragLocked(false)}
                accentClass="accent-[#0E2640]"
                onChange={setXMaoniPosY}
              />
            </div>
          </div>
        </StudioAccordion>

        {/* 8. AD VIDEO */}
        <StudioAccordion
          title={tr('Video ya Tangazo (Hiari)', 'Ad Video (Optional)')}
          subtitle={videoUrl ? tr('Video imewekwa ✓', 'Video attached ✓') : tr('Pakia video ya biashara yako', 'Upload promotional business video')}
          icon={<VideoIcon className="h-4 w-4 text-purple-700" aria-hidden="true" />}
          tone="white"
          defaultOpen={false}
        >
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={uploadingVideo}
                onClick={() => videoInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1D4E89] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#163A5F] disabled:opacity-60"
              >
                {uploadingVideo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                )}
                <span>
                  {uploadingVideo
                    ? tr(`Inapakia ${videoProgress}%`, `Uploading ${videoProgress}%`)
                    : tr('Pakia Video', 'Upload Video')}
                </span>
              </button>

              {videoUrl && (
                <button
                  type="button"
                  onClick={() => setVideoUrl('')}
                  className="text-[11px] font-bold text-rose-600 hover:underline"
                >
                  {tr('Ondoa Video', 'Remove Video')}
                </button>
              )}
            </div>

            <input
              type="url"
              maxLength={500}
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder={tr('Au weka https:// link ya video', 'Or paste https:// video URL')}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#1D4E89] focus:outline-none"
            />

            {videoUrl && (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                <video
                  src={videoUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="max-h-52 w-full object-contain"
                />
              </div>
            )}
          </div>
        </StudioAccordion>

        {/* Bottom Publish / Update Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0E2640]"
            />
            <span>{tr('Weka tangazo hili wazi mara moja', 'Publish active immediately')}</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            {(title.trim() || imageUrl.trim() || logoImageUrl.trim() || xMaoniEnabled) && (
              <button
                type="button"
                disabled={downloadingPoster}
                onClick={() => void handleDownloadPreviewPoster()}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-60"
              >
                {downloadingPoster ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0E2640]" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-[#0E2640]" aria-hidden="true" />
                )}
                <span>{tr('Hifadhi Poster (HD)', 'Save Poster (HD)')}</span>
              </button>
            )}

            <button
              type="submit"
              disabled={submitting || uploadingImage || uploadingLogo || uploadingVideo || !title.trim()}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0E2640] to-[#1D4E89] px-5 py-2 text-xs font-extrabold text-amber-300 shadow-sm transition-all hover:brightness-110 disabled:opacity-60 sm:text-sm"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : editingAdId ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? tr('Inahifadhi...', 'Saving...')
                  : editingAdId
                    ? tr('Sasisha Biashara', 'Update Business Ad')
                    : tr('Chapisha Biashara', 'Publish Business Ad')}
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* 9. PUBLISHED BUSINESS ADS ACCORDION */}
      <StudioAccordion
        title={tr(`Biashara Zilizochapishwa (${ads.length})`, `Published Businesses (${ads.length})`)}
        subtitle={tr('Gusa hapa kuhariri, kuficha au kufuta matangazo', 'Tap to edit, hide/show, or delete published ads')}
        icon={<ListChecks className="h-4 w-4 text-[#0E2640]" aria-hidden="true" />}
        tone="white"
        defaultOpen={false}
      >
        {ads.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center text-xs text-slate-500">
            {tr(
              'Bado hujaongeza tangazo lolote la biashara. Tumia vipengele vya accordion hapo juu kuongeza biashara moja au nyingi.',
              'No business ads added yet. Expand any accordion section above to create your first ad.'
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {ads.map((ad) => (
              <div
                key={ad.adId}
                className={`rounded-xl border p-3.5 transition-colors ${
                  ad.isActive
                    ? 'border-amber-200 bg-white'
                    : 'border-slate-200 bg-slate-50/80 opacity-80'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {ad.logoImageUrl ? (
                      <img
                        src={optimizeCloudinaryUrl(ad.logoImageUrl, 240, { quality: 'ultra' })}
                        alt={ad.title}
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 shrink-0 rounded-full border-2 border-amber-400 object-cover"
                      />
                    ) : ad.imageUrl ? (
                      <img
                        src={optimizeCloudinaryUrl(ad.imageUrl, 240, { quality: 'good' })}
                        alt={ad.title}
                        referrerPolicy="no-referrer"
                        className="h-16 w-16 shrink-0 rounded-lg border border-slate-200 bg-slate-100 object-contain"
                      />
                    ) : ad.videoUrl ? (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-900 text-amber-300">
                        <VideoIcon className="h-6 w-6" aria-hidden="true" />
                      </div>
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700">
                        <Store className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900">{ad.title}</span>
                        {ad.badgeLabel && (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                            {ad.badgeLabel}
                          </span>
                        )}
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                            ad.isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {ad.isActive ? tr('Wazi', 'Active') : tr('Imefichwa', 'Hidden')}
                        </span>
                      </div>

                      {ad.description && (
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600">{ad.description}</p>
                      )}

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        {ad.whatsappNumber && (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <MessageCircle className="h-3 w-3" aria-hidden="true" />
                            <span>WhatsApp: {ad.whatsappNumber}</span>
                          </span>
                        )}
                        {ad.linkUrl && (
                          <a
                            href={ad.linkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#1D4E89] hover:underline"
                          >
                            <Globe className="h-3 w-3" aria-hidden="true" />
                            <span className="max-w-[200px] truncate">{ad.linkUrl}</span>
                          </a>
                        )}
                        {ad.videoUrl && (
                          <span className="inline-flex items-center gap-1 font-semibold text-purple-700">
                            <VideoIcon className="h-3 w-3" aria-hidden="true" />
                            <span>{tr('Ina Video', 'Has Video')}</span>
                          </span>
                        )}
                        {ad.contactInfo && (
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                            <Phone className="h-3 w-3" aria-hidden="true" />
                            <span>{ad.contactInfo}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Per-Ad Actions */}
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyAdId === ad.adId}
                      onClick={() => startEdit(ad)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />
                      <span>{tr('Hariri', 'Edit')}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAdId === ad.adId}
                      onClick={async () => {
                        setBusyAdId(ad.adId);
                        try {
                          await onToggleAdActive(ad.adId, !ad.isActive);
                        } finally {
                          setBusyAdId(null);
                        }
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                    >
                      {ad.isActive ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                          <span>{tr('Ficha', 'Hide')}</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          <span>{tr('Onyesha', 'Show')}</span>
                        </>
                      )}
                    </button>

                    {confirmDeleteId === ad.adId ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busyAdId === ad.adId}
                          onClick={async () => {
                            setBusyAdId(ad.adId);
                            try {
                              await onDeleteAd(ad.adId);
                              if (editingAdId === ad.adId) resetForm();
                            } finally {
                              setBusyAdId(null);
                              setConfirmDeleteId(null);
                            }
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          {busyAdId === ad.adId ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{tr('Thibitisha Futa', 'Confirm')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="inline-flex min-h-[34px] items-center rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100"
                        >
                          {tr('Ghairi', 'No')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAdId === ad.adId}
                        onClick={() => setConfirmDeleteId(ad.adId)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tr('Futa', 'Delete')}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </StudioAccordion>

      <ImageResizeModal
        file={pendingCropFile}
        defaultPreset={pendingCropTarget === 'logo' ? '1:1' : 'free'}
        showCircleGuide={pendingCropTarget === 'logo'}
        showLivePreview={pendingCropTarget === 'logo'}
        titleSw={
          pendingCropTarget === 'logo'
            ? 'Kata Picha ya Duara (Nembo ya Biashara)'
            : 'Kata / Rekebisha Picha ya Tangazo (Full)'
        }
        titleEn={
          pendingCropTarget === 'logo'
            ? 'Crop Circular Brand Logo'
            : 'Crop & Frame Business Poster Photo'
        }
        subtitleSw={
          pendingCropTarget === 'logo'
            ? 'Panga ndani ya duara kisha hifadhi kwa ubora wa juu.'
            : 'Vuta pembe au pakia asili ili ionekane full bila kukatwa.'
        }
        subtitleEn={
          pendingCropTarget === 'logo'
            ? 'Center inside the circle guide and apply in HD.'
            : 'Adjust frame or upload original so the full photo is preserved.'
        }
        onCancel={() => setPendingCropFile(null)}
        onConfirm={(cropped) => void handleCropConfirmed(cropped)}
      />
    </div>
  );
};
