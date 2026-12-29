import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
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
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  Wand2,
  X,
} from 'lucide-react';
import { auth, signInWithGooglePopup } from '../firebase';
import { uploadImageToCloudinary } from '../services/cloudinaryService';
import {
  claimUniqueIdentityOnRegister,
  clearPendingRegistrationMeta,
  setPendingRegistrationMeta,
  syncUserProfile,
  UniqueIdentityConflictError,
} from '../services/forumService';
import { useLanguage } from '../context/LanguageContext';
import { AuthPromptReason } from '../types';
import {
  AuthChallenge,
  clearAuthFailures,
  evaluatePasswordStrength,
  generateSecurityChallenge,
  generateStrongPassword,
  getAuthLockoutRemainingSec,
  normalizeEmail,
  recordAuthFailure,
  validateEmailSecurity,
  validateFullNameSecurity,
  validatePhoneSecurity,
} from '../utils/authSecurity';
import {
  AppModuleId,
  getAvailableSelectableModules,
  getDefaultRegistrationModules,
  sanitizeEnabledModules,
  writeCachedUserModules,
} from '../utils/userModules';
import { ImageResizeModal } from './ImageResizeModal';

interface AuthViewProps {
  promptReason?: AuthPromptReason | null;
  hideGoogleSignIn?: boolean;
  hideBackButton?: boolean;
  hideVideoTab?: boolean;
  hideMpollTab?: boolean;
  ownerAllowedModules?: AppModuleId[] | null;
  onBack: () => void;
  onSuccess: (
    user: User,
    isNewUser: boolean,
    phoneNumber?: string,
    enabledModules?: AppModuleId[]
  ) => void | Promise<void>;
}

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

interface RecentLoginEmail {
  email: string;
  name?: string;
}

const RECENT_EMAILS_STORAGE_KEY = 'malosha_recent_login_emails_v1';

function readRecentLoginEmails(): RecentLoginEmail[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_EMAILS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentLoginEmail =>
          Boolean(item && typeof item === 'object' && typeof item.email === 'string' && item.email.includes('@'))
      )
      .slice(0, 5);
  } catch {
    return [];
  }
}

function saveRecentLoginEmail(email: string, name?: string | null): RecentLoginEmail[] {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail || !cleanEmail.includes('@') || typeof window === 'undefined') {
    return readRecentLoginEmails();
  }
  const cleanName = typeof name === 'string' ? name.trim().slice(0, 60) : '';
  const prev = readRecentLoginEmails().filter((item) => normalizeEmail(item.email) !== cleanEmail);
  const next: RecentLoginEmail[] = [
    { email: cleanEmail, ...(cleanName ? { name: cleanName } : {}) },
    ...prev,
  ].slice(0, 5);
  try {
    window.localStorage.setItem(RECENT_EMAILS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota restrictions
  }
  return next;
}

function removeRecentLoginEmail(email: string): RecentLoginEmail[] {
  const cleanEmail = normalizeEmail(email);
  const next = readRecentLoginEmails().filter((item) => normalizeEmail(item.email) !== cleanEmail);
  try {
    window.localStorage.setItem(RECENT_EMAILS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota restrictions
  }
  return next;
}

function supportsBrowserPasswordPicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    'PasswordCredential' in window &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials?.get === 'function'
  );
}

export const AuthView: React.FC<AuthViewProps> = ({
  promptReason = null,
  hideGoogleSignIn = false,
  hideBackButton = false,
  hideVideoTab = false,
  hideMpollTab = false,
  ownerAllowedModules = null,
  onBack,
  onSuccess,
}) => {
  const { lang, tr } = useLanguage();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [selectedModules, setSelectedModules] = useState<AppModuleId[]>(() =>
    getDefaultRegistrationModules({
      hideVideo: hideVideoTab,
      hideMpoll: hideMpollTab,
      ownerAllowedModules,
    })
  );
  const [challenge, setChallenge] = useState<AuthChallenge>(() => generateSecurityChallenge());
  const [challengeAnswer, setChallengeAnswer] = useState('');
  const [lockoutSec, setLockoutSec] = useState(0);
  const [generatedNote, setGeneratedNote] = useState('');

  const availableRegistrationModules = useMemo(
    () =>
      getAvailableSelectableModules({
        hideVideo: hideVideoTab,
        hideMpoll: hideMpollTab,
        ownerAllowedModules,
      }),
    [hideVideoTab, hideMpollTab, ownerAllowedModules]
  );

  useEffect(() => {
    const allowedIds = new Set(availableRegistrationModules.map((m) => m.id));
    setSelectedModules((prev) => {
      const filtered = prev.filter((id) => allowedIds.has(id));
      if (filtered.length > 0) return filtered;
      return availableRegistrationModules.map((m) => m.id);
    });
  }, [availableRegistrationModules]);

  const toggleRegistrationModule = (modId: AppModuleId) => {
    setSelectedModules((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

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
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const focusScrollTimersRef = useRef<number[]>([]);
  const credentialPromptedRef = useRef(false);
  const [recentEmails, setRecentEmails] = useState<RecentLoginEmail[]>(() => readRecentLoginEmails());
  const [emailFocused, setEmailFocused] = useState(false);
  const [viewportState, setViewportState] = useState<{
    height: number | null;
    keyboardInset: number;
  }>({ height: null, keyboardInset: 0 });
  const canUsePasswordPicker = supportsBrowserPasswordPicker();

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

  const passwordReport = useMemo(
    () => evaluatePasswordStrength(password, { email, fullName }),
    [password, email, fullName]
  );

  // Sync client-side lockout countdown whenever mode changes or while locked
  useEffect(() => {
    const syncLock = () => setLockoutSec(getAuthLockoutRemainingSec(mode));
    syncLock();
    const timer = window.setInterval(syncLock, 1000);
    return () => window.clearInterval(timer);
  }, [mode]);

  const handleGenerateStrongPassword = () => {
    const strong = generateStrongPassword();
    setPassword(strong);
    setConfirmPassword(strong);
    setShowPassword(true);
    setShowConfirmPassword(true);
    setErrorMsg('');
    setGeneratedNote(
      tr(
        'Nenosiri imara limetengenezwa na kujazwa. Lihifadhi mahali salama!',
        'Strong password generated and filled. Keep it safe!'
      )
    );
  };

  const refreshChallenge = () => {
    setChallenge(generateSecurityChallenge());
    setChallengeAnswer('');
  };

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

  // Scroll back to top smoothly when switching between Login / Register / Forgot
  useEffect(() => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    setEmailFocused(false);
  }, [mode]);

  // Offer browser Password Manager saved email+password suggestion on Login when supported
  useEffect(() => {
    if (mode !== 'login' || credentialPromptedRef.current || !supportsBrowserPasswordPicker()) return;
    credentialPromptedRef.current = true;
    let cancelled = false;
    const req = navigator.credentials.get({
      password: true,
      mediation: 'optional',
    } as CredentialRequestOptions);
    req
      .then((cred) => {
        if (cancelled || !cred) return;
        const pwCred = cred as Credential & { id?: string; password?: string };
        if (typeof pwCred.id === 'string' && pwCred.id) {
          setEmail(pwCred.id);
        }
        if (typeof pwCred.password === 'string' && pwCred.password) {
          setPassword(pwCred.password);
        }
      })
      .catch(() => {
        // Silent fallback when user dismisses or browser blocks auto-prompt
      });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const handleRequestSavedCredentials = async () => {
    if (!supportsBrowserPasswordPicker()) return;
    try {
      const cred = await navigator.credentials.get({
        password: true,
        mediation: 'required',
      } as CredentialRequestOptions);
      if (!cred) return;
      const pwCred = cred as Credential & { id?: string; password?: string };
      if (typeof pwCred.id === 'string' && pwCred.id) {
        setEmail(pwCred.id);
      }
      if (typeof pwCred.password === 'string' && pwCred.password) {
        setPassword(pwCred.password);
      }
      setErrorMsg('');
    } catch {
      // User cancelled or no saved credentials
    }
  };

  const handleFormFocusCapture = (e: React.FocusEvent<HTMLFormElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target || !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

    focusScrollTimersRef.current.forEach((id) => window.clearTimeout(id));
    focusScrollTimersRef.current = [];

    const scrollTargetIntoView = () => {
      try {
        const container = scrollContainerRef.current;
        if (container) {
          const cRect = container.getBoundingClientRect();
          const tRect = target.getBoundingClientRect();
          const delta = tRect.top - cRect.top - Math.max(72, cRect.height * 0.28);
          if (Math.abs(delta) > 12) {
            container.scrollBy({ top: delta, behavior: 'smooth' });
          }
        } else {
          target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }
      } catch {
        // Ignore on older browsers
      }
    };

    const t1 = window.setTimeout(scrollTargetIntoView, 120);
    const t2 = window.setTimeout(scrollTargetIntoView, 360);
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
      const chosenForRegister =
        mode === 'register' ? sanitizeEnabledModules(selectedModules) || undefined : undefined;
      if (chosenForRegister) {
        writeCachedUserModules(cred.user.uid, chosenForRegister);
      }
      void syncUserProfile(
        cred.user,
        chosenForRegister ? { enabledModules: chosenForRegister } : undefined
      ).catch((syncErr) => {
        console.warn('Background Google profile sync:', syncErr);
      });
      await onSuccess(cred.user, false, undefined, chosenForRegister);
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
    setGeneratedNote('');

    // Silent anti-bot honeypot guard
    if (honeypot.trim().length > 0) {
      setErrorMsg(
        tr('Ombi limekataliwa kwa sababu za kiusalama.', 'Request rejected for security reasons.')
      );
      return;
    }

    const activeLock = getAuthLockoutRemainingSec(mode);
    if (activeLock > 0) {
      setLockoutSec(activeLock);
      setErrorMsg(
        tr(
          `Umejaribu mara nyingi bila mafanikio. Subiri sekunde ${activeLock} kabla ya kujaribu tena.`,
          `Too many failed attempts. Please wait ${activeLock} seconds before trying again.`
        )
      );
      return;
    }

    if (mode === 'forgot') {
      await handleForgotPasswordSubmit();
      return;
    }

    const cleanEmail = normalizeEmail(email);
    const emailCheck = validateEmailSecurity(cleanEmail);
    if (!emailCheck.ok) {
      setErrorMsg(tr(emailCheck.errorSw || 'Barua pepe si sahihi.', emailCheck.errorEn || 'Invalid email.'));
      return;
    }

    if (mode === 'register') {
      const nameCheck = validateFullNameSecurity(fullName);
      if (!nameCheck.ok) {
        setErrorMsg(tr(nameCheck.errorSw || 'Jina si sahihi.', nameCheck.errorEn || 'Invalid name.'));
        return;
      }
      const cleanName = fullName.trim().replace(/\s+/g, ' ');

      const phoneCheck = validatePhoneSecurity(phoneNumber, true);
      if (!phoneCheck.ok) {
        setErrorMsg(tr(phoneCheck.errorSw || 'Namba ya simu si sahihi.', phoneCheck.errorEn || 'Invalid phone number.'));
        return;
      }
      const cleanPhone = phoneNumber.trim();

      if (!passwordReport.okForRegister) {
        setErrorMsg(
          tr(
            passwordReport.errorSw || 'Chagua nenosiri imara zaidi.',
            passwordReport.errorEn || 'Please choose a stronger password.'
          )
        );
        return;
      }

      if (password !== confirmPassword) {
        setErrorMsg(
          tr(
            'Nenosiri la uthibitisho halifanani na nenosiri uliloandika.',
            'Confirm password does not match your password.'
          )
        );
        return;
      }

      if (Number(challengeAnswer.trim()) !== challenge.answer) {
        setErrorMsg(
          tr(
            'Jibu la uthibitisho wa kiusalama si sahihi. Jaribu tena.',
            'Security verification answer is incorrect. Please try again.'
          )
        );
        refreshChallenge();
        return;
      }

      const cleanedModules = sanitizeEnabledModules(selectedModules);
      if (!cleanedModules || cleanedModules.length === 0) {
        setErrorMsg(
          tr(
            'Tafadhali chagua angalau kipengele kimoja utakachotumia (mfano Kijiweni, Mchat, M-Ai, Fursa au Makala).',
            'Please select at least one module you want to use before signing up.'
          )
        );
        return;
      }

      if (!acceptedTerms) {
        setErrorMsg(
          tr(
            'Tafadhali kubali Masharti na Sera ya Faragha kabla ya kujisajili.',
            'Please accept the Terms & Privacy Policy before registering.'
          )
        );
        return;
      }

      setFormBusy(true);
      let uploadedPhotoUrl = '';
      let createdUser: User | null = null;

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
          phoneNumber: cleanPhone,
          photoURL: uploadedPhotoUrl || undefined,
          enabledModules: cleanedModules,
        });

        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        createdUser = cred.user;

        // Enforce unique full name + phone atomically via hashed reservations (Spark-plan safe)
        setUploadStageLabel(tr('Inahakiki usalama wa taarifa...', 'Verifying unique identity...'));
        try {
          await claimUniqueIdentityOnRegister(cred.user.uid, cleanName, cleanPhone);
        } catch (conflictErr) {
          if (conflictErr instanceof UniqueIdentityConflictError) {
            clearPendingRegistrationMeta(cleanEmail);
            await deleteUser(cred.user).catch(() => {});
            createdUser = null;
            setErrorMsg(conflictErr.message);
            refreshChallenge();
            return;
          }
          console.warn('Reservation check skipped:', conflictErr);
        }

        clearAuthFailures('register');
        setRecentEmails(saveRecentLoginEmail(cleanEmail, cleanName));
        writeCachedUserModules(cred.user.uid, cleanedModules);
        void storeBrowserPasswordCredential(cleanEmail, password, cleanName);
        void updateProfile(cred.user, {
          displayName: cleanName,
          ...(uploadedPhotoUrl ? { photoURL: uploadedPhotoUrl } : {}),
        }).catch(() => {});
        void syncUserProfile(cred.user, {
          displayName: cleanName,
          phoneNumber: cleanPhone,
          photoURL: uploadedPhotoUrl || undefined,
          enabledModules: cleanedModules,
        }).catch((syncErr) => {
          console.warn('Background register profile sync:', syncErr);
        });
        void sendEmailVerification(cred.user).catch(() => {});
        await onSuccess(cred.user, true, cleanPhone, cleanedModules);
      } catch (err) {
        clearPendingRegistrationMeta(cleanEmail);
        if (err instanceof UniqueIdentityConflictError) {
          if (createdUser) {
            await deleteUser(createdUser).catch(() => {});
          }
          setErrorMsg(err.message);
          refreshChallenge();
          return;
        }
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
            tr(
              'Nenosiri ni dhaifu. Tumia angalau herufi 8 zenye namba.',
              'Password is too weak. Use at least 8 characters with letters and numbers.'
            )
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
          const fail = recordAuthFailure('register');
          if (fail.lockSeconds > 0) setLockoutSec(fail.lockSeconds);
          refreshChallenge();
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
    if (password.length < 6) {
      setErrorMsg(
        tr('Nenosiri lazima liwe na herufi angalau 6.', 'Password must be at least 6 characters.')
      );
      return;
    }

    setFormBusy(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      clearAuthFailures('login');
      setRecentEmails(saveRecentLoginEmail(cleanEmail, cred.user.displayName || ''));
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
      const fail = recordAuthFailure('login');
      if (fail.lockSeconds > 0) {
        setLockoutSec(fail.lockSeconds);
      }

      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setErrorMsg(
          fail.lockSeconds > 0
            ? tr(
                `Majaribio mengi yameshindikana. Subiri sekunde ${fail.lockSeconds} kwa usalama wa akaunti.`,
                `Too many failed attempts. Please wait ${fail.lockSeconds}s for account security.`
              )
            : tr(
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
    const cleanEmail = normalizeEmail(email);
    const emailCheck = validateEmailSecurity(cleanEmail);
    if (!emailCheck.ok) {
      setErrorMsg(
        tr(
          'Andika barua pepe yako sahihi ili tukutumie ujumbe wa kubadilisha nenosiri.',
          'Enter your valid email address below to receive a password reset email.'
        )
      );
      return;
    }

    setFormBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      clearAuthFailures('forgot');
      setInfoMsg(
        tr(
          `Kama akaunti ya ${cleanEmail} ipo kwenye mfumo, link ya kubadilisha nenosiri imetumwa (angalia Inbox au Spam).`,
          `If an account exists for ${cleanEmail}, a password reset link has been sent (check Inbox or Spam).`
        )
      );
    } catch (err) {
      const { code } = extractErrorDetails(err);
      if (code === 'auth/user-not-found') {
        // Generic response prevents account enumeration
        setInfoMsg(
          tr(
            `Kama akaunti ya ${cleanEmail} ipo kwenye mfumo, link ya kubadilisha nenosiri imetumwa (angalia Inbox au Spam).`,
            `If an account exists for ${cleanEmail}, a password reset link has been sent (check Inbox or Spam).`
          )
        );
      } else if (code === 'auth/invalid-email') {
        setErrorMsg(tr('Barua pepe si sahihi.', 'Please enter a valid email address.'));
      } else if (code === 'auth/too-many-requests') {
        const fail = recordAuthFailure('forgot');
        if (fail.lockSeconds > 0) setLockoutSec(fail.lockSeconds);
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

  return (
    <div
      ref={scrollContainerRef}
      style={{
        height: viewportState.height ? `${viewportState.height}px` : '100dvh',
        WebkitOverflowScrolling: 'touch',
        paddingBottom: keyboardOpen
          ? `${Math.max(180, viewportState.keyboardInset + 96)}px`
          : '24px',
        scrollPaddingTop: '24px',
        scrollPaddingBottom: keyboardOpen ? '160px' : '24px',
      }}
      className="bg-login-doodle-portal flex w-full flex-col items-center overflow-x-hidden overflow-y-auto overscroll-y-contain px-2.5 pt-6 sm:px-6 sm:pt-8"
    >
      <section className="relative my-auto flex w-full max-w-[460px] shrink-0 flex-col rounded-xl border border-slate-200/90 bg-white text-slate-900 shadow-[0_14px_38px_rgba(15,23,42,0.16)]">
        {/* Switch-On Volumetric Torch Spotlight Beam IN FRONT of Login, Register & Forgot */}
        {!pendingCropPhoto && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-xl"
          >
            <div
              key={`torch-beam-${mode}`}
              className="animate-malosha-torch-switch-on absolute inset-x-0 top-[118px] bottom-0 overflow-hidden"
            >
              {/* Outer warm-amber & sky volumetric light cone */}
              <div
                className="animate-malosha-torch-beam absolute inset-0"
                style={{
                  clipPath: 'polygon(41% 0%, 59% 0%, 100% 100%, 0% 100%)',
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
                    'linear-gradient(180deg, rgba(255,255,255,0.44) 0%, rgba(253,230,138,0.24) 32%, rgba(186,230,253,0.14) 70%, rgba(251,191,36,0.09) 100%)',
                }}
              />
              {/* Illuminated floor pool at the very bottom */}
              <div
                className="absolute inset-x-0 bottom-0 h-16"
                style={{
                  background:
                    'radial-gradient(ellipse at 50% 100%, rgba(251,191,36,0.24) 0%, rgba(56,189,248,0.12) 45%, transparent 75%)',
                }}
              />
            </div>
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
            {/* Continuous Morphing Logo Only + Modern Switch-On Torch Head */}
            <div className="mx-auto flex flex-col items-center text-center">
              <div className="flex h-[88px] w-full items-center justify-center">
                <div className="animate-malosha-login-logo-morph flex h-[88px] w-[88px] items-center justify-center overflow-hidden bg-gradient-to-br from-[#075E54] via-[#0B3534] to-[#0E2640] p-1.5 shadow-sm ring-2 ring-amber-400/75">
                  <img
                    src="/icon.svg"
                    alt="MALOSHA FORUMS"
                    className="h-full w-full rounded-[inherit] bg-white object-cover"
                  />
                </div>
              </div>

              {/* Modern Torch Emitter Head right below Logo (All Modes) */}
              <div
                key={`torch-head-${mode}`}
                aria-hidden="true"
                className="relative mt-1.5 flex flex-col items-center"
              >
                <div className="flex h-2.5 w-16 items-center justify-center rounded-full border border-slate-700/80 bg-gradient-to-r from-slate-900 via-slate-700 to-slate-900 px-1.5 shadow-xs">
                  <span className="animate-malosha-torch-led-ignition h-1 w-10 rounded-full bg-gradient-to-r from-amber-300 via-white to-sky-300 shadow-[0_0_12px_3px_rgba(245,158,11,0.85)]" />
                </div>
              </div>

              {mode === 'register' ? (
                <h1 className="mt-3.5 text-[18px] leading-snug font-normal text-slate-800">
                  {tr('Jisajili ', 'Register at ')}
                  <strong className="animate-malosha-brand-motion-colors font-extrabold uppercase">
                    MALOSHA FORUMS
                  </strong>
                </h1>
              ) : mode === 'forgot' ? (
                <h1 className="mt-3.5 text-[18px] leading-snug font-normal text-slate-800">
                  {tr('Rejesha nenosiri ', 'Reset password ')}
                  <strong className="animate-malosha-brand-colors font-extrabold uppercase">
                    MALOSHA FORUMS
                  </strong>
                </h1>
              ) : (
                <h1
                  aria-label="MALOSHA FORUMS"
                  className="mt-3 flex min-h-[32px] items-center justify-center text-center"
                >
                  <span className="animate-malosha-brand-motion-colors text-[22px] sm:text-[24px] font-black uppercase leading-tight">
                    MALOSHA FORUMS
                  </span>
                </h1>
              )}
              <p className="mt-1 text-[12px] font-medium text-slate-500">
                {mode === 'register'
                  ? tr('Jaza taarifa zako sahihi kwa usalama', 'Fill in your verified details securely')
                  : mode === 'forgot'
                    ? tr('Weka barua pepe yako kupata link mpya', 'Enter your email to reset password')
                    : promptHintText || tr('Ingia kwenye akaunti yako', 'Your credentials')}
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
                key={`auth-form-${mode}`}
                id={`auth-form-${mode}`}
                onSubmit={handleSubmitForm}
                onFocusCapture={handleFormFocusCapture}
                autoComplete="on"
                method="post"
                className="space-y-3"
              >
                {/* Invisible anti-bot honeypot field */}
                <input
                  type="text"
                  name="company_website"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  className="pointer-events-none absolute -left-[9999px] h-0 w-0 opacity-0"
                />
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

                    {/* Phone (Required & Unique) */}
                    <div className="relative">
                      <Phone
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-page-phone"
                        name="tel"
                        type="tel"
                        required
                        maxLength={30}
                        autoComplete="tel"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder={tr('Namba ya Simu (mfano: 0712345678)', 'Phone Number (required)')}
                        className="h-[42px] w-full rounded-[4px] border border-slate-300 bg-white pr-3 pl-9 text-[15px] sm:text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#009CE6] focus:ring-1 focus:ring-[#009CE6] focus:outline-none"
                      />
                    </div>
                  </>
                )}

                {/* Username / Email Input with Browser Autofill & One-Tap Recent Email Suggestions */}
                <div className="space-y-1.5">
                  <div className="relative">
                    <UserIcon
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id={mode === 'login' ? 'auth-login-username' : 'auth-page-email'}
                      name={mode === 'login' ? 'username' : 'email'}
                      type="email"
                      inputMode="email"
                      required
                      list={mode === 'login' && recentEmails.length > 0 ? 'malosha-recent-emails' : undefined}
                      autoComplete={mode === 'register' ? 'email' : 'username'}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={email}
                      onFocus={() => setEmailFocused(true)}
                      onBlur={() => {
                        window.setTimeout(() => setEmailFocused(false), 160);
                      }}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={tr('Username/Email', 'Username/Email')}
                      className="h-[42px] w-full rounded-[4px] border border-slate-300 bg-white pr-3 pl-9 text-[15px] sm:text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#009CE6] focus:ring-1 focus:ring-[#009CE6] focus:outline-none transition-colors"
                    />
                    {mode === 'login' && recentEmails.length > 0 && (
                      <datalist id="malosha-recent-emails">
                        {recentEmails.map((entry) => (
                          <option key={entry.email} value={entry.email}>
                            {entry.name || entry.email}
                          </option>
                        ))}
                      </datalist>
                    )}
                  </div>

                  {/* Quick tappable saved email suggestions on Login (never stores plaintext password) */}
                  {mode === 'login' && recentEmails.length > 0 && (emailFocused || !email.trim()) && (
                    <div className="rounded-[4px] border border-slate-200 bg-slate-50/90 p-1.5 space-y-1">
                      <p className="px-1.5 text-[10.5px] font-semibold text-slate-500">
                        {tr('Gusa barua pepe kujijaza:', 'Tap an email to autofill:')}
                      </p>
                      <div className="flex flex-col gap-1">
                        {recentEmails.slice(0, 3).map((entry) => (
                          <div
                            key={entry.email}
                            className="flex items-center gap-1 rounded-[4px] bg-white border border-slate-200/80 px-2 py-1"
                          >
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                setEmail(entry.email);
                                setEmailFocused(false);
                                window.setTimeout(() => passwordInputRef.current?.focus(), 60);
                              }}
                              className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs text-slate-800 hover:text-[#009CE6]"
                            >
                              <UserIcon className="h-3.5 w-3.5 shrink-0 text-[#009CE6]" aria-hidden="true" />
                              <span className="truncate font-medium">{entry.email}</span>
                              {entry.name && (
                                <span className="hidden sm:inline truncate text-[10.5px] text-slate-400">
                                  · {entry.name}
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => setRecentEmails(removeRecentLoginEmail(entry.email))}
                              aria-label={tr('Ondoa pendekezo', 'Remove suggestion')}
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {mode === 'login' && canUsePasswordPicker && (
                    <div className="flex justify-start">
                      <button
                        type="button"
                        onClick={() => {
                          void handleRequestSavedCredentials();
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#009CE6] hover:underline"
                      >
                        <KeyRound className="h-3 w-3" aria-hidden="true" />
                        <span>
                          {tr(
                            'Jaza email & nenosiri ulilohifadhi',
                            'Fill saved email & password'
                          )}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Password Input + Eye Toggle + Strong Password Generator & Confirm Password */}
                {mode !== 'forgot' && (
                  <div className="space-y-2">
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        ref={passwordInputRef}
                        id={mode === 'login' ? 'auth-login-password' : 'auth-page-password'}
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={mode === 'register' ? 8 : 6}
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (generatedNote) setGeneratedNote('');
                        }}
                        placeholder={
                          mode === 'register'
                            ? tr('Nenosiri imara (herufi 8+)', 'Strong password (8+ chars)')
                            : 'Password'
                        }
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

                    {mode === 'register' && (
                      <>
                        {/* Strong Password Generator Action */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={handleGenerateStrongPassword}
                            className="inline-flex min-h-[30px] items-center gap-1.5 rounded-[4px] border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-[#0369A1] hover:bg-sky-100 transition-colors"
                          >
                            <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{tr('Tengeneza Nenosiri Imara', 'Generate Strong Password')}</span>
                          </button>
                          <span className="text-[11px] font-semibold text-slate-600">
                            {password ? tr(passwordReport.labelSw, passwordReport.labelEn) : ''}
                          </span>
                        </div>

                        {generatedNote && (
                          <p className="text-[11px] font-medium text-emerald-700">{generatedNote}</p>
                        )}

                        {/* Compact Strength Bar & Criteria */}
                        {password.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="grid grid-cols-4 gap-1">
                              {[1, 2, 3, 4].map((seg) => (
                                <div
                                  key={seg}
                                  className={`h-1.5 rounded-full transition-colors ${
                                    passwordReport.score >= seg
                                      ? passwordReport.barColor
                                      : 'bg-slate-200'
                                  }`}
                                />
                              ))}
                            </div>
                            <p className="text-[10.5px] leading-snug text-slate-500">
                              <span className={passwordReport.checks.minLength ? 'text-emerald-700 font-semibold' : ''}>
                                8+ {tr('herufi', 'chars')}
                              </span>
                              {' · '}
                              <span className={passwordReport.checks.hasLetter ? 'text-emerald-700 font-semibold' : ''}>
                                {tr('Herufi', 'Letters')}
                              </span>
                              {' · '}
                              <span className={passwordReport.checks.hasNumber ? 'text-emerald-700 font-semibold' : ''}>
                                {tr('Namba', 'Numbers')}
                              </span>
                              {' · '}
                              <span className={passwordReport.checks.hasUpper ? 'text-emerald-700 font-semibold' : ''}>
                                A-Z
                              </span>
                              {' · '}
                              <span className={passwordReport.checks.hasSymbol ? 'text-emerald-700 font-semibold' : ''}>
                                {!passwordReport.checks.hasSymbol ? '!@#' : '!@# ✓'}
                              </span>
                            </p>
                          </div>
                        )}

                        {/* Confirm Password */}
                        <div className="relative">
                          <Lock
                            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                            aria-hidden="true"
                          />
                          <input
                            id="auth-page-confirm-password"
                            name="confirm-password"
                            type={showConfirmPassword ? 'text' : 'password'}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder={tr('Thibitisha Nenosiri', 'Confirm Password')}
                            className={`h-[42px] w-full rounded-[4px] border bg-white pr-10 pl-9 text-[15px] sm:text-sm text-slate-800 placeholder:text-slate-400 focus:ring-1 focus:outline-none transition-colors ${
                              confirmPassword && confirmPassword !== password
                                ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500'
                                : 'border-slate-300 focus:border-[#009CE6] focus:ring-[#009CE6]'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword((p) => !p)}
                            aria-label={
                              showConfirmPassword
                                ? tr('Ficha uthibitisho', 'Hide confirm password')
                                : tr('Onyesha uthibitisho', 'Show confirm password')
                            }
                            className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:text-slate-700"
                          >
                            {showConfirmPassword ? (
                              <EyeOff className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        {confirmPassword && confirmPassword !== password && (
                          <p className="text-[11px] font-medium text-rose-600">
                            {tr('Nenosiri hazifanani.', 'Passwords do not match.')}
                          </p>
                        )}
                        {confirmPassword && confirmPassword === password && password.length >= 8 && (
                          <p className="text-[11px] font-medium text-emerald-700">
                            {tr('Nenosiri zimethibitishwa (zinafanana).', 'Passwords match.')}
                          </p>
                        )}

                        {/* Selectable Platform Modules */}
                        <div className="rounded-[4px] border border-slate-200 bg-slate-50/90 p-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5">
                            <div>
                              <p className="text-[11.5px] font-bold text-slate-900">
                                {tr(
                                  'Chagua Vipengele Utakavyotumia',
                                  'Choose Modules to Use'
                                )}
                              </p>
                              <p className="text-[10.5px] leading-snug text-slate-500">
                                {tr(
                                  'Weka tick vipengele unavyotaka tu (unaweza kubadilisha muda wowote kwenye Wasifu).',
                                  'Tick only the modules you want (you can change this anytime in Profile).'
                                )}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const allIds = availableRegistrationModules.map((m) => m.id);
                                setSelectedModules((prev) =>
                                  prev.length === allIds.length ? [allIds[0]] : allIds
                                );
                              }}
                              className="shrink-0 rounded border border-sky-200 bg-white px-2 py-1 text-[10.5px] font-bold text-[#0369A1] hover:bg-sky-50"
                            >
                              {selectedModules.length === availableRegistrationModules.length
                                ? tr('Punguza', 'Minimal')
                                : tr('Chagua Zote', 'Select All')}
                            </button>
                          </div>

                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {availableRegistrationModules.map((mod) => {
                              const checked = selectedModules.includes(mod.id);
                              return (
                                <label
                                  key={mod.id}
                                  className={`flex min-h-[44px] cursor-pointer items-start gap-2 rounded-[4px] border px-2.5 py-2 transition-colors ${
                                    checked
                                      ? 'border-[#009CE6] bg-sky-50/80 text-slate-900'
                                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleRegistrationModule(mod.id)}
                                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-[#009CE6] focus:ring-[#009CE6]"
                                  />
                                  <span className="min-w-0 leading-tight">
                                    <span className="block text-[11.5px] font-bold">
                                      {lang === 'en' ? mod.labelEn : mod.labelSw}
                                    </span>
                                    <span className="block text-[10px] text-slate-500">
                                      {lang === 'en' ? mod.shortDescEn : mod.shortDescSw}
                                    </span>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        {/* Security Math Challenge */}
                        <div className="flex items-center gap-2 rounded-[4px] border border-slate-200 bg-slate-50 px-2.5 py-2">
                          <ShieldCheck className="h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
                          <span className="shrink-0 text-xs font-bold text-slate-800">
                            {challenge.label}
                          </span>
                          <input
                            id="auth-security-challenge"
                            type="text"
                            inputMode="numeric"
                            required
                            maxLength={4}
                            value={challengeAnswer}
                            onChange={(e) => setChallengeAnswer(e.target.value.replace(/[^\d]/g, ''))}
                            placeholder={tr('Jibu', 'Ans')}
                            className="h-[34px] w-full min-w-0 rounded-[4px] border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-800 focus:border-[#009CE6] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={refreshChallenge}
                            aria-label={tr('Badilisha swali', 'New challenge')}
                            className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[4px] border border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                          >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        {/* Terms Acceptance Checkbox */}
                        <label className="flex cursor-pointer items-start gap-2 pt-0.5 text-[11px] leading-snug text-slate-600">
                          <input
                            type="checkbox"
                            checked={acceptedTerms}
                            onChange={(e) => setAcceptedTerms(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#009CE6] focus:ring-[#009CE6]"
                          />
                          <span>
                            {tr(
                              'Nakubali Masharti na Sera ya Faragha, na nathibitisha kuwa taarifa hizi ni zangu halisi.',
                              'I accept the Terms & Privacy Policy and confirm these details are mine.'
                            )}
                          </span>
                        </label>
                      </>
                    )}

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
                    disabled={formBusy || googleBusy || lockoutSec > 0}
                    className={`flex h-[42px] w-full items-center justify-center gap-2 rounded-[4px] px-4 text-sm font-semibold text-white shadow-xs transition-all hover:brightness-95 active:scale-[0.99] disabled:opacity-60 ${
                      mode === 'register' ? 'bg-[#43A047]' : 'bg-[#009CE6]'
                    }`}
                  >
                    {lockoutSec > 0 ? (
                      <span>
                        {tr(`Subiri sekunde ${lockoutSec}...`, `Wait ${lockoutSec}s...`)}
                      </span>
                    ) : formBusy ? (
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

                {!hideBackButton && (
                  <button
                    type="button"
                    onClick={onBack}
                    className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0E2640] transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Rudi Nyumbani', 'Back Home')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
