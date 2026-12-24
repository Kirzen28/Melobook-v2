import React, { useEffect, useMemo, useState } from 'react';
import { authFetch } from '../utils/authFetch';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bug,
  Check,
  CheckCircle2,
  DownloadCloud,
  Lightbulb,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  WifiOff,
  Wrench,
  X,
  Zap
} from 'lucide-react';
import { ChangelogCategory, ChangelogEntry, RoadmapItem } from '../types';
import { useApp } from '../context/AppContext';
import {
  CHANGELOG_SUMMARY_MAX,
  CHANGELOG_TITLE_MAX,
  CHANGELOG_VERSION_MAX,
  computeNextSemverVersion,
  formatChangelogDate,
  getLatestChangelogEntry,
  INITIAL_CHANGELOG_ENTRIES,
  mergeChangelogEntries,
  selectDefaultRoadmapItemsForRelease
} from '../utils/changelogUtils';
import {
  deleteChangelogEntry,
  saveChangelogEntry,
  subscribeChangelogEntries
} from '../services/changelogService';
import { fetchLiveRoadmapItems } from '../services/roadmapService';
import { formatRoadmapDate } from '../utils/roadmapUtils';
import { MODAL_BACKDROP_MOTION, MODAL_PANEL_MOTION } from '../utils/motionPresets';
import { useEscapeKey } from '../utils/useEscapeKey';

type CategoryFilter = 'all' | ChangelogCategory;

const FILTER_TABS: ReadonlyArray<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: 'Toutes' },
  { id: 'feature', label: 'Nouveautés' },
  { id: 'improvement', label: 'Améliorations' },
  { id: 'fix', label: 'Corrections' }
];

const getTodayIso = (): string => new Date().toISOString().slice(0, 10);

export const ChangelogView: React.FC = () => {
  const {
    currentUser,
    firebaseUser,
    isGuest,
    isSuperAdmin,
    isOnline,
    appBuildInfo,
    isUpdateAvailable,
    isApplyingUpdate,
    isCheckingUpdate,
    checkForManualUpdate,
    applyAppUpdate,
    showNotification
  } = useApp();

  const [remoteEntries, setRemoteEntries] = useState<ChangelogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadWarning, setLoadWarning] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState<'form' | 'generate'>('form');
  const [generatedFromAi, setGeneratedFromAi] = useState(false);
  const [editingEntry, setEditingEntry] = useState<ChangelogEntry | null>(null);
  const [formVersion, setFormVersion] = useState('');
  const [formDate, setFormDate] = useState(getTodayIso());
  const [formTitle, setFormTitle] = useState('');
  const [formSummary, setFormSummary] = useState('');
  const [formFeatures, setFormFeatures] = useState('');
  const [formImprovements, setFormImprovements] = useState('');
  const [formFixes, setFormFixes] = useState('');
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // AI Generator state
  const [liveRoadmapItems, setLiveRoadmapItems] = useState<RoadmapItem[]>([]);
  const [loadingRoadmap, setLoadingRoadmap] = useState(false);
  const [roadmapLoadError, setRoadmapLoadError] = useState('');
  const [selectedRoadmapIds, setSelectedRoadmapIds] = useState<Set<string>>(new Set());
  const [generatorNotes, setGeneratorNotes] = useState('');
  const [bumpMode, setBumpMode] = useState<'auto' | 'major'>('auto');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatorError, setGeneratorError] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const uid = firebaseUser?.uid || currentUser?.uid || null;
  const canManageChangelog = !isGuest && isSuperAdmin && Boolean(uid);

  useEffect(() => {
    setLoading(true);
    setLoadWarning(false);
    const unsubscribe = subscribeChangelogEntries(
      (list) => {
        setRemoteEntries(list);
        setLoading(false);
        setLoadWarning(false);
      },
      () => {
        setLoading(false);
        setLoadWarning(true);
      }
    );
    return () => unsubscribe();
  }, []);

  useEscapeKey(isModalOpen && !isSaving && !isGenerating, () => setIsModalOpen(false));

  const mergedEntries = useMemo(
    () => mergeChangelogEntries(remoteEntries, INITIAL_CHANGELOG_ENTRIES),
    [remoteEntries]
  );

  const latestChangelogEntry = useMemo(
    () => getLatestChangelogEntry(mergedEntries),
    [mergedEntries]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedEntries.filter((entry) => {
      if (categoryFilter === 'feature' && entry.features.length === 0) return false;
      if (categoryFilter === 'improvement' && entry.improvements.length === 0) return false;
      if (categoryFilter === 'fix' && entry.fixes.length === 0) return false;

      if (!q) return true;
      const haystack = [
        entry.version,
        entry.title,
        entry.summary || '',
        ...entry.features,
        ...entry.improvements,
        ...entry.fixes
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [mergedEntries, categoryFilter, searchQuery]);

  const openCreateModal = () => {
    setEditingEntry(null);
    setModalStep('form');
    setGeneratedFromAi(false);
    setFormVersion('');
    setFormDate(getTodayIso());
    setFormTitle('');
    setFormSummary('');
    setFormFeatures('');
    setFormImprovements('');
    setFormFixes('');
    setFormError('');
    setIsModalOpen(true);
  };

  const openGenerateModal = async () => {
    setEditingEntry(null);
    setModalStep('generate');
    setGeneratedFromAi(false);
    setGeneratorError('');
    setRoadmapLoadError('');
    setGeneratorNotes('');
    setBumpMode('auto');
    setIsModalOpen(true);
    setLoadingRoadmap(true);
    try {
      const items = await fetchLiveRoadmapItems(60);
      setLiveRoadmapItems(items);
      const preselected = selectDefaultRoadmapItemsForRelease(items, latestChangelogEntry);
      setSelectedRoadmapIds(new Set(preselected));
    } catch {
      setLiveRoadmapItems([]);
      setSelectedRoadmapIds(new Set());
      setRoadmapLoadError('Impossible de charger les tickets Roadmap. Vous pouvez saisir vos notes ci-dessous.');
    } finally {
      setLoadingRoadmap(false);
    }
  };

  const toggleRoadmapSelection = (id: string) => {
    setSelectedRoadmapIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleGenerateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageChangelog || isGenerating) return;

    const selectedItems = liveRoadmapItems.filter((item) => selectedRoadmapIds.has(item.id));
    if (selectedItems.length === 0 && !generatorNotes.trim()) {
      setGeneratorError('Sélectionnez au moins un ticket Roadmap ou saisissez quelques notes.');
      return;
    }

    setGeneratorError('');
    setIsGenerating(true);
    try {
      const response = await authFetch('/api/generate-changelog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latestVersion: latestChangelogEntry?.version || '',
          notes: generatorNotes.trim(),
          roadmapItems: selectedItems.map((item) => ({
            category: item.category,
            featureName: item.featureName || '',
            title: item.title,
            description: item.description
          }))
        })
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.ok || !payload?.draft) {
        throw new Error(payload?.error || 'Impossible de générer le brouillon de mise à jour.');
      }

      const draft = payload.draft as {
        title: string;
        summary?: string;
        features: string[];
        improvements: string[];
        fixes: string[];
      };

      const nextVersion = computeNextSemverVersion(
        latestChangelogEntry?.version,
        {
          features: draft.features || [],
          improvements: draft.improvements || [],
          fixes: draft.fixes || []
        },
        bumpMode
      );

      setFormVersion(nextVersion);
      setFormDate(getTodayIso());
      setFormTitle(draft.title || '');
      setFormSummary(draft.summary || '');
      setFormFeatures((draft.features || []).join('\n'));
      setFormImprovements((draft.improvements || []).join('\n'));
      setFormFixes((draft.fixes || []).join('\n'));
      setFormError('');
      setGeneratedFromAi(true);
      setModalStep('form');
    } catch (err: any) {
      setGeneratorError(err?.message || 'Erreur lors de la génération automatique.');
    } finally {
      setIsGenerating(false);
    }
  };

  const openEditModal = (entry: ChangelogEntry) => {
    setEditingEntry(entry);
    setModalStep('form');
    setGeneratedFromAi(false);
    setFormVersion(entry.version);
    setFormDate(entry.releaseDate || getTodayIso());
    setFormTitle(entry.title);
    setFormSummary(entry.summary || '');
    setFormFeatures(entry.features.join('\n'));
    setFormImprovements(entry.improvements.join('\n'));
    setFormFixes(entry.fixes.join('\n'));
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !canManageChangelog || isSaving) return;
    setFormError('');
    setIsSaving(true);
    try {
      await saveChangelogEntry(
        {
          version: formVersion,
          releaseDate: formDate,
          title: formTitle,
          summary: formSummary,
          features: formFeatures,
          improvements: formImprovements,
          fixes: formFixes
        },
        uid,
        editingEntry
      );
      setIsModalOpen(false);
      showNotification(
        editingEntry ? 'Note de version mise à jour' : 'Version publiée dans le changelog',
        'success'
      );
    } catch (err: any) {
      setFormError(err?.message || "Impossible d'enregistrer cette version.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (entry: ChangelogEntry) => {
    if (!canManageChangelog || entry.isSeed || deletingId) return;
    if (confirmDeleteId !== entry.id) {
      setConfirmDeleteId(entry.id);
      return;
    }
    setDeletingId(entry.id);
    try {
      await deleteChangelogEntry(entry.id);
      setConfirmDeleteId(null);
      showNotification('Note de version supprimée', 'success');
    } catch {
      showNotification('Impossible de supprimer cette note de version', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const inputCls =
    'w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-blue-500';

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-6 space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-xs sm:text-sm text-slate-600 dark:text-gray-400">
          Historique des versions publiées et vérification de mise à jour de l’application.
        </p>

        {canManageChangelog && (
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={openGenerateModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Générer une mise à jour</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#26262B] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Publier manuellement</span>
            </button>
          </div>
        )}
      </div>

      {/* App Update Status Card */}
      <section className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {!isOnline ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400">
                <WifiOff className="w-4 h-4 shrink-0" />
                <span>Mode hors-ligne actif</span>
              </span>
            ) : isUpdateAvailable ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-blue-600 dark:text-blue-400">
                <DownloadCloud className="w-4 h-4 shrink-0" />
                <span>Nouvelle mise à jour prête à être installée</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Application à jour</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-gray-400">
            <span>Version installée</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-gray-200">
              {appBuildInfo.displayLabel}
            </span>
            {appBuildInfo.buildId && appBuildInfo.buildId !== 'dev' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-gray-500">
                  Build {appBuildInfo.buildId}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isUpdateAvailable ? (
            <button
              type="button"
              onClick={() => applyAppUpdate()}
              disabled={isApplyingUpdate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isApplyingUpdate ? 'animate-spin' : ''}`} />
              <span>{isApplyingUpdate ? 'Mise à jour...' : 'Appliquer la mise à jour'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => checkForManualUpdate()}
              disabled={isCheckingUpdate || !isOnline}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#26262B] border border-slate-300 dark:border-[#333] text-slate-800 dark:text-gray-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
              <span>{isCheckingUpdate ? 'Vérification...' : 'Vérifier les mises à jour'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-[#141417] border border-slate-200 dark:border-[#222224] rounded-xl overflow-x-auto">
          {FILTER_TABS.map((tab) => {
            const active = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-[#222228] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative flex-1 md:max-w-xs">
          <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher une version ou note..."
            className="w-full bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {loadWarning && (
        <div className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] text-xs text-slate-600 dark:text-gray-400">
          Synchronisation distante indisponible pour le moment : affichage de l’historique intégré.
        </div>
      )}

      {/* Release Notes Timeline */}
      {loading && remoteEntries.length === 0 ? (
        <div className="space-y-4">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-5 space-y-3 animate-pulse"
            >
              <div className="h-4 w-40 bg-slate-200 dark:bg-[#1F1F26] rounded" />
              <div className="h-5 w-72 bg-slate-200 dark:bg-[#1F1F26] rounded" />
              <div className="h-3 w-full bg-slate-100 dark:bg-[#18181D] rounded" />
              <div className="h-3 w-4/5 bg-slate-100 dark:bg-[#18181D] rounded" />
            </div>
          ))}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="bg-white dark:bg-[#111112] border border-dashed border-slate-300 dark:border-[#2A2A32] rounded-xl p-8 text-center space-y-2">
          <div className="text-sm font-semibold text-slate-800 dark:text-gray-200">
            Aucune note de version correspondante
          </div>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            Modifiez votre filtre ou votre recherche pour afficher l’historique complet.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredEntries.map((entry) => {
            const showFeatures =
              (categoryFilter === 'all' || categoryFilter === 'feature') &&
              entry.features.length > 0;
            const showImprovements =
              (categoryFilter === 'all' || categoryFilter === 'improvement') &&
              entry.improvements.length > 0;
            const showFixes =
              (categoryFilter === 'all' || categoryFilter === 'fix') &&
              entry.fixes.length > 0;

            return (
              <article
                key={entry.id}
                className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-gray-400">
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {entry.version}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatChangelogDate(entry.releaseDate)}</span>
                    </div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                      {entry.title}
                    </h2>
                    {entry.summary && (
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-gray-400 leading-relaxed">
                        {entry.summary}
                      </p>
                    )}
                  </div>

                  {canManageChangelog && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(entry)}
                        title="Modifier cette version"
                        aria-label={`Modifier ${entry.version}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-gray-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E1E24] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {!entry.isSeed && (
                        <button
                          type="button"
                          onClick={() => handleDelete(entry)}
                          disabled={deletingId === entry.id}
                          title={
                            confirmDeleteId === entry.id
                              ? 'Confirmer la suppression'
                              : 'Supprimer cette version'
                          }
                          aria-label={`Supprimer ${entry.version}`}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            confirmDeleteId === entry.id
                              ? 'bg-rose-600 text-white'
                              : 'text-slate-500 hover:text-rose-600 dark:text-gray-400 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-[#1E1E24]'
                          }`}
                        >
                          {confirmDeleteId === entry.id ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200/80 dark:border-[#202026] space-y-3">
                  {showFeatures && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>Nouveautés</span>
                      </div>
                      <ul className="space-y-1 pl-5 list-disc text-xs sm:text-[13px] text-slate-700 dark:text-gray-300 leading-relaxed">
                        {entry.features.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {showImprovements && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                        <span>Améliorations</span>
                      </div>
                      <ul className="space-y-1 pl-5 list-disc text-xs sm:text-[13px] text-slate-700 dark:text-gray-300 leading-relaxed">
                        {entry.improvements.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {showFixes && (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                        <Wrench className="w-3.5 h-3.5 shrink-0" />
                        <span>Corrections</span>
                      </div>
                      <ul className="space-y-1 pl-5 list-disc text-xs sm:text-[13px] text-slate-700 dark:text-gray-300 leading-relaxed">
                        {entry.fixes.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Admin Publish / Edit / Generate Modal */}
      <AnimatePresence>
        {isModalOpen && canManageChangelog && (
          <motion.div
            {...MODAL_BACKDROP_MOTION}
            role="dialog"
            aria-modal="true"
            aria-label="Note de version"
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => !isSaving && !isGenerating && setIsModalOpen(false)}
          >
            <motion.div
              {...MODAL_PANEL_MOTION}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-[#222224] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {modalStep === 'generate'
                      ? 'Générer une note de version'
                      : editingEntry
                        ? `Modifier ${editingEntry.version}`
                        : generatedFromAi
                          ? 'Relire la publication générée'
                          : 'Publier une note de version'}
                  </h3>
                  {modalStep === 'generate' && latestChangelogEntry && (
                    <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5 flex items-center gap-1.5">
                      <span>Dernière version</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-gray-300">
                        {latestChangelogEntry.version}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {formatChangelogDate(latestChangelogEntry.releaseDate)}
                      </span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isSaving || isGenerating}
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Fermer"
                  className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-40"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {modalStep === 'generate' ? (
                <form onSubmit={handleGenerateDraft} className="flex-1 overflow-y-auto p-4 space-y-4">
                  {generatorError && (
                    <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400">
                      {generatorError}
                    </div>
                  )}

                  {/* Step 1: Roadmap Live Tickets */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-800 dark:text-gray-200">
                        Tickets Roadmap « En ligne » à inclure
                      </label>
                      {liveRoadmapItems.length > 0 && (
                        <div className="flex items-center gap-3 text-[11px]">
                          <span className="tabular-nums text-slate-500 dark:text-gray-400">
                            {selectedRoadmapIds.size}/{liveRoadmapItems.length} sélectionné{selectedRoadmapIds.size > 1 ? 's' : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedRoadmapIds(
                                selectedRoadmapIds.size === liveRoadmapItems.length
                                  ? new Set()
                                  : new Set(liveRoadmapItems.map((i) => i.id))
                              )
                            }
                            className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {selectedRoadmapIds.size === liveRoadmapItems.length
                              ? 'Tout décocher'
                              : 'Tout cocher'}
                          </button>
                        </div>
                      )}
                    </div>

                    {loadingRoadmap ? (
                      <div className="border border-slate-200 dark:border-[#222224] rounded-lg p-3 space-y-2 animate-pulse">
                        <div className="h-4 w-3/4 bg-slate-200 dark:bg-[#1F1F26] rounded" />
                        <div className="h-4 w-2/3 bg-slate-200 dark:bg-[#1F1F26] rounded" />
                      </div>
                    ) : roadmapLoadError ? (
                      <div className="px-3 py-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
                        {roadmapLoadError}
                      </div>
                    ) : liveRoadmapItems.length === 0 ? (
                      <div className="px-3 py-3 rounded-lg border border-dashed border-slate-300 dark:border-[#2A2A32] text-xs text-slate-500 dark:text-gray-400">
                        Aucun ticket au statut « En ligne » trouvé. Saisissez vos notes ci-dessous pour générer la mise à jour.
                      </div>
                    ) : (
                      <div className="border border-slate-200 dark:border-[#222224] rounded-lg max-h-48 overflow-y-auto divide-y divide-slate-200/80 dark:divide-[#202026]">
                        {liveRoadmapItems.map((item) => {
                          const checked = selectedRoadmapIds.has(item.id);
                          const isBug = item.category === 'bug';
                          return (
                            <label
                              key={item.id}
                              className="flex items-start gap-2.5 px-3 py-2 hover:bg-slate-50 dark:hover:bg-[#16161A] cursor-pointer transition-colors"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleRoadmapSelection(item.id)}
                                className="mt-0.5 rounded border-slate-300 dark:border-[#3A3A44] text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                              />
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="text-xs font-medium text-slate-900 dark:text-gray-100 leading-snug">
                                  {item.title}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-gray-400">
                                  <span className={`inline-flex items-center gap-1 font-medium ${isBug ? 'text-amber-600 dark:text-amber-400' : 'text-blue-600 dark:text-blue-400'}`}>
                                    {isBug ? <Bug className="w-3 h-3 shrink-0" /> : <Lightbulb className="w-3 h-3 shrink-0" />}
                                    <span>{isBug ? 'Correction' : 'Idée'}</span>
                                  </span>
                                  {item.featureName && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="truncate max-w-[180px]">{item.featureName}</span>
                                    </>
                                  )}
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">
                                    {formatRoadmapDate(item.updatedAt || item.createdAt)}
                                  </span>
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Step 2: Free Notes */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 dark:text-gray-200 mb-1">
                      Notes complémentaires ou mots-clés
                    </label>
                    <textarea
                      rows={4}
                      value={generatorNotes}
                      onChange={(e) => setGeneratorNotes(e.target.value)}
                      placeholder="Ex: Fix alignement boutons zoom taille du texte, optimisation temps de chargement setlist, nouveau mode compact..."
                      maxLength={4000}
                      className={inputCls}
                    />
                  </div>

                  {/* Step 3: SemVer Increment Mode */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-slate-800 dark:text-gray-200">
                        Numérotation SemVer
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-gray-400">
                        {bumpMode === 'auto'
                          ? 'Correctif (+0.0.1) si corrections seules, Mineure (+0.1.0) sinon.'
                          : 'Force un saut de version majeure (+1.0.0).'}
                      </p>
                    </div>
                    <div className="inline-flex items-center p-1 bg-slate-200/70 dark:bg-[#141417] border border-slate-200 dark:border-[#222224] rounded-lg shrink-0 self-start sm:self-auto">
                      <button
                        type="button"
                        onClick={() => setBumpMode('auto')}
                        className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          bumpMode === 'auto'
                            ? 'bg-white dark:bg-[#222228] text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Auto (SemVer)
                      </button>
                      <button
                        type="button"
                        onClick={() => setBumpMode('major')}
                        className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          bumpMode === 'major'
                            ? 'bg-white dark:bg-[#222228] text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Majeure (+1.0.0)
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-[#222224] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() => setModalStep('form')}
                      className="text-xs text-slate-500 hover:text-slate-900 dark:text-gray-400 dark:hover:text-white cursor-pointer disabled:opacity-40"
                    >
                      Saisie manuelle
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => setIsModalOpen(false)}
                        className="px-3 py-1.5 rounded-lg text-xs text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-40"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={isGenerating || (selectedRoadmapIds.size === 0 && !generatorNotes.trim())}
                        className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {isGenerating ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            <span>Génération...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>Générer le brouillon</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 space-y-3">
                  {formError && (
                    <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400">
                      {formError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Version *
                      </label>
                      <input
                        type="text"
                        value={formVersion}
                        onChange={(e) => setFormVersion(e.target.value)}
                        placeholder="ex: v2.5.0"
                        maxLength={CHANGELOG_VERSION_MAX}
                        required
                        className={`${inputCls} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                        Date de publication *
                      </label>
                      <input
                        type="date"
                        value={formDate}
                        onChange={(e) => setFormDate(e.target.value)}
                        required
                        className={`${inputCls} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                      Titre de la version *
                    </label>
                    <input
                      type="text"
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      placeholder="ex: Nouveaux filtres de planning et mode hors-ligne"
                      maxLength={CHANGELOG_TITLE_MAX}
                      required
                      className={inputCls}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-gray-400 mb-1">
                      Résumé (optionnel)
                    </label>
                    <textarea
                      rows={2}
                      value={formSummary}
                      onChange={(e) => setFormSummary(e.target.value)}
                      placeholder="Présentation courte des évolutions de cette version..."
                      maxLength={CHANGELOG_SUMMARY_MAX}
                      className={inputCls}
                    />
                  </div>

                  <div className="pt-2 border-t border-slate-200 dark:border-[#222224] space-y-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-blue-600 dark:text-blue-400 mb-1">
                        Nouveautés (1 ligne par élément)
                      </label>
                      <textarea
                        rows={3}
                        value={formFeatures}
                        onChange={(e) => setFormFeatures(e.target.value)}
                        placeholder="Ajout du bouton ..."
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mb-1">
                        Améliorations (1 ligne par élément)
                      </label>
                      <textarea
                        rows={3}
                        value={formImprovements}
                        onChange={(e) => setFormImprovements(e.target.value)}
                        placeholder="Meilleure lisibilité de ..."
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-amber-600 dark:text-amber-400 mb-1">
                        Corrections (1 ligne par élément)
                      </label>
                      <textarea
                        rows={2}
                        value={formFixes}
                        onChange={(e) => setFormFixes(e.target.value)}
                        placeholder="Correction de ..."
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-2">
                    <div>
                      {generatedFromAi && !editingEntry && (
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => setModalStep('generate')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          <span>Régénérer</span>
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => setIsModalOpen(false)}
                        className="px-3 py-1.5 rounded-lg text-xs text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {isSaving ? 'Enregistrement...' : editingEntry ? 'Enregistrer' : 'Publier'}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
