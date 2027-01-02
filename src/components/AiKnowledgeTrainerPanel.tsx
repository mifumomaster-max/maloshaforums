import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AI_KNOWLEDGE_CATEGORIES,
  bulkImportAiKnowledge,
  deleteAiKnowledgeEntry,
  listAiKnowledgeEntries,
  parseBulkKnowledgeText,
  saveAiKnowledgeEntry,
  toggleAiKnowledgeEntry,
  type AiKnowledgeCategory,
  type AiKnowledgeEntry,
} from '../services/aiKnowledgeService';

interface AiKnowledgeTrainerPanelProps {
  authorUid: string;
  authorName: string;
  onClose?: () => void;
}

export const AiKnowledgeTrainerPanel: React.FC<AiKnowledgeTrainerPanelProps> = ({
  authorUid,
  authorName,
  onClose,
}) => {
  const [entries, setEntries] = useState<AiKnowledgeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<AiKnowledgeCategory | 'all'>('all');
  const [activeTab, setActiveTab] = useState<'list' | 'form' | 'bulk'>('list');

  // Single entry form
  const [editingEntry, setEditingEntry] = useState<AiKnowledgeEntry | null>(null);
  const [title, setTitle] = useState('');
  const [questionTrigger, setQuestionTrigger] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<AiKnowledgeCategory>('general');
  const [priority, setPriority] = useState<number>(4);
  const [isActive, setIsActive] = useState(true);

  // Bulk import form
  const [bulkText, setBulkText] = useState('');
  const [bulkCategory, setBulkCategory] = useState<AiKnowledgeCategory>('faq');
  const [bulkPriority, setBulkPriority] = useState<number>(3);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadEntries = useCallback(async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      const list = await listAiKnowledgeEntries(force);
      setEntries(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Imeshindwa kupakia maarifa ya M-Ai kutoka Firebase.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEntries(true);
  }, [loadEntries]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const resetForm = () => {
    setEditingEntry(null);
    setTitle('');
    setQuestionTrigger('');
    setContent('');
    setCategory('general');
    setPriority(4);
    setIsActive(true);
  };

  const openEditForm = (entry: AiKnowledgeEntry) => {
    setEditingEntry(entry);
    setTitle(entry.title);
    setQuestionTrigger(entry.questionTrigger);
    setContent(entry.content);
    setCategory(entry.category);
    setPriority(entry.priority);
    setIsActive(entry.isActive);
    setActiveTab('form');
    setError(null);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError('Tafadhali jaza Kichwa na Maelezo/Jibu la maarifa.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await saveAiKnowledgeEntry(
        {
          title,
          questionTrigger,
          content,
          category,
          priority,
          isActive,
        },
        { uid: authorUid, displayName: authorName },
        editingEntry
      );
      setEntries((prev) => {
        const filtered = prev.filter((item) => item.id !== saved.id);
        return [saved, ...filtered];
      });
      showToast(
        editingEntry
          ? 'Maarifa yamesasishwa. M-Ai itayatumia mara moja popote pale.'
          : 'Maarifa mapya yamehifadhiwa! M-Ai imejifunza.'
      );
      resetForm();
      setActiveTab('list');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindwa kuhifadhi maarifa.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (entry: AiKnowledgeEntry) => {
    const nextState = !entry.isActive;
    setEntries((prev) =>
      prev.map((item) => (item.id === entry.id ? { ...item, isActive: nextState } : item))
    );
    try {
      await toggleAiKnowledgeEntry(entry, nextState);
      showToast(nextState ? 'Maarifa yamewashwa.' : 'Maarifa yamesimamishwa kwa muda.');
    } catch (err) {
      setEntries((prev) =>
        prev.map((item) => (item.id === entry.id ? { ...item, isActive: !nextState } : item))
      );
      setError(err instanceof Error ? err.message : 'Imeshindwa kubadili hali.');
    }
  };

  const handleDelete = async (entryId: string) => {
    setError(null);
    try {
      await deleteAiKnowledgeEntry(entryId);
      setEntries((prev) => prev.filter((item) => item.id !== entryId));
      setConfirmDeleteId(null);
      showToast('Maarifa yamefutwa.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindwa kufuta maarifa.');
    }
  };

  const bulkPreviewCount = useMemo(() => parseBulkKnowledgeText(bulkText).length, [bulkText]);

  const handleBulkImport = async () => {
    if (!bulkText.trim()) {
      setError('Bandika orodha ya maarifa kwanza (mfano: Swali | Jibu).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const count = await bulkImportAiKnowledge(bulkText, bulkCategory, bulkPriority, {
        uid: authorUid,
        displayName: authorName,
      });
      setBulkText('');
      await loadEntries(true);
      setActiveTab('list');
      showToast(`Maarifa ${count} yameingizwa na kuhifadhiwa kwa M-Ai.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindwa kuingiza maarifa kwa wingi.');
    } finally {
      setSaving(false);
    }
  };

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.questionTrigger.toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [entries, searchQuery, categoryFilter]);

  const activeCount = useMemo(() => entries.filter((e) => e.isActive).length, [entries]);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-emerald-950 via-teal-900 to-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5 text-emerald-300" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-base leading-tight truncate">
              Kujifunza AI (Maarifa ya M-Ai)
            </h3>
            <p className="text-xs text-emerald-100/80 mt-0.5 truncate">
              Mafunzo ya pamoja ({activeCount} hai / {entries.length} jumla) — hutumika popote M-Ai
              ikiulizwa
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadEntries(true)}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
            title="Onyesha upya"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
              title="Funga"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 px-4 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('list')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
            activeTab === 'list'
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
          }`}
        >
          Orodha ({entries.length})
        </button>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setActiveTab('form');
          }}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition ${
            activeTab === 'form'
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          {editingEntry ? 'Hariri Maarifa' : 'Ongeza Maarifa'}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('bulk')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition ${
            activeTab === 'bulk'
              ? 'bg-emerald-600 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          Ingiza Mengi (Bulk)
        </button>
      </div>

      <div className="p-4 space-y-4">
        {feedback && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200">
            {error}
          </div>
        )}

        {activeTab === 'list' && (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tafuta kichwa, swali au maudhui..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as AiKnowledgeCategory | 'all')}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="all">Makundi Yote</option>
                {AI_KNOWLEDGE_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.labelSw}
                  </option>
                ))}
              </select>
            </div>

            {loading ? (
              <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Inapakia maarifa...</span>
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="py-10 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40">
                <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  Hakuna maarifa yaliyohifadhiwa bado
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Bonyeza &ldquo;Ongeza Maarifa&rdquo; kumfundisha M-Ai taarifa muhimu za kujibu
                  popote pale.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[55vh] overflow-y-auto pr-1">
                {filteredEntries.map((entry) => {
                  const catLabel =
                    AI_KNOWLEDGE_CATEGORIES.find((c) => c.id === entry.category)?.labelSw ||
                    entry.category;
                  return (
                    <div
                      key={entry.id}
                      className={`rounded-xl border p-3.5 transition ${
                        entry.isActive
                          ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70'
                          : 'border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 opacity-75'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200">
                              {catLabel}
                            </span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200">
                              Kipaumbele {entry.priority}/5
                              {entry.priority === 5 ? ' (Kuu)' : ''}
                            </span>
                            {!entry.isActive && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                Imezimwa
                              </span>
                            )}
                          </div>
                          <h4 className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                            {entry.title}
                          </h4>
                          {entry.questionTrigger && (
                            <p className="text-xs text-teal-700 dark:text-teal-300 mt-0.5">
                              Swali kichocheo: {entry.questionTrigger}
                            </p>
                          )}
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 whitespace-pre-wrap line-clamp-4">
                            {entry.content}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-1.5">
                            Na {entry.authorName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleToggle(entry)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                            title={entry.isActive ? 'Zima' : 'Washa'}
                          >
                            {entry.isActive ? (
                              <ToggleRight className="w-5 h-5 text-emerald-600" />
                            ) : (
                              <ToggleLeft className="w-5 h-5 text-slate-400" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(entry)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                            title="Hariri"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {confirmDeleteId === entry.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDelete(entry.id)}
                                className="px-2 py-1 rounded-md bg-rose-600 text-white text-[11px] font-semibold"
                              >
                                Futa
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-1 rounded-md bg-slate-200 dark:bg-slate-700 text-[11px]"
                              >
                                Hapana
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(entry.id)}
                              className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600"
                              title="Futa"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'form' && (
          <form onSubmit={(e) => void handleSaveEntry(e)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Kichwa cha Maarifa *
                </label>
                <input
                  type="text"
                  required
                  maxLength={180}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Mfano: Mawasiliano rasmi ya Malosha Forums"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Kundi
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as AiKnowledgeCategory)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {AI_KNOWLEDGE_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.labelSw}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Swali Kichocheo / Maneno Muhimu (si lazima)
              </label>
              <input
                type="text"
                maxLength={400}
                value={questionTrigger}
                onChange={(e) => setQuestionTrigger(e.target.value)}
                placeholder="Mfano: Malosha Forums inapatikana wapi, namba ya simu, gharama..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Maarifa Sahihi / Jibu Rasmi kwa M-Ai *
              </label>
              <textarea
                required
                rows={6}
                maxLength={12000}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Andika ukweli, maelezo kamili, hatua au jibu sahihi ambalo M-Ai inapaswa kulitumia kila inapoulizwa kuhusu mada hii..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <p className="text-[11px] text-slate-400 mt-1 text-right">
                {content.length}/12,000 herufi
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-3">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Kipaumbele:
                  <select
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    className="ml-2 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value={5}>5 — Kuu (kumbukwa kila mara)</option>
                    <option value={4}>4 — Juu</option>
                    <option value={3}>3 — Kawaida</option>
                    <option value={2}>2 — Chini</option>
                    <option value={1}>1 — Ziada</option>
                  </select>
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  Hai (Tumia mara moja)
                </label>
              </div>
              <div className="flex items-center gap-2">
                {editingEntry && (
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setActiveTab('list');
                    }}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Ghairi
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {editingEntry ? 'Hifadhi Mabadiliko' : 'Mfundishe M-Ai'}
                </button>
              </div>
            </div>
          </form>
        )}

        {activeTab === 'bulk' && (
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3 text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                Muundo unaokubaliwa (hadi vipande 40 kwa mara moja):
              </p>
              <p>
                • <strong>Swali | Jibu</strong> (mstari mmoja kwa kila kipande)
              </p>
              <p>
                • Au aya zilizotenganishwa kwa mstari mtupu (<strong>Kichwa: Maelezo</strong>)
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <select
                value={bulkCategory}
                onChange={(e) => setBulkCategory(e.target.value as AiKnowledgeCategory)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                {AI_KNOWLEDGE_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.labelSw}
                  </option>
                ))}
              </select>
              <select
                value={bulkPriority}
                onChange={(e) => setBulkPriority(Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value={5}>Kipaumbele 5 (Kuu)</option>
                <option value={4}>Kipaumbele 4 (Juu)</option>
                <option value={3}>Kipaumbele 3 (Kawaida)</option>
              </select>
            </div>
            <textarea
              rows={8}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={
                'Mwanzilishi wa Malosha Forums ni nani? | David Malosha Amos.\nMifumo Bora Tanzania inafanya nini? | Inajenga mifumo ya kidijitali, elimu na jamii.'
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500">
                Vipande vilivyotambuliwa: <strong>{bulkPreviewCount}</strong>
              </span>
              <button
                type="button"
                disabled={saving || bulkPreviewCount === 0}
                onClick={() => void handleBulkImport()}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Ingiza Maarifa ({bulkPreviewCount})
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
