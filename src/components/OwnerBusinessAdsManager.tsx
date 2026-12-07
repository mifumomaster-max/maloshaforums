import React, { useRef, useState } from 'react';
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  Globe,
  ImagePlus,
  Link2,
  Loader2,
  Phone,
  Plus,
  Sparkles,
  Store,
  Trash2,
  Upload,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import { BusinessAd } from '../types';
import { useLanguage } from '../context/LanguageContext';
import {
  prepareSharedImageFile,
  uploadImageToCloudinary,
  uploadVideoToCloudinary,
} from '../services/cloudinaryService';
import { BusinessAdInput } from '../services/forumService';

interface OwnerBusinessAdsManagerProps {
  ads: BusinessAd[];
  hideBusinessIcon: boolean;
  hideBusinessIconInMchart: boolean;
  onToggleHideBusinessIcon: () => Promise<void>;
  onToggleHideBusinessIconInMchart: () => Promise<void>;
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
  onCreateAd,
  onUpdateAd,
  onToggleAdActive,
  onDeleteAd,
  onToast,
}) => {
  const { tr } = useLanguage();
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [badgeLabel, setBadgeLabel] = useState('Biashara Rasmi');
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [togglingGlobal, setTogglingGlobal] = useState(false);
  const [togglingMchart, setTogglingMchart] = useState(false);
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
    setImageUrl('');
    setVideoUrl('');
    setIsActive(true);
  };

  const startEdit = (ad: BusinessAd) => {
    setEditingAdId(ad.adId);
    setTitle(ad.title);
    setBadgeLabel(ad.badgeLabel || 'Biashara Rasmi');
    setDescription(ad.description);
    setLinkUrl(ad.linkUrl);
    setCtaLabel(ad.ctaLabel);
    setContactInfo(ad.contactInfo);
    setImageUrl(ad.imageUrl);
    setVideoUrl(ad.videoUrl);
    setIsActive(ad.isActive);
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImage(true);
    try {
      const prepared = await prepareSharedImageFile(file);
      const url = await uploadImageToCloudinary(prepared);
      setImageUrl(url);
      onToast(tr('Picha ya biashara imepakiwa!', 'Business photo uploaded!'));
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kupakia picha.', 'Failed to upload image.'),
        'error'
      );
    } finally {
      setUploadingImage(false);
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
        videoUrl: videoUrl.trim(),
        linkUrl: linkUrl.trim(),
        ctaLabel: ctaLabel.trim(),
        contactInfo: contactInfo.trim(),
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

  return (
    <div className="space-y-5">
      {/* Independent Show/Hide Business Icon Toggles: Kijiweni vs Mchart */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Kijiweni / Forum Feeds Toggle */}
        <div
          className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${
            hideBusinessIcon
              ? 'border-amber-200 bg-amber-50/70'
              : 'border-emerald-200 bg-emerald-50/60'
          }`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-slate-900">
                {tr('Icon ya Biashara Kijiweni', 'Business Icon on Kijiweni')}
              </p>
              <span
                className={`rounded-md px-2 py-0.5 text-[10.5px] font-extrabold uppercase ${
                  hideBusinessIcon
                    ? 'bg-amber-200 text-amber-950'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {hideBusinessIcon ? tr('Imefichwa', 'Hidden') : tr('Inaonekana', 'Visible')}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {hideBusinessIcon
                ? tr(
                    'Icon ya biashara imefichwa Kijiweni, Fursa na Makala. Unaweza kuiwasha tena muda wowote.',
                    'Hidden on Kijiweni, Fursa & Makala feeds. Toggle to show anytime.'
                  )
                : tr(
                    'Icon yenye animation inaonekana kwa watumiaji wote Kijiweni, Fursa na Makala.',
                    'Animated business icon is visible to all users on Kijiweni, Fursa & Makala.'
                  )}
            </p>
          </div>

          <button
            type="button"
            disabled={togglingGlobal}
            onClick={async () => {
              setTogglingGlobal(true);
              try {
                await onToggleHideBusinessIcon();
              } finally {
                setTogglingGlobal(false);
              }
            }}
            className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors disabled:opacity-60 ${
              hideBusinessIcon
                ? 'bg-[#0E2640] text-amber-300 hover:bg-[#163A5F]'
                : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-50'
            }`}
          >
            {togglingGlobal ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : hideBusinessIcon ? (
              <Eye className="h-4 w-4" aria-hidden="true" />
            ) : (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {hideBusinessIcon
                ? tr('Onyesha Icon Kijiweni', 'Show Icon on Kijiweni')
                : tr('Ficha Icon Kijiweni', 'Hide Icon on Kijiweni')}
            </span>
          </button>
        </div>

        {/* Mchart (All Groups & User DMs) Toggle */}
        <div
          className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${
            hideBusinessIconInMchart
              ? 'border-amber-200 bg-amber-50/70'
              : 'border-emerald-200 bg-emerald-50/60'
          }`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-slate-900">
                {tr('Icon ya Biashara Mchart', 'Business Icon in Mchart')}
              </p>
              <span
                className={`rounded-md px-2 py-0.5 text-[10.5px] font-extrabold uppercase ${
                  hideBusinessIconInMchart
                    ? 'bg-amber-200 text-amber-950'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {hideBusinessIconInMchart ? tr('Imefichwa', 'Hidden') : tr('Inaonekana', 'Visible')}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {hideBusinessIconInMchart
                ? tr(
                    'Icon ya biashara imefichwa ndani ya Mchart (makundi na akaunti za watumiaji) pekee — Kijiweni haijaathiriwa.',
                    'Hidden inside Mchart (groups & user DMs) only — Kijiweni stays independent.'
                  )
                : tr(
                    'Icon ya biashara inaonekana ndani ya Mchart kwenye kila kundi na kila mazungumzo ya akaunti ya mtumiaji.',
                    'Visible inside Mchart across every group and every user DM chat independently from Kijiweni.'
                  )}
            </p>
          </div>

          <button
            type="button"
            disabled={togglingMchart}
            onClick={async () => {
              setTogglingMchart(true);
              try {
                await onToggleHideBusinessIconInMchart();
              } finally {
                setTogglingMchart(false);
              }
            }}
            className={`inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors disabled:opacity-60 ${
              hideBusinessIconInMchart
                ? 'bg-[#0E2640] text-amber-300 hover:bg-[#163A5F]'
                : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-50'
            }`}
          >
            {togglingMchart ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : hideBusinessIconInMchart ? (
              <Eye className="h-4 w-4" aria-hidden="true" />
            ) : (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {hideBusinessIconInMchart
                ? tr('Onyesha Icon Mchart', 'Show Icon in Mchart')
                : tr('Ficha Icon Mchart', 'Hide Icon in Mchart')}
            </span>
          </button>
        </div>
      </div>

      {/* Add / Edit Business Ad Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Store className="h-4 w-4 text-amber-700" aria-hidden="true" />
            <h3 className="text-sm font-extrabold text-slate-900">
              {editingAdId
                ? tr('Hariri Tangazo la Biashara', 'Edit Business Ad')
                : tr('Ongeza Biashara / Tangazo Jipya', 'Add New Business / Ad')}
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
          ref={videoInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/3gpp,video/x-matroska"
          onChange={handleVideoPick}
          className="sr-only"
        />

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="biz-title" className="block text-xs font-bold text-slate-700">
              {tr('Jina la Biashara / Tangazo *', 'Business / Ad Title *')}
            </label>
            <input
              id="biz-title"
              type="text"
              required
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

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <label htmlFor="biz-link" className="block text-xs font-bold text-slate-700">
              {tr('Link ya Biashara (Tovuti / WhatsApp / Duka)', 'Business Link URL')}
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
                placeholder="https://wa.me/2557..."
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

          <div>
            <label htmlFor="biz-contact" className="block text-xs font-bold text-slate-700">
              {tr('Simu / Mawasiliano (Hiari)', 'Phone / Contact (Optional)')}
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
        </div>

        {/* Image & Video Upload Controls */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                {tr('Picha ya Biashara (Hiari)', 'Business Photo (Optional)')}
              </span>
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
                  {uploadingImage ? tr('Inapakia...', 'Uploading...') : tr('Pakia Picha', 'Upload Photo')}
                </span>
              </button>
              <input
                type="url"
                maxLength={500}
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder={tr('Au weka https:// link ya picha', 'Or paste https:// photo URL')}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#1D4E89] focus:outline-none"
              />
            </div>

            {imageUrl && (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                <img src={imageUrl} alt={title || 'Preview'} className="max-h-40 w-full object-cover" />
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                {tr('Video ya Tangazo (Hiari)', 'Ad Video (Optional)')}
              </span>
              {videoUrl && (
                <button
                  type="button"
                  onClick={() => setVideoUrl('')}
                  className="text-[11px] font-bold text-rose-600 hover:underline"
                >
                  {tr('Ondoa Video', 'Remove')}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
              <input
                type="url"
                maxLength={500}
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder={tr('Au weka https:// link ya video', 'Or paste https:// video URL')}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#1D4E89] focus:outline-none"
              />
            </div>

            {videoUrl && (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                <video
                  src={videoUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="max-h-40 w-full object-contain"
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0E2640]"
            />
            <span>{tr('Weka tangazo hili wazi Kijiweni mara moja', 'Publish active on Kijiweni immediately')}</span>
          </label>

          <button
            type="submit"
            disabled={submitting || uploadingImage || uploadingVideo || !title.trim()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0E2640] to-[#1D4E89] px-5 py-2 text-xs font-extrabold text-amber-300 shadow-sm transition-all hover:brightness-110 disabled:opacity-60 sm:text-sm"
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
                  : tr('Chapisha Biashara Kijiweni', 'Publish Business Ad')}
            </span>
          </button>
        </div>
      </form>

      {/* Published Business Ads List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-extrabold tracking-wide text-slate-700 uppercase">
            {tr(`Biashara Zilizopo (${ads.length})`, `Published Businesses (${ads.length})`)}
          </h4>
        </div>

        {ads.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center text-xs text-slate-500">
            {tr(
              'Bado hujaongeza tangazo lolote la biashara. Tumia fomu hapo juu kuongeza biashara moja au nyingi.',
              'No business ads added yet. Use the form above to add one or multiple businesses.'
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
                    {ad.imageUrl ? (
                      <img
                        src={ad.imageUrl}
                        alt={ad.title}
                        className="h-16 w-16 shrink-0 rounded-lg border border-slate-200 object-cover"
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
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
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
      </div>
    </div>
  );
};
