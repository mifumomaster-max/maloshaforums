import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Flame,
  Loader2,
  LogOut,
  MessageSquare,
  Search,
  Share2,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { uploadImageToCloudinary } from '../services/cloudinaryService';
import {
  addMembersToChatGroup,
  approveOrRejectJoinRequest,
  buildGroupInviteUrl,
  burnChatGroup,
  clearAllCustomGroupMessages,
  createChatGroup,
  kickGroupMember,
  leaveChatGroup,
  setGroupMemberAdminRole,
  subscribeChatGroupJoinRequests,
  subscribeChatGroupMembers,
  unburnChatGroup,
  updateChatGroupDetails,
  updateChatGroupPermissions,
} from '../services/chatGroupService';
import {
  ChatGroup,
  ChatGroupJoinRequest,
  ChatGroupMember,
  ChatGroupPermissions,
  ChatMessage,
  DEFAULT_CHAT_GROUP_PERMISSIONS,
  MemberDirectoryCandidate,
} from '../types';
import { useLanguage } from '../context/LanguageContext';
import { Avatar } from './Avatar';
import { ImageResizeModal } from './ImageResizeModal';
import { DISAPPEAR_PRESETS, formatDisappearLabel } from './MchartGroupInfoModal';

interface MchartLeaveGroupModalProps {
  isOpen: boolean;
  groupName: string;
  busy?: boolean;
  onConfirmLeave: (deleteFromList: boolean) => void;
  onClose: () => void;
}

export const MchartLeaveGroupModal: React.FC<MchartLeaveGroupModalProps> = ({
  isOpen,
  groupName,
  busy = false,
  onConfirmLeave,
  onClose,
}) => {
  const { tr } = useLanguage();
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[130] flex items-end justify-center bg-slate-950/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={busy ? undefined : onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        <div className="border-b border-slate-100 bg-rose-50/70 px-5 py-4">
          <div className="flex items-center gap-2.5 text-rose-700">
            <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h3 className="text-base font-extrabold text-slate-900">
              {tr(`Toka kwenye "${groupName}"?`, `Leave "${groupName}"?`)}
            </h3>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            {tr(
              'Chagua kama unataka kutoka tu kwenye kundi au kutoka na kuliondoa kabisa kwenye orodha yako ya Mchat.',
              'Choose whether to leave the group only, or leave and remove it from your Mchat list.'
            )}
          </p>
        </div>

        <div className="space-y-2.5 p-5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirmLeave(false)}
            className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-left transition-colors hover:bg-slate-100 disabled:opacity-60"
          >
            <LogOut className="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold text-slate-900 sm:text-sm">
                {tr('Toka Kwenye Kundi Tu (Baki Kwenye Orodha)', 'Leave Group Only (Keep in List)')}
              </p>
              <p className="text-[11px] text-slate-500">
                {tr(
                  'Hutaweza kutuma ujumbe, lakini utaweza kuona kundi au kujiunga tena baadaye.',
                  'Stop participating, while keeping the group visible in your list.'
                )}
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirmLeave(true)}
            className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-left transition-colors hover:bg-rose-100 disabled:opacity-60"
          >
            <Trash2 className="h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold text-rose-700 sm:text-sm">
                {tr('Toka na Futa Kundi Kwenye Orodha Yangu', 'Leave & Delete Group From My List')}
              </p>
              <p className="text-[11px] text-rose-600">
                {tr(
                  'Unatoka kundini na halitaonekana tena kwenye orodha yako ya Mchat.',
                  'Leaves the group and hides it completely from your chats list.'
                )}
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="min-h-[42px] w-full rounded-xl bg-white py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
          >
            {tr('Ghairi', 'Cancel')}
          </button>
        </div>
      </div>
    </div>
  );
};

interface MchartCreateGroupModalProps {
  isOpen: boolean;
  user: User;
  userDisplayName: string;
  userPhoto: string;
  username?: string;
  memberCandidates: MemberDirectoryCandidate[];
  onCreated: (group: ChatGroup) => void;
  onClose: () => void;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

export const MchartCreateGroupModal: React.FC<MchartCreateGroupModalProps> = ({
  isOpen,
  user,
  userDisplayName,
  userPhoto,
  username,
  memberCandidates,
  onCreated,
  onClose,
  onToast,
}) => {
  const { tr } = useLanguage();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [permissions, setPermissions] = useState<ChatGroupPermissions>({
    ...DEFAULT_CHAT_GROUP_PERMISSIONS,
  });
  const [selectedUids, setSelectedUids] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setDescription('');
      setPhotoURL('');
      setPermissions({ ...DEFAULT_CHAT_GROUP_PERMISSIONS });
      setSelectedUids(new Set());
      setSearch('');
    }
  }, [isOpen]);

  const filteredCandidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = memberCandidates
      .filter((m) => m.uid !== user.uid)
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
    if (!q) return list;
    return list.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        (m.username && m.username.toLowerCase().includes(q))
    );
  }, [memberCandidates, search, user.uid]);

  if (!isOpen) return null;

  if (pendingPhotoFile) {
    return (
      <ImageResizeModal
        inline
        file={pendingPhotoFile}
        defaultPreset="1:1"
        showCircleGuide
        onCancel={() => setPendingPhotoFile(null)}
        onConfirm={(resizedFile) => {
          setPendingPhotoFile(null);
          setUploadingPhoto(true);
          void (async () => {
            try {
              const url = await uploadImageToCloudinary(resizedFile);
              setPhotoURL(url);
            } catch (err) {
              onToast(
                err instanceof Error ? err.message : tr('Imeshindwa kupakia picha.', 'Upload failed.'),
                'error'
              );
            } finally {
              setUploadingPhoto(false);
            }
          })();
        }}
      />
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      onToast(
        tr('Weka jina la kundi lenye angalau herufi 2.', 'Enter a group name (min 2 chars).'),
        'error'
      );
      return;
    }
    setCreating(true);
    try {
      const initialMembers = memberCandidates.filter((m) => selectedUids.has(m.uid));
      const group = await createChatGroup(user, userDisplayName, userPhoto, {
        name: name.trim(),
        description: description.trim(),
        photoURL,
        permissions,
        initialMembers,
        username,
      });
      onToast(tr(`Kundi "${group.name}" limeundwa!`, `Group "${group.name}" created!`));
      onCreated(group);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kuunda kundi.', 'Failed to create group.'),
        'error'
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#F0F2F5]">
      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) setPendingPhotoFile(f);
        }}
        className="sr-only"
      />

      <header className="flex shrink-0 items-center justify-between gap-2 bg-[#075E54] px-3 py-3 text-white sm:px-5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Rudi', 'Back')}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h2 className="text-sm font-bold sm:text-base">
              {tr('Unda Kundi Jipya (New Group)', 'Create New Group')}
            </h2>
            <p className="text-[11px] text-emerald-100">
              {tr('Weka picha, jina, maelezo na ruhusa za kundi', 'Set photo, name, description & permissions')}
            </p>
          </div>
        </div>
      </header>

      <form onSubmit={(e) => void handleSubmit(e)} className="min-h-0 flex-1 overflow-y-auto p-3.5 sm:p-5">
        <div className="mx-auto max-w-2xl space-y-4 pb-8">
          {/* Group Photo + Name + Description Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-4">
            <div className="flex items-center gap-4">
              <div className="relative h-20 w-20 shrink-0">
                <div className="h-full w-full overflow-hidden rounded-full border-2 border-[#075E54] bg-[#075E54] shadow-sm">
                  {photoURL ? (
                    <img src={photoURL} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-white">
                      <Users className="h-9 w-9 text-[#25D366]" />
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  aria-label={tr('Weka picha ya kundi', 'Upload group photo')}
                  className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#00A884] text-white shadow-sm hover:bg-[#008F6F]"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <div className="min-w-0 flex-1">
                <label className="block text-xs font-bold text-slate-700">
                  {tr('Jina la Kundi *', 'Group Name *')}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tr('Mfano: Walimu Tanzania · Mjadala', 'e.g. Tech Innovators TZ')}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#00A884]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                {tr('Maelezo ya Kundi (Group Description)', 'Group Description')}
              </label>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {tr(
                  'Yataonekana kwa mpangilio wa kisomi kwenye kadi ya kiungo cha kujiunga na kundi.',
                  'Displayed neatly inside the group invite link card and Group Info.'
                )}
              </p>
              <textarea
                rows={4}
                maxLength={600}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={tr(
                  'Karibu kwenye kundi hili!\n• Lengo kuu la kundi\n• Kanuni na heshima kwa wanachama wote',
                  'Welcome to our group!\n• Purpose & topics\n• Community respect rules'
                )}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm leading-relaxed text-slate-900 outline-none focus:border-[#00A884]"
              />
            </div>
          </div>

          {/* Initial WhatsApp Group Permissions */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#075E54]">
              <Shield className="h-4 w-4 text-[#00A884]" />
              <span>{tr('Ruhusa za Kundi (Group Permissions)', 'Group Permissions')}</span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800">
                <span>{tr('Wote watume ujumbe', 'All members send messages')}</span>
                <input
                  type="checkbox"
                  checked={permissions.sendMessages === 'all'}
                  onChange={(e) =>
                    setPermissions((p) => ({
                      ...p,
                      sendMessages: e.target.checked ? 'all' : 'admins',
                    }))
                  }
                  className="h-4 w-4 accent-[#00A884]"
                />
              </label>

              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800">
                <span>{tr('Idhinisha wanachama wapya', 'Approve new members')}</span>
                <input
                  type="checkbox"
                  checked={Boolean(permissions.approveNewMembers)}
                  onChange={(e) =>
                    setPermissions((p) => ({ ...p, approveNewMembers: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#00A884]"
                />
              </label>

              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800">
                <span>{tr('Wote wahariri taarifa za kundi', 'Members can edit group info')}</span>
                <input
                  type="checkbox"
                  checked={permissions.editInfo === 'all'}
                  onChange={(e) =>
                    setPermissions((p) => ({
                      ...p,
                      editInfo: e.target.checked ? 'all' : 'admins',
                    }))
                  }
                  className="h-4 w-4 accent-[#00A884]"
                />
              </label>

              <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800">
                <span>{tr('Wote waongeze wanachama', 'Members can add others')}</span>
                <input
                  type="checkbox"
                  checked={permissions.addMembers === 'all'}
                  onChange={(e) =>
                    setPermissions((p) => ({
                      ...p,
                      addMembers: e.target.checked ? 'all' : 'admins',
                    }))
                  }
                  className="h-4 w-4 accent-[#00A884]"
                />
              </label>
            </div>
          </div>

          {/* Add Initial Members */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#075E54]">
                <UserPlus className="h-4 w-4 text-[#00A884]" />
                <span>
                  {tr(
                    `Ongeza Wanachama (${selectedUids.size})`,
                    `Add Members (${selectedUids.size})`
                  )}
                </span>
              </span>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr('Tafuta mwanachama kwa jina au @username...', 'Search member...')}
                className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-xs text-slate-900 outline-none focus:border-[#00A884]"
              />
            </div>

            <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-100">
              {filteredCandidates.slice(0, 60).map((m) => {
                const picked = selectedUids.has(m.uid);
                return (
                  <button
                    key={m.uid}
                    type="button"
                    onClick={() =>
                      setSelectedUids((prev) => {
                        const next = new Set(prev);
                        if (next.has(m.uid)) next.delete(m.uid);
                        else next.add(m.uid);
                        return next;
                      })
                    }
                    className={`flex w-full items-center justify-between gap-2.5 px-3 py-2 text-left transition-colors ${
                      picked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={m.displayName} photoURL={m.photoURL} size="sm" uid={m.uid} />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-900">{m.displayName}</p>
                        {m.username && (
                          <p className="truncate text-[10px] font-semibold text-[#008F6F]">
                            @{m.username}
                          </p>
                        )}
                      </div>
                    </div>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        picked
                          ? 'border-[#00A884] bg-[#00A884] text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {picked && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={creating || uploadingPhoto || name.trim().length < 2}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00A884] px-5 py-3 text-sm font-extrabold text-white shadow-md hover:bg-[#008F6F] disabled:opacity-60"
          >
            {creating ? (
              <Loader2 className="h-4.5 w-4.5 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4.5 w-4.5" />
            )}
            <span>{creating ? tr('Inaunda Kundi...', 'Creating Group...') : tr('Unda Kundi Sasa', 'Create Group Now')}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

interface MchartCustomGroupInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  isAdmin?: boolean;
  group: ChatGroup;
  memberCandidates: MemberDirectoryCandidate[];
  messages: ChatMessage[];
  onStartDirectChat: (member: MemberDirectoryCandidate) => void;
  onLeftGroup: (deletedFromList: boolean) => void;
  onShareInviteToChat?: (inviteUrl: string, group: ChatGroup) => void;
  onToast: (msg: string, kind?: 'success' | 'error') => void;
}

export const MchartCustomGroupInfoModal: React.FC<MchartCustomGroupInfoModalProps> = ({
  isOpen,
  onClose,
  user,
  isAdmin = false,
  group,
  memberCandidates,
  messages,
  onStartDirectChat,
  onLeftGroup,
  onShareInviteToChat,
  onToast,
}) => {
  const { tr } = useLanguage();
  const [members, setMembers] = useState<ChatGroupMember[]>([]);
  const [joinRequests, setJoinRequests] = useState<ChatGroupJoinRequest[]>([]);
  const [editingMeta, setEditingMeta] = useState(false);
  const [draftName, setDraftName] = useState(group.name);
  const [draftDesc, setDraftDesc] = useState(group.description);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [memberSearch, setMemberSearch] = useState('');
  const [addSearch, setAddSearch] = useState('');
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leavingBusy, setLeavingBusy] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [burnPromptOpen, setBurnPromptOpen] = useState(false);
  const [burnReasonDraft, setBurnReasonDraft] = useState('');
  const [burnBusy, setBurnBusy] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftName(group.name);
    setDraftDesc(group.description);
  }, [group.name, group.description, isOpen]);

  useEffect(() => {
    if (!isOpen || !group.groupId) return;
    const unsubMembers = subscribeChatGroupMembers(group.groupId, setMembers);
    return () => unsubMembers();
  }, [isOpen, group.groupId]);

  const selfMember = useMemo(
    () => members.find((m) => m.userId === user.uid) || null,
    [members, user.uid]
  );

  const isGroupBurned = Boolean(group.isBurned);

  const isGroupAdmin =
    group.creatorId === user.uid ||
    (selfMember?.status === 'active' &&
      (selfMember.role === 'owner' || selfMember.role === 'admin'));

  const canEditInfo =
    !isGroupBurned &&
    (isGroupAdmin ||
      (selfMember?.status === 'active' && group.permissions.editInfo === 'all'));

  const canAddMembers =
    !isGroupBurned &&
    (isGroupAdmin ||
      (selfMember?.status === 'active' && group.permissions.addMembers === 'all'));

  useEffect(() => {
    if (!isOpen || !group.groupId || !isGroupAdmin) {
      setJoinRequests([]);
      return;
    }
    const unsub = subscribeChatGroupJoinRequests(group.groupId, setJoinRequests);
    return () => unsub();
  }, [isOpen, group.groupId, isGroupAdmin]);

  const activeMembers = useMemo(
    () => members.filter((m) => m.status === 'active'),
    [members]
  );

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const list = members.filter((m) => m.status === 'active' || (isGroupAdmin && m.status === 'kicked'));
    if (!q) return list;
    return list.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        (m.username && m.username.toLowerCase().includes(q))
    );
  }, [members, memberSearch, isGroupAdmin]);

  const addableCandidates = useMemo(() => {
    const existingActiveUids = new Set(activeMembers.map((m) => m.userId));
    const q = addSearch.trim().toLowerCase();
    return memberCandidates
      .filter((c) => c.uid && !existingActiveUids.has(c.uid))
      .filter(
        (c) =>
          !q ||
          c.displayName.toLowerCase().includes(q) ||
          (c.username && c.username.toLowerCase().includes(q))
      )
      .slice(0, 40);
  }, [memberCandidates, activeMembers, addSearch]);

  const sharedImages = useMemo(
    () =>
      messages
        .filter((m) => !m.isDeleted && m.attachmentType === 'image' && m.attachmentUrl)
        .slice(-12)
        .reverse(),
    [messages]
  );

  if (!isOpen) return null;

  if (pendingPhotoFile) {
    return (
      <ImageResizeModal
        inline
        file={pendingPhotoFile}
        defaultPreset="1:1"
        showCircleGuide
        onCancel={() => setPendingPhotoFile(null)}
        onConfirm={(resizedFile) => {
          setPendingPhotoFile(null);
          if (!canEditInfo) return;
          setUploadingPhoto(true);
          void (async () => {
            try {
              const url = await uploadImageToCloudinary(resizedFile);
              await updateChatGroupDetails(group, { photoURL: url }, user.uid);
              onToast(tr('Picha ya kundi imebadilishwa!', 'Group photo updated!'));
            } catch (err) {
              onToast(
                err instanceof Error ? err.message : tr('Imeshindwa kupakia picha.', 'Upload failed.'),
                'error'
              );
            } finally {
              setUploadingPhoto(false);
            }
          })();
        }}
      />
    );
  }

  const inviteUrl = buildGroupInviteUrl(group.inviteCode);

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditInfo) return;
    if (draftName.trim().length < 2) {
      onToast(tr('Jina la kundi lazima liwe na angalau herufi 2.', 'Group name needs 2+ chars.'), 'error');
      return;
    }
    setSaving(true);
    try {
      await updateChatGroupDetails(
        group,
        { name: draftName.trim(), description: draftDesc.trim() },
        user.uid
      );
      setEditingMeta(false);
      onToast(tr('Taarifa za kundi zimehifadhiwa!', 'Group info updated!'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : tr('Imeshindwa kuhifadhi.', 'Failed to save.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePermissionChange = async (next: Partial<ChatGroupPermissions>) => {
    if (!isGroupAdmin) return;
    setSaving(true);
    try {
      await updateChatGroupPermissions(group, { ...group.permissions, ...next });
      onToast(tr('Ruhusa za kundi zimesasishwa!', 'Group permissions updated!'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : tr('Imeshindwa kubadili ruhusa.', 'Failed.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAdmin = async (member: ChatGroupMember) => {
    if (!isGroupAdmin || member.role === 'owner') return;
    const makeAdmin = member.role !== 'admin';
    setSaving(true);
    try {
      await setGroupMemberAdminRole(group.groupId, member.userId, makeAdmin);
      onToast(
        makeAdmin
          ? tr(`${member.displayName} amewekwa kuwa Group Admin.`, `${member.displayName} is now a Group Admin.`)
          : tr(`${member.displayName} ameondolewa u-Admin.`, `${member.displayName} removed from admins.`)
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : tr('Imeshindwa.', 'Action failed.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmLeaveChoice = async (deleteFromList: boolean) => {
    setLeavingBusy(true);
    try {
      await leaveChatGroup(group.groupId, user.uid, { deleteFromList });
      setLeaveModalOpen(false);
      onToast(
        deleteFromList
          ? tr('Umetoka na kufuta kundi kwenye orodha yako.', 'Left and removed group from your list.')
          : tr('Umetoka kwenye kundi.', 'You left the group.')
      );
      onLeftGroup(deleteFromList);
    } catch (err) {
      onToast(err instanceof Error ? err.message : tr('Imeshindwa kutoka.', 'Leave failed.'), 'error');
    } finally {
      setLeavingBusy(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#F0F2F5]">
      <MchartLeaveGroupModal
        isOpen={leaveModalOpen}
        groupName={group.name}
        busy={leavingBusy}
        onConfirmLeave={(del) => void handleConfirmLeaveChoice(del)}
        onClose={() => setLeaveModalOpen(false)}
      />

      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) setPendingPhotoFile(f);
        }}
        className="sr-only"
      />

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="relative bg-[#075E54] px-4 pt-4 pb-16 text-white">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              aria-label={tr('Rudi kwenye kundi', 'Back to group')}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h2 className="text-sm font-bold tracking-wide">
              {tr('Taarifa & Ruhusa za Kundi', 'Group Info & Permissions')}
            </h2>
            <div className="w-9" />
          </div>
        </div>

        <div className="mx-auto -mt-12 max-w-2xl space-y-3 px-3 pb-10 sm:px-5">
          {isGroupBurned && (
            <div className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 text-rose-950 shadow-sm">
              <div className="flex items-start gap-2.5">
                <Flame className="mt-0.5 h-5 w-5 shrink-0 text-orange-600" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold tracking-wide uppercase">
                    🔥❤️‍🔥 {tr('Kundi Hili Limefungwa na Mmiliki (Burned)', 'This Group Has Been Burned / Closed')}
                  </p>
                  <p className="mt-1 text-xs font-medium text-rose-900">
                    {tr('Sababu:', 'Reason:')} {group.burnedReason || tr('Limezimwa na mmiliki wa jukwaa.', 'Shut down by platform owner.')}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Top Identity & Formatted Description Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-xs">
            <div className="relative mx-auto h-24 w-24">
              <div className="h-full w-full overflow-hidden rounded-full border-4 border-white bg-[#075E54] shadow-md">
                {group.photoURL ? (
                  <img
                    src={group.photoURL}
                    alt={group.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-white">
                    <Users className="h-10 w-10 text-[#25D366]" />
                  </div>
                )}
              </div>
              {canEditInfo && (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => photoInputRef.current?.click()}
                  aria-label={tr('Badilisha picha ya kundi', 'Change group photo')}
                  className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#00A884] text-white shadow-sm hover:bg-[#008F6F]"
                >
                  {uploadingPhoto ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
            </div>

            {editingMeta && canEditInfo ? (
              <form onSubmit={(e) => void handleSaveMeta(e)} className="mt-4 space-y-3 text-left">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600">
                    {tr('Jina la Kundi', 'Group Name')}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#00A884]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600">
                    {tr('Maelezo ya Kundi (Description)', 'Group Description')}
                  </label>
                  <textarea
                    rows={4}
                    maxLength={600}
                    value={draftDesc}
                    onChange={(e) => setDraftDesc(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs leading-relaxed text-slate-900 outline-none focus:border-[#00A884]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingMeta(false)}
                    className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
                  >
                    {tr('Ghairi', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#00A884] px-4 py-2 text-xs font-bold text-white hover:bg-[#008F6F]"
                  >
                    {saving ? tr('Inahifadhi...', 'Saving...') : tr('Hifadhi', 'Save')}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="mt-3 flex items-center justify-center gap-2">
                  <h3 className="font-display text-lg font-bold text-slate-900">{group.name}</h3>
                  {canEditInfo && (
                    <button
                      type="button"
                      onClick={() => setEditingMeta(true)}
                      aria-label={tr('Hariri jina na maelezo', 'Edit group name & description')}
                      className="rounded-full p-1 text-slate-500 hover:bg-slate-100 hover:text-[#075E54]"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  {tr(
                    `Kundi · Wanachama ${activeMembers.length || group.membersCount} · Muundaji: ${group.creatorName}`,
                    `Group · ${activeMembers.length || group.membersCount} members · Created by ${group.creatorName}`
                  )}
                </p>
                {group.description && (
                  <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-left text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                    {group.description}
                  </div>
                )}
              </>
            )}
          </div>

          {/* WhatsApp Invite Link Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Share2 className="h-4 w-4 text-[#00A884]" />
                <span className="text-xs font-bold text-slate-900">
                  {tr('Kiungo cha Mwaliko wa Kundi (Invite via link)', 'Invite to Group via Link')}
                </span>
              </div>
              {onShareInviteToChat && !isGroupBurned && (
                <button
                  type="button"
                  onClick={() => onShareInviteToChat(inviteUrl, group)}
                  className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-[#075E54] hover:bg-emerald-100"
                >
                  {tr('Tuma Kadi Kwenye Chat', 'Send Card in Chat')}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
              <p className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#064E46]">
                {inviteUrl}
              </p>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(inviteUrl).then(() => {
                    setCopiedLink(true);
                    window.setTimeout(() => setCopiedLink(false), 1800);
                    onToast(tr('Kiungo kimenakiliwa!', 'Invite link copied!'));
                  });
                }}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-[#075E54] px-3 text-[11px] font-bold text-white hover:bg-[#064E46]"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedLink ? tr('Nakiliwa', 'Copied') : tr('Nakili', 'Copy')}</span>
              </button>
            </div>
          </section>

          {/* Pending Join Requests Queue (Admins Only) */}
          {isGroupAdmin && joinRequests.length > 0 && (
            <section className="rounded-2xl border border-amber-200 bg-white p-4 shadow-2xs space-y-2.5">
              <h4 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-800">
                <UserCheck className="h-4 w-4 text-amber-600" />
                <span>
                  {tr(
                    `Maombi ya Kujiunga (${joinRequests.length})`,
                    `Pending Join Requests (${joinRequests.length})`
                  )}
                </span>
              </h4>
              <div className="divide-y divide-slate-100">
                {joinRequests.map((req) => (
                  <div key={req.userId} className="flex items-center justify-between gap-2 py-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={req.displayName} photoURL={req.photoURL} size="sm" uid={req.userId} />
                      <p className="truncate text-xs font-bold text-slate-900">{req.displayName}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void approveOrRejectJoinRequest(group, req, true).then(() =>
                            onToast(tr(`${req.displayName} amejiunga na kundi!`, `${req.displayName} approved!`))
                          )
                        }
                        className="rounded-lg bg-[#00A884] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#008F6F]"
                      >
                        {tr('Kubali', 'Approve')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void approveOrRejectJoinRequest(group, req, false).then(() =>
                            onToast(tr('Ombi limekataliwa.', 'Request rejected.'))
                          )
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                      >
                        {tr('Kataa', 'Reject')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Full WhatsApp Group Permissions Panel (Admin Only Controls) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="h-4.5 w-4.5 text-[#075E54]" />
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  {tr('Ruhusa za Kundi (Group Permissions)', 'Group Permissions')}
                </h4>
              </div>
              {!isGroupAdmin && (
                <span className="text-[10px] font-semibold text-slate-400">
                  {tr('Admins Pekee', 'Admins Only')}
                </span>
              )}
            </div>

            <div className="space-y-2.5">
              {/* 1. Edit Group Settings */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    {tr('Hariri mipangilio ya kundi', 'Edit group settings')}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {tr('Badili jina, picha, maelezo na muda wa kufutika ujumbe', 'Change name, icon, description & timer')}
                  </p>
                </div>
                <select
                  disabled={!isGroupAdmin || isGroupBurned || saving}
                  value={group.permissions?.editInfo || 'admins'}
                  onChange={(e) =>
                    void handlePermissionChange({
                      editInfo: e.target.value === 'all' ? 'all' : 'admins',
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 disabled:opacity-70"
                >
                  <option value="admins">{tr('Admins tu', 'Only admins')}</option>
                  <option value="all">{tr('Wanachama wote', 'All members')}</option>
                </select>
              </div>

              {/* 2. Send Messages */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    {tr('Kutuma ujumbe (Send messages)', 'Send messages')}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {tr('Ruhusu wanachama kutuma maandishi, picha, sauti na mafaili', 'Control who can send messages')}
                  </p>
                </div>
                <select
                  disabled={!isGroupAdmin || isGroupBurned || saving}
                  value={group.permissions?.sendMessages || 'all'}
                  onChange={(e) =>
                    void handlePermissionChange({
                      sendMessages: e.target.value === 'admins' ? 'admins' : 'all',
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 disabled:opacity-70"
                >
                  <option value="all">{tr('Wanachama wote', 'All members')}</option>
                  <option value="admins">{tr('Admins tu', 'Only admins')}</option>
                </select>
              </div>

              {/* 3. Add Other Members */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    {tr('Ongeza wanachama wengine', 'Add other members')}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {tr('Ruhusu wanachama wa kawaida kuongeza marafiki', 'Who can directly add members')}
                  </p>
                </div>
                <select
                  disabled={!isGroupAdmin || isGroupBurned || saving}
                  value={group.permissions?.addMembers || 'admins'}
                  onChange={(e) =>
                    void handlePermissionChange({
                      addMembers: e.target.value === 'all' ? 'all' : 'admins',
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 disabled:opacity-70"
                >
                  <option value="admins">{tr('Admins tu', 'Only admins')}</option>
                  <option value="all">{tr('Wanachama wote', 'All members')}</option>
                </select>
              </div>

              {/* 4. Approve New Members */}
              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/75 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    {tr('Idhinisha wanachama wapya (Approve new members)', 'Approve new members')}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {tr(
                      'Mgeni akitumia link, Admin lazima amkubali kabla hajaingia kundini',
                      'Require admin approval when someone joins via invite link'
                    )}
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={!isGroupAdmin || isGroupBurned || saving}
                  checked={Boolean(group.permissions?.approveNewMembers)}
                  onChange={(e) =>
                    void handlePermissionChange({ approveNewMembers: e.target.checked })
                  }
                  className="h-5 w-5 shrink-0 accent-[#00A884]"
                />
              </label>

              {/* Disappearing messages timer */}
              {canEditInfo && (
                <div className="rounded-xl border border-slate-100 bg-slate-50/75 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Clock className="h-3.5 w-3.5 text-[#075E54]" />
                      {tr('Ujumbe Unaopotea (Disappearing)', 'Disappearing Messages')}
                    </span>
                    <span className="text-[11px] font-bold text-[#008F6F]">
                      {formatDisappearLabel(group.disappearAfterSeconds, tr)}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {DISAPPEAR_PRESETS.map((p) => (
                      <button
                        key={p.seconds}
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void updateChatGroupDetails(
                            group,
                            { disappearAfterSeconds: p.seconds },
                            user.uid
                          ).then(() =>
                            onToast(tr('Muda wa kufutika ujumbe umebadilishwa.', 'Timer updated.'))
                          )
                        }
                        className={`rounded-lg border px-2 py-1 text-[10.5px] font-bold ${
                          group.disappearAfterSeconds === p.seconds
                            ? 'border-[#00A884] bg-[#00A884] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {tr(p.labelSw, p.labelEn)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Shared Photos Strip */}
          {sharedImages.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                {tr(`Picha za Kundi (${sharedImages.length})`, `Group Media (${sharedImages.length})`)}
              </p>
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                {sharedImages.map((img) => (
                  <img
                    key={img.id}
                    src={img.attachmentUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="aspect-square w-full rounded-lg object-cover"
                  />
                ))}
              </div>
            </section>
          )}

          {/* Members, Admin Promotion & Easy 1-Tap DM */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                {tr(`Wanachama & Admins (${activeMembers.length})`, `Members & Admins (${activeMembers.length})`)}
              </p>
              {canAddMembers && (
                <button
                  type="button"
                  onClick={() => setShowAddMembers((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#00A884] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#008F6F]"
                >
                  {showAddMembers ? <X className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
                  <span>{showAddMembers ? tr('Funga', 'Done') : tr('Ongeza Wanachama', 'Add Members')}</span>
                </button>
              )}
            </div>

            {showAddMembers && canAddMembers && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                <input
                  type="search"
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                  placeholder={tr('Tafuta mwanachama wa kumuongeza...', 'Search member to add...')}
                  className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-[#00A884]"
                />
                <div className="max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-lg bg-white">
                  {addableCandidates.length === 0 ? (
                    <p className="p-3 text-center text-[11px] text-slate-500">
                      {tr('Hakuna wanachama wapya wa kuongeza.', 'No available members found.')}
                    </p>
                  ) : (
                    addableCandidates.map((cand) => (
                      <div key={cand.uid} className="flex items-center justify-between gap-2 px-3 py-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <Avatar name={cand.displayName} photoURL={cand.photoURL} size="sm" uid={cand.uid} />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-slate-900">{cand.displayName}</p>
                            {cand.username && (
                              <p className="truncate text-[10px] text-[#008F6F]">@{cand.username}</p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void addMembersToChatGroup(group, [cand]).then(() =>
                              onToast(tr(`${cand.displayName} ameongezwa!`, `${cand.displayName} added!`))
                            )
                          }
                          className="shrink-0 rounded-lg bg-[#075E54] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#064E46]"
                        >
                          {tr('Ongeza', 'Add')}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder={tr('Tafuta mwanachama kundini...', 'Search in group...')}
                className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-xs outline-none focus:border-[#00A884]"
              />
            </div>

            <div className="divide-y divide-slate-100">
              {filteredMembers.map((m) => {
                const isSelf = m.userId === user.uid;
                const isOwnerRole = m.role === 'owner';
                const isAdminRole = m.role === 'admin' || isOwnerRole;
                const isKicked = m.status === 'kicked';
                return (
                  <div key={m.userId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Avatar name={m.displayName} photoURL={m.photoURL} size="sm" uid={m.userId} showOnlineIndicator />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-xs font-bold text-slate-900 sm:text-sm">
                            {isSelf ? `${m.displayName} (${tr('Wewe', 'You')})` : m.displayName}
                          </p>
                          {isOwnerRole ? (
                            <span className="rounded bg-[#075E54] px-1.5 py-0.5 text-[9.5px] font-bold text-white">
                              {tr('Muundaji', 'Owner')}
                            </span>
                          ) : isAdminRole ? (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-bold text-[#075E54]">
                              {tr('Group Admin', 'Group Admin')}
                            </span>
                          ) : null}
                          {isKicked && (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 text-[9.5px] font-bold text-red-700">
                              {tr('Ameondolewa', 'Removed')}
                            </span>
                          )}
                        </div>
                        {m.username && (
                          <p className="truncate text-[10.5px] font-medium text-[#008F6F]">
                            @{m.username}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {!isSelf && !isKicked && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onStartDirectChat({
                              uid: m.userId,
                              displayName: m.displayName,
                              username: m.username,
                              photoURL: m.photoURL,
                            });
                          }}
                          title={tr('Tuma Ujumbe Binafsi (DM)', 'Message Privately (DM)')}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10.5px] font-bold text-[#075E54] hover:bg-emerald-100"
                        >
                          <MessageSquare className="h-3 w-3" />
                          <span>DM</span>
                        </button>
                      )}

                      {isGroupAdmin && !isSelf && !isOwnerRole && !isKicked && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleToggleAdmin(m)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-bold ${
                            m.role === 'admin'
                              ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <ShieldCheck className="h-3 w-3" />
                          <span>
                            {m.role === 'admin'
                              ? tr('Ondoa Admin', 'Dismiss Admin')
                              : tr('Weka Admin', 'Make Admin')}
                          </span>
                        </button>
                      )}

                      {isGroupAdmin && !isSelf && !isOwnerRole && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void kickGroupMember(group.groupId, m.userId, isKicked).then(() =>
                              onToast(
                                isKicked
                                  ? tr(`${m.displayName} amerudishwa.`, `${m.displayName} restored.`)
                                  : tr(`${m.displayName} ameondolewa.`, `${m.displayName} removed.`)
                              )
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[10.5px] font-bold text-red-700 hover:bg-red-100"
                        >
                          <UserMinus className="h-3 w-3" />
                          <span>{isKicked ? tr('Rudisha', 'Restore') : tr('Ondoa', 'Remove')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Owner Governance: Burn ❤️‍🔥 / Restore Group */}
          {isAdmin && (
            <section className="rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50/80 to-rose-50/80 p-4 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Flame className="h-4.5 w-4.5 text-orange-600" aria-hidden="true" />
                  <h4 className="text-xs font-extrabold tracking-wide text-rose-950 uppercase">
                    {tr('Udhibiti wa Mmiliki · Burn Kundi ❤️‍🔥', 'Owner Control · Burn Group ❤️‍🔥')}
                  </h4>
                </div>
              </div>
              {isGroupBurned ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-rose-900">
                    {tr('Kundi hili limechomwa/limefungwa kwa sababu:', 'This group is burned/closed for reason:')}{' '}
                    <span className="font-bold">{group.burnedReason}</span>
                  </p>
                  <button
                    type="button"
                    disabled={burnBusy}
                    onClick={() => {
                      setBurnBusy(true);
                      void unburnChatGroup(group)
                        .then(() => onToast(tr('Kundi limerejeshwa tena hewani!', 'Group restored!')))
                        .catch((err) =>
                          onToast(err instanceof Error ? err.message : tr('Imeshindwa.', 'Failed.'), 'error')
                        )
                        .finally(() => setBurnBusy(false));
                    }}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    <span>{burnBusy ? '...' : tr('Rejesha Kundi (Unburn)', 'Restore Group (Unburn)')}</span>
                  </button>
                </div>
              ) : burnPromptOpen ? (
                <div className="space-y-2">
                  <textarea
                    rows={2}
                    maxLength={280}
                    value={burnReasonDraft}
                    onChange={(e) => setBurnReasonDraft(e.target.value)}
                    placeholder={tr(
                      'Andika sababu ya kufunga / ku-Burn kundi hili...',
                      'Write reason for burning/closing this group...'
                    )}
                    className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-rose-500 focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={burnBusy || burnReasonDraft.trim().length < 3}
                      onClick={() => {
                        setBurnBusy(true);
                        void burnChatGroup(group, user.uid, burnReasonDraft)
                          .then(() => {
                            setBurnPromptOpen(false);
                            setBurnReasonDraft('');
                            onToast(tr('Kundi limefungwa (Burn ❤️‍🔥)!', 'Group burned ❤️‍🔥!'));
                          })
                          .catch((err) =>
                            onToast(err instanceof Error ? err.message : tr('Imeshindwa.', 'Failed.'), 'error')
                          )
                          .finally(() => setBurnBusy(false));
                      }}
                      className="flex-1 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 px-3 py-2 text-xs font-extrabold text-white hover:brightness-105 disabled:opacity-50"
                    >
                      {burnBusy ? '...' : tr('Thibitisha Burn ❤️‍🔥', 'Confirm Burn ❤️‍🔥')}
                    </button>
                    <button
                      type="button"
                      disabled={burnBusy}
                      onClick={() => {
                        setBurnPromptOpen(false);
                        setBurnReasonDraft('');
                      }}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                    >
                      {tr('Ghairi', 'Cancel')}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setBurnPromptOpen(true)}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-105"
                >
                  <Flame className="h-4 w-4" aria-hidden="true" />
                  <span>{tr('Burn Kundi Hili ❤️‍🔥 (Funga Lisifanye Kazi)', 'Burn Group ❤️‍🔥 (Shut Down)')}</span>
                </button>
              )}
            </section>
          )}

          {/* Leave Group / Clear Chat Actions */}
          <section className="space-y-2.5">
            {selfMember?.status === 'active' && (
              <button
                type="button"
                onClick={() => setLeaveModalOpen(true)}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-white px-4 py-3 text-xs font-extrabold text-rose-600 shadow-2xs hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" />
                <span>{tr('Toka Kwenye Kundi (Leave Group)', 'Leave Group')}</span>
              </button>
            )}

            {(isGroupAdmin && !isGroupBurned) && (
              <div className="rounded-2xl border border-red-200 bg-white p-3.5 shadow-2xs">
                {!confirmClearAll ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="flex w-full items-center justify-center gap-2 text-xs font-bold text-red-600 hover:underline"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>{tr('Futa Ujumbe Wote wa Kundi (Clear Chat)', 'Clear All Group Messages')}</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-red-700">
                      {tr('Futa jumbe zote za kundi?', 'Clear all messages?')}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(false)}
                        className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold"
                      >
                        {tr('Hapana', 'Cancel')}
                      </button>
                      <button
                        type="button"
                        disabled={clearingAll}
                        onClick={() => {
                          setClearingAll(true);
                          void clearAllCustomGroupMessages(group.groupId)
                            .then((count) => {
                              setConfirmClearAll(false);
                              onToast(tr(`Jumbe ${count} zimefutwa.`, `Cleared ${count} messages.`));
                            })
                            .finally(() => setClearingAll(false));
                        }}
                        className="rounded-lg bg-red-600 px-3 py-1 text-xs font-bold text-white"
                      >
                        {clearingAll ? tr('Inafuta...', 'Clearing...') : tr('Ndio, Futa', 'Yes, Clear')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
