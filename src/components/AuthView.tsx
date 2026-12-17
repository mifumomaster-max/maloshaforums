import React, { useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Crop,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Phone,
  User as UserIcon,
  X,
} from 'lucide-react';
import { auth, signInWithGooglePopup } from '../firebase';
import { uploadImageToCloudinary } from '../services/cloudinaryService';
import {
  clearPendingRegistrationMeta,
  setPendingRegistrationMeta,
  syncUserProfile,
} from '../services/forumService';
import { useLanguage } from '../context/LanguageContext';
import { AuthPromptReason } from '../types';
import { ImageResizeModal } from './ImageResizeModal';

interface AuthViewProps {
  promptReason?: AuthPromptReason | null;
  hideGoogleSignIn?: boolean;
  onBack: () => void;
  onSuccess: (user: User, isNewUser: boolean, phoneNumber?: string) => void | Promise<void>;
}

const LOGIN_WELCOME_WORDS = ['Karibu', 'sana', 'kwenye', 'MALOSHA', 'FORUMS'] as const;

const GoogleGIcon: React.FC = () => (
  <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

function extractErrorDetails(err: unknown): { code: string; message: string } {
  if (typeof err === 'object' && err !== null) {
    const maybeCode = 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    const rawMsg =
      'message' in err ? String((err as { message?: unknown }).message || '') : String(err);
    return { code: maybeCode, message: rawMsg };
  }
  return { code: '', message: String(err || '') };
}

async function storeBrowserPasswordCredential(
  email: string,
  password: string,
  displayName?: string | null
): Promise<void> {
  if (typeof window === 'undefined' || !('PasswordCredential' in window)) return;
  try {
    const PasswordCredentialCtor = (
      window as unknown as {
        PasswordCredential?: new (data: {
          id: string;
          password: string;
          name?: string;
        }) => Credential;
      }
    ).PasswordCredential;
    if (PasswordCredentialCtor && navigator.credentials?.store) {
      const cred = new PasswordCredentialCtor({
        id: email,
        password,
        name: displayName || email,
      });
      await navigator.credentials.store(cred);
    }
  } catch {
    // Browser credential storage optional
  }
}

export const AuthView: React.FC<AuthViewProps> = ({
  promptReason = null,
  hideGoogleSignIn = false,
  onBack,
  onSuccess,
}) => {
  const { tr } = useLanguage();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration Profile Picture & Crop/Resize State
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [rawSelectedPhoto, setRawSelectedPhoto] = useState<File | null>(null);
  const [pendingCropPhoto, setPendingCropPhoto] = useState<File | null>(null);
  const [profilePhotoFile, setProfilePhotoFile] = useState<File | null>(null);
  const [profilePhotoPreviewUrl, setProfilePhotoPreviewUrl] = useState('');
  const uploadedPhotoCacheRef = useRef<{ file: File | null; url: string }>({
    file: null,
    url: '',
  });

  const [googleBusy, setGoogleBusy] = useState(false);
  const [formBusy, setFormBusy] = useState(false);
  const [uploadStageLabel, setUploadStageLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const googlePopupLockRef = useRef(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const focusScrollTimersRef = useRef<number[]>([]);
  const [viewportState, setViewportState] = useState<{
    height: number | null;
    keyboardInset: number;
  }>({ height: null, keyboardInset: 0 });
  const [typedWordCount, setTypedWordCount] = useState<number>(1);

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

  useEffect(() => {
    if (mode !== 'login') {
      setTypedWordCount(LOGIN_WELCOME_WORDS.length);
      return;
    }
    setTypedWordCount(1);
    let cancelled = false;
    let timerId: number | null = null;

    const step = (count: number) => {
      if (cancelled) return;
      if (count < LOGIN_WELCOME_WORDS.length) {
        timerId = window.setTimeout(() => {
          if (cancelled) return;
          const next = count + 1;
          setTypedWordCount(next);
          step(next);
        }, 420);
      } else {
        timerId = window.setTimeout(() => {
          if (cancelled) return;
          setTypedWordCount(1);
          step(1);
        }, 4200);
      }
    };

    step(1);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [mode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncViewport = () => {
      const vv = window.visualViewport;
      const visibleH = vv ? Math.round(vv.height) : window.innerHeight;
      const offsetTop = vv ? Math.round(vv.offsetTop) : 0;
      const inset = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - offsetTop)) : 0;
      setViewportState({
        height: visibleH > 0 ? visibleH : null,
        keyboardInset: inset,
      });
    };

    syncViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    return () => {
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
      focusScrollTimersRef.current.forEach((id) => window.clearTimeout(id));
      focusScrollTimersRef.current = [];
    };
  }, []);

  const handleFormFocusCapture = (e: React.FocusEvent<HTMLFormElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target || !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

    focusScrollTimersRef.current.forEach((id) => window.clearTimeout(id));
    focusScrollTimersRef.current = [];

    const scrollTargetIntoView = () => {
      try {
        target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      } catch {
        // Ignore on older browsers
      }
    };

    const t1 = window.setTimeout(scrollTargetIntoView, 90);
    const t2 = window.setTimeout(scrollTargetIntoView, 280);
    focusScrollTimersRef.current.push(t1, t2);
  };

  // Keep preview URL clean
  useEffect(() => {
    if (!profilePhotoFile) {
      setProfilePhotoPreviewUrl('');
      return;
    }
    const url = URL.createObjectURL(profilePhotoFile);
    setProfilePhotoPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [profilePhotoFile]);

  const handlePickProfilePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg(tr('Chagua faili la picha (JPG, PNG, WEBP).', 'Please select an image file.'));
      return;
    }
    setErrorMsg('');
    setRawSelectedPhoto(file);
    setPendingCropPhoto(file);
  };

  // Fast, in-place Google popup sign-in
  const handleGoogleSignIn = async () => {
    if (googlePopupLockRef.current || googleBusy) return;
    googlePopupLockRef.current = true;
    setErrorMsg('');
    setInfoMsg('');
    setGoogleBusy(true);

    try {
      const cred = await signInWithGooglePopup();
      void syncUserProfile(cred.user).catch((syncErr) => {
        console.warn('Background Google profile sync:', syncErr);
      });
      await onSuccess(cred.user, false);
    } catch (err) {
      const { code, message } = extractErrorDetails(err);
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        message.includes('Pending promise was never set')
      ) {
        setInfoMsg(
          tr(
            'Dirisha la Google lilifungwa. Gusa tena "Continue with Google" au ingia kwa barua pepe hapo juu.',
            'Google window was closed. Tap "Continue with Google" again or sign in above.'
          )
        );
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg(
          tr(
            `Kikoa (${currentHost}) hakijaidhinishwa kwa Google. Tumia fomu ya juu.`,
            `Domain (${currentHost}) is not authorized for Google Sign-In. Use email sign-in above.`
          )
        );
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg(
          tr(
            'Kivinjari kimezuia dirisha la Google (Popup). Ruhusu popups au jisajili kwa barua pepe.',
            'Browser blocked Google popup. Allow popups or sign up with email above.'
          )
        );
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          tr(
            'Huduma ya Google Sign-In bado haijawashwa kwenye Firebase Console. Tumia barua pepe.',
            'Google Sign-In is not enabled in Firebase Console. Please use email & password.'
          )
        );
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg(
          tr(
            'Tatizo la mtandao. Hakikisha intaneti ipo kisha jaribu tena.',
            'Network connection error. Please check your internet and try again.'
          )
        );
      } else {
        setErrorMsg(
          tr(
            'Imeshindwa kuunganisha na Google kwa sasa. Jaribu tena au ingia kwa barua pepe.',
            'Could not connect with Google right now. Please try again or use email.'
          )
        );
      }
    } finally {
      googlePopupLockRef.current = false;
      setGoogleBusy(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (mode === 'forgot') {
      await handleForgotPasswordSubmit();
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg(tr('Tafadhali weka barua pepe sahihi.', 'Please enter a valid email address.'));
      return;
    }

    if (password.length < 6) {
      setErrorMsg(
        tr('Nenosiri lazima liwe na herufi angalau 6.', 'Password must be at least 6 characters.')
      );
      return;
    }

    if (mode === 'register') {
      const cleanName = fullName.trim();
      const cleanPhone = phoneNumber.trim();
      const digitsOnly = cleanPhone.replace(/\D/g, '');

      if (cleanName.length < 2) {
        setErrorMsg(tr('Tafadhali andika jina lako kamili.', 'Please enter your full name.'));
        return;
      }
      if (cleanPhone.length > 0 && (digitsOnly.length < 9 || cleanPhone.length > 30)) {
        setErrorMsg(
          tr(
            'Weka namba sahihi ya simu (tarakimu 9+) au acha wazi.',
            'Enter a valid phone number (9+ digits) or leave blank.'
          )
        );
        return;
      }

      setFormBusy(true);
      let uploadedPhotoUrl = '';

      try {
        if (profilePhotoFile) {
          if (
            uploadedPhotoCacheRef.current.file === profilePhotoFile &&
            uploadedPhotoCacheRef.current.url
          ) {
            uploadedPhotoUrl = uploadedPhotoCacheRef.current.url;
          } else {
            setUploadStageLabel(tr('Inapakia picha...', 'Uploading photo...'));
            uploadedPhotoUrl = await uploadImageToCloudinary(profilePhotoFile);
            uploadedPhotoCacheRef.current = {
              file: profilePhotoFile,
              url: uploadedPhotoUrl,
            };
          }
        }

        setUploadStageLabel(tr('Inatengeneza akaunti...', 'Creating account...'));
        setPendingRegistrationMeta(cleanEmail, {
          displayName: cleanName,
          phoneNumber: cleanPhone || undefined,
          photoURL: uploadedPhotoUrl || undefined,
        });

        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        void storeBrowserPasswordCredential(cleanEmail, password, cleanName);
        void updateProfile(cred.user, {
          displayName: cleanName,
          ...(uploadedPhotoUrl ? { photoURL: uploadedPhotoUrl } : {}),
        }).catch(() => {});
        void syncUserProfile(cred.user, {
          displayName: cleanName,
          phoneNumber: cleanPhone || undefined,
          photoURL: uploadedPhotoUrl || undefined,
        }).catch((syncErr) => {
          console.warn('Background register profile sync:', syncErr);
        });
        void sendEmailVerification(cred.user).catch(() => {});
        await onSuccess(cred.user, true, cleanPhone);
      } catch (err) {
        clearPendingRegistrationMeta(cleanEmail);
        const { code, message } = extractErrorDetails(err);

        if (code === 'auth/email-already-in-use') {
          setMode('login');
          setInfoMsg(
            tr(
              'Barua pepe hii tayari imesajiliwa. Tumekuhamishia kwenye "Ingia" — weka nenosiri lako au gusa "Umesahau nenosiri?".',
              'This email is already registered. Switched to "Sign In" — enter your password or tap "Forgot password?".'
            )
          );
        } else if (code === 'auth/weak-password') {
          setErrorMsg(
            tr('Nenosiri ni dhaifu. Tumia angalau herufi 6.', 'Password is too weak. Use at least 6 characters.')
          );
        } else if (code === 'auth/invalid-email') {
          setErrorMsg(tr('Barua pepe si sahihi.', 'Invalid email address.'));
        } else if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
          setErrorMsg(
            hideGoogleSignIn
              ? tr(
                  'Usajili wa Email bado haujawashwa kwenye mfumo. Tafadhali wasiliana na msimamizi.',
                  'Email registration is currently unavailable. Please contact the administrator.'
                )
              : tr(
                  'Usajili wa Email bado haujawashwa kwenye Firebase Console. Tumia "Continue with Google" hapa chini.',
                  'Email registration is not enabled in Firebase Console. Please use "Continue with Google" below.'
                )
          );
        } else if (code === 'auth/network-request-failed') {
          setErrorMsg(
            tr('Tatizo la mtandao. Hakikisha una intaneti kisha jaribu tena.', 'Network error. Check connection and try again.')
          );
        } else if (message.includes('Cloudinary') || message.includes('picha')) {
          setErrorMsg(message);
        } else {
          setErrorMsg(
            tr('Imeshindwa kusajili akaunti. Tafadhali jaribu tena.', 'Could not create account. Please try again.')
          );
        }
      } finally {
        setFormBusy(false);
        setUploadStageLabel('');
      }
      return;
    }

    // Login mode (Persistent auto-login until explicit sign out)
    setFormBusy(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      void storeBrowserPasswordCredential(
        cleanEmail,
        password,
        cred.user.displayName || cleanEmail
      );
      void syncUserProfile(cred.user).catch((syncErr) => {
        console.warn('Background login profile sync:', syncErr);
      });
      await onSuccess(cred.user, false);
    } catch (err) {
      const { code } = extractErrorDetails(err);

      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setErrorMsg(
          tr(
            'Barua pepe au nenosiri si sahihi. Kama umesahau nenosiri, gusa "Umesahau nenosiri?".',
            'Incorrect email or password. If you forgot your password, tap "Forgot password?".'
          )
        );
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg(
          tr(
            'Majaribio mengi yameshindikana. Subiri kidogo au tumia "Umesahau nenosiri?".',
            'Too many attempts. Please wait briefly or use "Forgot password?".'
          )
        );
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          hideGoogleSignIn
            ? tr(
                'Kuingia kwa Email hakujawashwa bado kwenye mfumo. Tafadhali wasiliana na msimamizi.',
                'Email sign-in is not enabled yet. Please contact the administrator.'
              )
            : tr(
                'Kuingia kwa Email hakujawashwa bado. Tumia "Continue with Google" hapa chini.',
                'Email sign-in is not enabled yet. Please use "Continue with Google" below.'
              )
        );
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg(
          tr('Tatizo la mtandao. Hakikisha intaneti ipo kisha jaribu tena.', 'Network error. Please try again.')
        );
      } else {
        setErrorMsg(tr('Imeshindwa kuingia. Tafadhali jaribu tena.', 'Sign in failed. Please try again.'));
      }
    } finally {
      setFormBusy(false);
    }
  };

  const handleForgotPasswordSubmit = async () => {
    setErrorMsg('');
    setInfoMsg('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg(
        tr(
          'Andika barua pepe yako hapo chini ili tukutumie ujumbe wa kubadilisha nenosiri.',
          'Enter your email address below to receive a password reset email.'
        )
      );
      return;
    }

    setFormBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfoMsg(
        tr(
          `Ujumbe wa kubadilisha nenosiri umetumwa kwenda ${cleanEmail}. Fungua email yako (angalia Inbox au Spam) kubadilisha nenosiri lako.`,
          `Password reset email sent to ${cleanEmail}. Check your Inbox or Spam folder to set a new password.`
        )
      );
    } catch (err) {
      const { code } = extractErrorDetails(err);
      if (code === 'auth/user-not-found') {
        setErrorMsg(
          tr(
            'Hakuna akaunti yenye barua pepe hiyo. Hakikisha umeandika sawa au jisajili upya.',
            'No account found with that email address. Please check or create a new account.'
          )
        );
      } else if (code === 'auth/invalid-email') {
        setErrorMsg(tr('Barua pepe si sahihi.', 'Please enter a valid email address.'));
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg(
          tr('Maombi mengi kwa muda mfupi. Subiri kidogo kisha jaribu tena.', 'Too many requests. Wait briefly and try again.')
        );
      } else {
        setErrorMsg(
          tr('Imeshindwa kutuma ujumbe wa kubadilisha nenosiri. Jaribu tena.', 'Failed to send password reset email.')
        );
      }
    } finally {
      setFormBusy(false);
    }
  };

  const promptHintText =
    promptReason === 'vote'
      ? tr('Ingia au jisajili kupiga kura yako kwenye Mpoll.', 'Sign in or sign up to cast your Mpoll vote.')
      : promptReason === 'comment'
        ? tr('Ingia au jisajili kutoa maoni yako.', 'Sign in or sign up to comment.')
        : promptReason === 'chat'
          ? tr('Ingia au jisajili kushiriki Mchat.', 'Sign in or sign up to join Mchat.')
          : promptReason === 'post'
            ? tr('Ingia au jisajili kuchapisha mada mpya.', 'Sign in or sign up to create a post.')
            : null;

  const keyboardOpen = viewportState.keyboardInset > 90;
  const isLoginSpotlight = mode === 'login';

  return (
    <div
      ref={scrollContainerRef}
      style={{
        height: viewportState.height ? `${viewportState.height}px` : '100dvh',
        scrollPaddingTop: '24px',
        scrollPaddingBottom: keyboardOpen ? '120px' : '32px',
      }}
      className="bg-login-doodle-portal w-full overflow-x-hidden overflow-y-auto overscroll-y-contain px-2.5 py-4 sm:px-6 flex flex-col items-center justify-center"
    >
      <section
        style={keyboardOpen ? { paddingBottom: '48px' } : undefined}
        className="relative my-auto w-full max-w-[460px] overflow-hidden rounded-xl border border-slate-200/90 bg-white text-slate-900 shadow-[0_14px_38px_rgba(15,23,42,0.16)] flex flex-col"
      >
        {/* Modern Downward Torch Spotlight Beam (Shines IN FRONT of Login form down to bottom, pointer-events-none) */}
        {isLoginSpotlight && !pendingCropPhoto && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-[120px] bottom-0 z-20 overflow-hidden"
          >
            {/* Outer warm-amber & sky volumetric light cone */}
            <div
              className="animate-malosha-torch-beam absolute inset-0"
              style={{
                clipPath: 'polygon(40% 0%, 60% 0%, 100% 100%, 0% 100%)',
                background:
                  'linear-gradient(180deg, rgba(251,191,36,0.34) 0%, rgba(56,189,248,0.20) 28%, rgba(251,191,36,0.14) 64%, rgba(56,189,248,0.11) 100%)',
              }}
            />
            {/* Inner focused bright torch beam core */}
            <div
              className="animate-malosha-torch-beam absolute inset-0"
              style={{
                clipPath: 'polygon(46% 0%, 54% 0%, 82% 100%, 18% 100%)',
                background:
                  'linear-gradient(180deg, rgba(255,255,255,0.42) 0%, rgba(253,230,138,0.24) 32%, rgba(186,230,253,0.14) 70%, rgba(251,191,36,0.09) 100%)',
              }}
            />
            {/* Illuminated floor pool at the very bottom */}
            <div
              className="absolute inset-x-0 bottom-0 h-16"
              style={{
                background:
                  'radial-gradient(ellipse at 50% 100%, rgba(251,191,36,0.22) 0%, rgba(56,189,248,0.12) 45%, transparent 75%)',
              }}
            />
          </div>
        )}

        {pendingCropPhoto ? (
          <div className="min-h-[500px] max-h-[86dvh] flex flex-col">
            <ImageResizeModal
              inline
              file={pendingCropPhoto}
              defaultPreset="1:1"
              showCircleGuide
              showLivePreview
              titleSw="Kata & Rekebisha Picha ya Wasifu"
              titleEn="Crop & Resize Profile Photo"
              subtitleSw="Vuta pembe au badilisha ukubwa ili picha yako ya wasifu ipendeze."
              subtitleEn="Drag corners or adjust scale so your profile picture fits cleanly."
              confirmLabelSw="Hifadhi Picha"
              confirmLabelEn="Save Photo"
              onCancel={() => setPendingCropPhoto(null)}
              onConfirm={(resizedFile) => {
                uploadedPhotoCacheRef.current = { file: null, url: '' };
                setProfilePhotoFile(resizedFile);
                setPendingCropPhoto(null);
              }}
            />
          </div>
        ) : (
          <div className="relative z-10 px-5 pt-6 pb-5 sm:px-8">
            {/* Emblem Logo + Torch Lens + Word-by-Word Welcome */}
            <div className="mx-auto flex flex-col items-center text-center">
              {isLoginSpotlight ? (
                <>
                  <div className="animate-malosha-login-logo-morph h-[88px] w-[88px] flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#075E54] via-[#0B3534] to-[#0E2640] p-1.5 shadow-sm ring-2 ring-amber-400/75">
                    <img
                      src="/icon.svg"
                      alt="MALOSHA FORUMS"
                      className="h-full w-full rounded-[inherit] bg-white object-cover"
                    />
                  </div>

                  {/* Compact Modern Torch Emitter Head right below Logo */}
                  <div
                    aria-hidden="true"
                    className="relative mt-1.5 flex flex-col items-center"
                  >
                    <div className="flex h-2.5 w-16 items-center justify-center rounded-full border border-slate-700/80 bg-gradient-to-r from-slate-900 via-slate-700 to-slate-900 px-1.5 shadow-xs">
                      <span className="h-1 w-10 rounded-full bg-gradient-to-r from-amber-300 via-white to-sky-300 shadow-[0_0_12px_3px_rgba(245,158,11,0.8)]" />
                    </div>
                  </div>
                </>
              ) : (
                <div className="h-[88px] w-[88px] flex items-center justify-center rounded-full bg-gradient-to-br from-[#075E54] via-[#0B3534] to-[#0E2640] p-1.5 shadow-sm ring-2 ring-amber-400/70">
                  <img
                    src="/icon.svg"
                    alt="Malosha Forums"
                    className="h-full w-full rounded-full bg-white object-cover"
                  />
                </div>
              )}

              {mode === 'register' ? (
                <h1 className="mt-3.5 text-[18px] leading-snug font-normal text-slate-800">
                  {tr('Jisajili kwenye ', 'Create your ')}
                  <strong className="font-bold text-slate-900">Malosha Forums</strong>
                  {tr(' akaunti', ' account')}
                </h1>
              ) : mode === 'forgot' ? (
                <h1 className="mt-3.5 text-[18px] leading-snug font-normal text-slate-800">
                  {tr('Rejesha nenosiri la ', 'Reset your ')}
                  <strong className="font-bold text-slate-900">Malosha Forums</strong>
                </h1>
              ) : (
                <h1
                  aria-label="Karibu sana kwenye MALOSHA FORUMS"
                  className="mt-3 flex min-h-[28px] flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-center text-[17px] leading-snug text-slate-800 sm:text-[18px]"
                >
                  {LOGIN_WELCOME_WORDS.slice(0, typedWordCount).map((word, idx) => {
                    const isBrandUpper = word === 'MALOSHA' || word === 'FORUMS';
                    return (
                      <span
                        key={`${word}_${idx}`}
                        className={`animate-malosha-word-in inline-block ${
                          isBrandUpper
                            ? 'font-extrabold tracking-wide text-[#0E2640] uppercase'
                            : 'font-normal text-slate-800'
                        }`}
                      >
                        {word}
                      </span>
                    );
                  })}
                  <span
                    aria-hidden="true"
                    className="inline-block h-4 w-[2px] rounded-full bg-[#009CE6] animate-pulse"
                  />
                </h1>
              )}
              <p className="mt-1 text-[12px] font-medium text-slate-500">
                {mode === 'register'
                  ? tr('Jaza taarifa zako hapa chini', 'Fill in your details below')
                  : mode === 'forgot'
                    ? tr('Weka barua pepe yako kupata link mpya', 'Enter your email to reset password')
                    : promptHintText || 'Your credentials'}
              </p>
            </div>

            {/* Full-width Form Column */}
            <div className="mx-auto mt-5 w-full space-y-3">
              {mode === 'forgot' && (
                <div className="flex items-center justify-between gap-2 rounded border border-sky-200 bg-sky-50/70 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#009CE6]" aria-hidden="true" />
                    <span className="truncate text-xs font-bold text-slate-800">
                      {tr('Badilisha Nenosiri', 'Reset Password')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className="shrink-0 text-xs font-semibold text-[#009CE6] hover:underline"
                  >
                    {tr('Rudi Kuingia', 'Back to Login')}
                  </button>
                </div>
              )}

              {mode === 'register' && (
                <div className="flex items-center justify-between gap-2 rounded border border-emerald-200 bg-emerald-50/70 px-3 py-1.5">
                  <span className="text-xs font-bold text-emerald-900">
                    {tr('Usajili Mpya', 'New Registration')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className="text-xs font-semibold text-[#009CE6] hover:underline"
                  >
                    {tr('Nina akaunti (Login)', 'Back to Login')}
                  </button>
                </div>
              )}

              {/* Alerts */}
              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-snug text-rose-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                  <p className="break-words">{errorMsg}</p>
                </div>
              )}

              {infoMsg && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs leading-snug text-emerald-900"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <p>{infoMsg}</p>
                </div>
              )}

              <form
                onSubmit={handleSubmitForm}
                onFocusCapture={handleFormFocusCapture}
                autoComplete="on"
                method="post"
                action="#"
                className="space-y-3"
              >
                {mode === 'register' && (
                  <>
                    {/* Profile Picture + Resize Row */}
                    <div className="flex items-center gap-3 rounded border border-slate-200 bg-slate-50/70 p-2.5">
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={handlePickProfilePhoto}
                        className="hidden"
                      />

                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          aria-label={tr('Weka picha ya wasifu', 'Upload profile picture')}
                          className="group relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-[#009CE6] bg-white text-slate-700"
                        >
                          {profilePhotoPreviewUrl ? (
                            <img
                              src={profilePhotoPreviewUrl}
                              alt={tr('Picha ya wasifu', 'Profile preview')}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Camera className="h-5 w-5 text-[#009CE6]" aria-hidden="true" />
                          )}
                        </button>

                        {profilePhotoFile && (
                          <button
                            type="button"
                            onClick={() => {
                              setProfilePhotoFile(null);
                              setRawSelectedPhoto(null);
                              uploadedPhotoCacheRef.current = { file: null, url: '' };
                            }}
                            aria-label={tr('Ondoa picha', 'Remove photo')}
                            className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-white bg-rose-600 text-white shadow-sm"
                          >
                            <X className="h-3 w-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="text-[11px] font-bold text-slate-700 leading-tight">
                          {tr('Picha ya Wasifu (Hiari)', 'Profile Photo (Optional)')}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => photoInputRef.current?.click()}
                            className="inline-flex min-h-[28px] items-center gap-1 rounded bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-[#0369A1]"
                          >
                            <Camera className="h-3 w-3" aria-hidden="true" />
                            <span>
                              {profilePhotoFile ? tr('Badilisha', 'Change') : tr('Chagua', 'Choose')}
                            </span>
                          </button>
                          {profilePhotoFile && (
                            <button
                              type="button"
                              onClick={() => setPendingCropPhoto(rawSelectedPhoto || profilePhotoFile)}
                              className="inline-flex min-h-[28px] items-center gap-1 rounded bg-amber-100 px-2 py-1 text-[11px] font-bold text-amber-900"
                            >
                              <Crop className="h-3 w-3" aria-hidden="true" />
                              <span>Resize</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Full Name */}
                    <div className="relative">
                      <UserIcon
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-page-fullname"
                        name="name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={tr('Jina Kamili', 'Full Name')}
                        className="h-[42px] w-full rounded-[4px] border border-slate-300 bg-white pr-3 pl-9 text-[15px] sm:text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#009CE6] focus:ring-1 focus:ring-[#009CE6] focus:outline-none"
                      />
                    </div>

                    {/* Phone */}
                    <div className="relative">
                      <Phone
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-page-phone"
                        name="tel"
                        type="tel"
                        maxLength={30}
                        autoComplete="tel"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder={tr('Namba ya Simu (Hiari)', 'Phone (Optional)')}
                        className="h-[42px] w-full rounded-[4px] border border-slate-300 bg-white pr-3 pl-9 text-[15px] sm:text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#009CE6] focus:ring-1 focus:ring-[#009CE6] focus:outline-none"
                      />
                    </div>
                  </>
                )}

                {/* Username / Email Input (Exact Clean White Input with Left Gray Icon) */}
                <div className="relative">
                  <UserIcon
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-page-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    required
                    autoComplete={mode === 'register' ? 'email' : 'username'}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={tr('Username/Email', 'Username/Email')}
                    className="h-[42px] w-full rounded-[4px] border border-slate-300 bg-white pr-3 pl-9 text-[15px] sm:text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#009CE6] focus:ring-1 focus:ring-[#009CE6] focus:outline-none transition-colors"
                  />
                </div>

                {/* Password Input + Eye Toggle */}
                {mode !== 'forgot' && (
                  <div className="space-y-2">
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-page-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'register' ? tr('Nenosiri (herufi 6+)', 'Password (6+ chars)') : 'Password'}
                        className="h-[42px] w-full rounded-[4px] border border-slate-300 bg-white pr-10 pl-9 text-[15px] sm:text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#009CE6] focus:ring-1 focus:ring-[#009CE6] focus:outline-none transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        aria-label={
                          showPassword
                            ? tr('Ficha nenosiri', 'Hide password')
                            : tr('Onyesha nenosiri', 'Show password')
                        }
                        className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:text-slate-700"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    {mode === 'login' && (
                      <div className="flex justify-end pt-0.5">
                        <button
                          type="button"
                          disabled={formBusy}
                          onClick={() => {
                            setMode('forgot');
                            setErrorMsg('');
                            setInfoMsg('');
                          }}
                          className="text-xs font-medium text-[#009CE6] hover:underline"
                        >
                          Forgot password?
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Primary Sky-Blue Login / Submit Button */}
                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={formBusy || googleBusy}
                    className={`flex h-[42px] w-full items-center justify-center gap-2 rounded-[4px] px-4 text-sm font-semibold text-white shadow-xs transition-all hover:brightness-95 active:scale-[0.99] disabled:opacity-60 ${
                      mode === 'register' ? 'bg-[#43A047]' : 'bg-[#009CE6]'
                    }`}
                  >
                    {formBusy ? (
                      <span>
                        {uploadStageLabel ||
                          (mode === 'forgot'
                            ? tr('Inatuma...', 'Sending...')
                            : mode === 'register'
                              ? tr('Inasajili...', 'Creating account...')
                              : tr('Inaingia...', 'Signing in...'))}
                      </span>
                    ) : mode === 'forgot' ? (
                      <span>{tr('Tuma Link Kwenye Email', 'Send Reset Link')}</span>
                    ) : mode === 'register' ? (
                      <>
                        <span>{tr('Jisajili Sasa', 'Sign up')}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        <span>Login</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* "Don't have an account?" + Green Sign Up Button (Matches Reference Layout) */}
              {mode === 'login' && (
                <>
                  <div className="relative flex items-center pt-1">
                    <div className="flex-1 border-t border-slate-200" />
                    <span className="px-3 text-xs font-normal text-slate-500">
                      Don&apos;t have an account?
                    </span>
                    <div className="flex-1 border-t border-slate-200" />
                  </div>

                  <button
                    type="button"
                    disabled={formBusy || googleBusy}
                    onClick={() => {
                      setMode('register');
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className="flex h-[42px] w-full items-center justify-center rounded-[4px] bg-[#43A047] px-4 text-sm font-semibold text-white shadow-xs transition-all hover:bg-[#388E3C] active:scale-[0.99] disabled:opacity-60"
                  >
                    Sign up
                  </button>
                </>
              )}

              {/* Optional Continue with Google (Strictly Follows Admin Settings) */}
              {!hideGoogleSignIn && (
                <button
                  type="button"
                  disabled={formBusy || googleBusy}
                  onClick={() => {
                    void handleGoogleSignIn();
                  }}
                  className="flex h-[40px] w-full items-center justify-center gap-2 rounded-[4px] border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.99] disabled:opacity-60"
                >
                  <GoogleGIcon />
                  <span>{googleBusy ? 'Connecting...' : 'Continue with Google'}</span>
                </button>
              )}

              {/* Reference Disclaimer Text + Bottom Back Home Link */}
              <div className="pt-2 text-center space-y-2.5">
                <p className="text-[11px] leading-relaxed text-slate-500">
                  By continuing, you&apos;re confirming that you&apos;ve read our{' '}
                  <span className="text-[#009CE6]">Terms &amp; Conditions</span> and{' '}
                  <span className="text-[#009CE6]">Privacy Policy</span>.
                </p>

                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0E2640] transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Rudi Nyumbani', 'Back Home')}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
