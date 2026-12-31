import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { NAV_SPRING } from '../utils/motionPresets';
import {
  Plus,
  Search,
  Bug,
  Lightbulb,
  Heart,
  MessageSquare,
  Pencil,
  Clock,
  CalendarCheck,
  CheckCircle2,
  Sparkles,
  LogIn,
  GripVertical,
  Loader2,
  Image as ImageIcon,
  SlidersHorizontal
} from 'lucide-react';
import { RoadmapCategory, RoadmapFeature, RoadmapItem, RoadmapStatus } from '../types';
import {
  DEFAULT_ROADMAP_FEATURES,
  ROADMAP_COLUMNS,
  canChangeRoadmapStatus,
  canEditRoadmapItem,
  formatRoadmapDate,
  isMainAppAdmin,
  moveRoadmapItemStatus,
  resolveRoadmapItemFeatureName
} from '../utils/roadmapUtils';
import {
  seedDefaultRoadmapFeatures,
  subscribeRoadmapFeatures,
  subscribeRoadmapItems,
  subscribeUserRoadmapLikes,
  toggleRoadmapLike,
  updateRoadmapItemStatus
} from '../services/roadmapService';
import { useApp } from '../context/AppContext';
import { sendEmailVerification } from '../firebase';
import { formatMemberDisplayName } from '../utils/memberNameUtils';
import { RoadmapFormModal } from './RoadmapFormModal';
import { RoadmapDetailModal } from './RoadmapDetailModal';
import { AppSelect } from './AppSelect';
import { RoadmapFeaturesModal } from './RoadmapFeaturesModal';

const COLUMN_ICONS: Record<RoadmapStatus, React.FC<{ className?: string }>> = {
  idea_bug: Sparkles,
  planned: CalendarCheck,
  in_progress: Clock,
  live: CheckCircle2
};

const ROADMAP_FEATURES_SEEDED_KEY = 'melobook_rm_features_seeded_v1';

export const RoadmapView: React.FC = () => {
  const { currentUser, firebaseUser, isGuest, isSuperAdmin, exitGuestMode, showNotification } = useApp();

  const [items, setItems] = useState<RoadmapItem[]>([]);
  const [featuresFromDb, setFeaturesFromDb] = useState<RoadmapFeature[]>([]);
  const [featuresLoaded, setFeaturesLoaded] = useState(false);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | RoadmapCategory>('all');
  const [featureFilter, setFeatureFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'likes'>('recent');
  const [mobileColumn, setMobileColumn] = useState<RoadmapStatus>('idea_bug');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isFeaturesModalOpen, setIsFeaturesModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RoadmapItem | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [pendingLikeId, setPendingLikeId] = useState<string | null>(null);
  const [pendingStatusId, setPendingStatusId] = useState<string | null>(null);
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<RoadmapStatus | null>(null);
  const justDraggedRef = useRef(false);

  const uid = firebaseUser?.uid || currentUser?.uid || null;
  const email = currentUser?.email || firebaseUser?.email || null;
  const canChangeStatus = canChangeRoadmapStatus(email, isGuest);
  const canManageFeatures = !isGuest && Boolean(uid) && (isSuperAdmin || isMainAppAdmin(email));

  useEffect(() => {
    setLoading(true);
    setLoadError('');
    const unsubItems = subscribeRoadmapItems(
      (list) => {
        setItems(list);
        setLoading(false);
      },
      (err) => {
        setLoadError(err?.message || 'Impossible de charger la Roadmap pour le moment.');
        setLoading(false);
        console.error(err);
      }
    );
    return () => unsubItems();
  }, []);

  useEffect(() => {
    const unsubFeatures = subscribeRoadmapFeatures(
      (list) => {
        setFeaturesFromDb(list);
        setFeaturesLoaded(true);
        if (list.length > 0 && typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(ROADMAP_FEATURES_SEEDED_KEY, '1');
          } catch {
            // ignore storage errors
          }
        }
      },
      (err) => {
        console.error('Failed to subscribe roadmap features:', err);
      }
    );
    return () => unsubFeatures();
  }, []);

  useEffect(() => {
    if (!featuresLoaded || featuresFromDb.length > 0 || !canManageFeatures || !uid) return;
    let alreadySeeded = false;
    try {
      alreadySeeded = window.localStorage.getItem(ROADMAP_FEATURES_SEEDED_KEY) === '1';
    } catch {
      alreadySeeded = false;
    }
    if (alreadySeeded) return;
    let cancelled = false;
    void seedDefaultRoadmapFeatures(uid)
      .then(() => {
        if (cancelled) return;
        try {
          window.localStorage.setItem(ROADMAP_FEATURES_SEEDED_KEY, '1');
        } catch {
          // ignore storage errors
        }
      })
      .catch((err) => {
        console.error('Failed to seed default roadmap features:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [featuresLoaded, featuresFromDb.length, canManageFeatures, uid]);

  const availableFeatures = useMemo<ReadonlyArray<Pick<RoadmapFeature, 'id' | 'name' | 'order'>>>(() => {
    if (featuresFromDb.length > 0) return featuresFromDb;
    let alreadySeeded = false;
    try {
      alreadySeeded =
        typeof window !== 'undefined' &&
        window.localStorage.getItem(ROADMAP_FEATURES_SEEDED_KEY) === '1';
    } catch {
      alreadySeeded = false;
    }
    if (!featuresLoaded || !alreadySeeded) {
      return DEFAULT_ROADMAP_FEATURES;
    }
    return [];
  }, [featuresFromDb, featuresLoaded]);

  useEffect(() => {
    if (isGuest || !uid) {
      setLikedIds(new Set());
      return;
    }
    const unsubLikes = subscribeUserRoadmapLikes(
      uid,
      (liked) => {
        setLikedIds(liked);
      },
      (err) => {
        console.error('Failed to subscribe roadmap likes:', err);
      }
    );
    return () => unsubLikes();
  }, [isGuest, uid]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      const featureLabel = resolveRoadmapItemFeatureName(item, availableFeatures);
      if (featureFilter === '__none__') {
        if (featureLabel) return false;
      } else if (featureFilter !== 'all') {
        const matchesId = item.featureId === featureFilter;
        const selectedFeat = availableFeatures.find((f) => f.id === featureFilter);
        const matchesName = Boolean(
          selectedFeat && featureLabel && featureLabel.toLowerCase() === selectedFeat.name.toLowerCase()
        );
        if (!matchesId && !matchesName) return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (featureLabel ? featureLabel.toLowerCase().includes(q) : false) ||
        formatMemberDisplayName(item.authorName, 'Utilisateur').toLowerCase().includes(q)
      );
    });

    if (sortBy === 'likes') {
      return [...list].sort((a, b) => b.likesCount - a.likesCount);
    }
    return list;
  }, [items, categoryFilter, featureFilter, searchQuery, sortBy, availableFeatures]);

  const itemsByColumn = useMemo(() => {
    const grouped: Record<RoadmapStatus, RoadmapItem[]> = {
      idea_bug: [],
      planned: [],
      in_progress: [],
      live: []
    };
    for (const item of filteredItems) {
      grouped[item.status].push(item);
    }
    return grouped;
  }, [filteredItems]);

  const selectedItem = useMemo(
    () => (selectedItemId ? items.find((i) => i.id === selectedItemId) || null : null),
    [items, selectedItemId]
  );

  const handleLikeClick = async (e: React.MouseEvent, item: RoadmapItem) => {
    e.stopPropagation();
    if (isGuest || !uid) {
      showNotification('Connectez-vous pour aimer une proposition', 'info');
      return;
    }
    if (pendingLikeId === item.id) return;
    setPendingLikeId(item.id);
    try {
      await toggleRoadmapLike(item, uid, likedIds.has(item.id));
    } catch {
      showNotification('Impossible de mettre à jour le like', 'error');
    } finally {
      setPendingLikeId(null);
    }
  };

  const handleDropStatusChange = async (itemId: string, nextStatus: RoadmapStatus) => {
    if (!canChangeStatus || pendingStatusId === itemId) return;
    const targetItem = items.find((i) => i.id === itemId);
    if (!targetItem || targetItem.status === nextStatus) return;

    const previousStatus = targetItem.status;
    setItems((prev) => moveRoadmapItemStatus(prev, itemId, nextStatus));
    setPendingStatusId(itemId);
    try {
      await updateRoadmapItemStatus(itemId, nextStatus);
      showNotification('Statut mis à jour', 'success');
    } catch {
      setItems((prev) => moveRoadmapItemStatus(prev, itemId, previousStatus));
      showNotification('Impossible de modifier le statut', 'error');
    } finally {
      setPendingStatusId(null);
    }
  };



  const openCreateModal = () => {
    if (isGuest || !uid) {
      showNotification('Connectez-vous pour publier une idée ou un bug', 'info');
      return;
    }
    setEditingItem(null);
    setIsFormOpen(true);
  };

  const openEditModal = (item: RoadmapItem) => {
    setSelectedItemId(null);
    setEditingItem(item);
    setIsFormOpen(true);
  };

  const renderCard = (item: RoadmapItem) => {
    const liked = likedIds.has(item.id);
    const isAuthor = canEditRoadmapItem(item, uid, isGuest);
    const featureLabel = resolveRoadmapItemFeatureName(item, availableFeatures);
    const isDraggable = canChangeStatus && pendingStatusId !== item.id;
    const isDragging = draggedItemId === item.id;

    return (
      <article
        key={item.id}
        draggable={isDraggable}
        onDragStart={(e) => {
          if (!isDraggable) {
            e.preventDefault();
            return;
          }
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', item.id);
          setDraggedItemId(item.id);
          justDraggedRef.current = true;
        }}
        onDragEnd={() => {
          setDraggedItemId(null);
          setDragOverColumn(null);
          window.setTimeout(() => {
            justDraggedRef.current = false;
          }, 0);
        }}
        onClick={() => {
          if (!justDraggedRef.current) setSelectedItemId(item.id);
        }}
        className={`bg-slate-50 dark:bg-[#141417] border border-slate-200 dark:border-[#222224] hover:border-slate-400 dark:hover:border-[#34343C] hover:-translate-y-0.5 hover:shadow-md rounded-xl p-4 space-y-3 transition-all duration-150 ${
          isDraggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
        } ${isDragging ? 'opacity-50 scale-[0.98]' : ''}`}
      >
        {/* Top unboxed metadata line */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-gray-400 min-w-0 truncate">
            {item.category === 'bug' ? (
              <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                <Bug className="w-3.5 h-3.5" />
                <span>Bug</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Idée</span>
              </span>
            )}
            {featureLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-700 dark:text-gray-300 font-medium truncate">
                  {featureLabel}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="truncate">{formatMemberDisplayName(item.authorName, 'Utilisateur')}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[11px] text-gray-500 shrink-0">
              {formatRoadmapDate(item.createdAt)}
            </span>
          </div>

          {(isAuthor || canChangeStatus) && (
            <div className="flex items-center gap-1 shrink-0">
              {isAuthor && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEditModal(item);
                  }}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1E1E24] transition-colors shrink-0 cursor-pointer"
                  title="Modifier ma publication"
                  aria-label="Modifier ma publication"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
              {canChangeStatus && (
                <span
                  className="p-1 text-slate-400 dark:text-gray-500"
                  title="Glisser vers une autre colonne pour changer le statut"
                  aria-hidden="true"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
          )}
        </div>

        {/* Title & excerpt */}
        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2">
            {item.title}
          </h3>
          <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed line-clamp-3 whitespace-pre-line">
            {item.description}
          </p>
        </div>

        {/* Compact image thumbnails strip */}
        {item.images.length > 0 && (
          <div className="grid grid-cols-3 gap-1.5">
            {item.images.slice(0, 3).map((src, idx) => (
              <div
                key={idx}
                className="aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-[#222224] bg-[#F4F6F9] dark:bg-[#0A0A0B]"
              >
                <img
                  src={src}
                  alt={`${item.title} — aperçu ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            ))}
          </div>
        )}

        {/* Footer: likes, comments, images */}
        <div className="pt-2 border-t border-slate-200 dark:border-[#1E1E22] flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={(e) => handleLikeClick(e, item)}
              disabled={pendingLikeId === item.id}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                liked
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-400'
                  : 'bg-slate-50 dark:bg-[#18181D] border-slate-300 dark:border-[#26262E] text-slate-700 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-[#363642]'
              }`}
              aria-label={`Aimer (${item.likesCount})`}
            >
              <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
              <span className="font-mono tabular-nums">{item.likesCount}</span>
            </button>

            <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-gray-400">
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">{item.commentsCount}</span>
            </span>

            {item.images.length > 0 && (
              <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                <ImageIcon className="w-3.5 h-3.5" />
                <span className="font-mono tabular-nums">{item.images.length}</span>
              </span>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-xs sm:text-sm text-slate-600 dark:text-gray-400">
          Proposez des fonctionnalités, signalez des anomalies et suivez les mises en ligne.
        </p>

        <div className="shrink-0 flex items-center gap-2 flex-wrap">
          {canManageFeatures && (
            <button
              type="button"
              onClick={() => setIsFeaturesModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#111112] hover:bg-slate-100 dark:hover:bg-[#1C1C1E] border border-slate-200 dark:border-[#222224] text-slate-700 dark:text-gray-200 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Gérer les fonctionnalités</span>
            </button>
          )}
          {isGuest || !uid ? (
            <button
              type="button"
              onClick={exitGuestMode}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Se connecter pour participer</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Proposer une idée / bug</span>
            </button>
          )}
        </div>
      </div>

      {/* Guest read-only banner */}
      {isGuest && (
        <div className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dark:text-gray-300">
          <span>
            Mode visiteur actif : vous consultez la Roadmap en lecture seule.
          </span>
          <button
            type="button"
            onClick={exitGuestMode}
            className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-semibold cursor-pointer"
          >
            Se connecter
          </button>
        </div>
      )}



      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher par titre, texte ou auteur..."
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Category segmented filter */}
          <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                categoryFilter === 'all'
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {categoryFilter === 'all' && (
                <motion.div
                  layoutId="roadmap-category-pill"
                  transition={NAV_SPRING}
                  className="absolute inset-0 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg"
                />
              )}
              <span className="relative z-10">Tout</span>
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter('idea')}
              className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                categoryFilter === 'idea'
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {categoryFilter === 'idea' && (
                <motion.div
                  layoutId="roadmap-category-pill"
                  transition={NAV_SPRING}
                  className="absolute inset-0 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg"
                />
              )}
              <Lightbulb className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">Idées</span>
            </button>
            <button
              type="button"
              onClick={() => setCategoryFilter('bug')}
              className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                categoryFilter === 'bug'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {categoryFilter === 'bug' && (
                <motion.div
                  layoutId="roadmap-category-pill"
                  transition={NAV_SPRING}
                  className="absolute inset-0 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg"
                />
              )}
              <Bug className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">Bugs</span>
            </button>
          </div>

          {/* Feature filter */}
          <AppSelect
            ariaLabel="Filtrer par fonctionnalité"
            value={featureFilter}
            onChange={setFeatureFilter}
            className="w-full sm:w-auto sm:min-w-[190px] sm:max-w-[230px]"
            menuMinWidth={210}
            options={[
              { value: 'all', label: 'Toutes les fonctionnalités' },
              ...availableFeatures.map((feat) => ({
                value: feat.id,
                label: feat.name
              })),
              { value: '__none__', label: 'Non précisée' }
            ]}
            triggerClassName="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] hover:border-slate-300 dark:hover:border-[#323236] text-xs font-medium text-slate-800 dark:text-gray-200"
          />

          {/* Sort segmented control */}
          <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl">
            <button
              type="button"
              onClick={() => setSortBy('recent')}
              className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                sortBy === 'recent'
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {sortBy === 'recent' && (
                <motion.div
                  layoutId="roadmap-sort-pill"
                  transition={NAV_SPRING}
                  className="absolute inset-0 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg"
                />
              )}
              <span className="relative z-10">Récents</span>
            </button>
            <button
              type="button"
              onClick={() => setSortBy('likes')}
              className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                sortBy === 'likes'
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {sortBy === 'likes' && (
                <motion.div
                  layoutId="roadmap-sort-pill"
                  transition={NAV_SPRING}
                  className="absolute inset-0 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg"
                />
              )}
              <span className="relative z-10">Populaires</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile column switcher (< lg) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl lg:hidden">
        {ROADMAP_COLUMNS.map((col) => {
          const count = itemsByColumn[col.id].length;
          const isActive = mobileColumn === col.id;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => setMobileColumn(col.id)}
              className={`relative py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                isActive
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="roadmap-mobile-col-pill"
                  transition={NAV_SPRING}
                  className="absolute inset-0 bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg"
                />
              )}
              <span className="relative z-10 truncate">{col.label}</span>
              <span className="relative z-10 font-mono tabular-nums text-[11px] text-gray-500">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Error state */}
      {loadError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/25 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
          {loadError}
        </div>
      )}

      {/* Loading skeleton */}
      {loading ? (
        <div className="flex flex-col lg:flex-row gap-5 lg:overflow-x-auto pb-2">
          {ROADMAP_COLUMNS.map((col) => (
            <div
              key={col.id}
              className="lg:min-w-[300px] lg:flex-1 bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-[#1E1E22]">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">{col.label}</span>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-500" />
              </div>
              <div className="h-28 rounded-xl bg-slate-50 dark:bg-[#16161A] animate-pulse" />
              <div className="h-28 rounded-xl bg-slate-50 dark:bg-[#16161A] animate-pulse" />
            </div>
          ))}
        </div>
      ) : (
        /* 4-Column Horizontal-Scroll Kanban Board */
        <div className="flex flex-col lg:flex-row gap-5 items-stretch lg:items-start lg:overflow-x-auto pb-2">
          {ROADMAP_COLUMNS.map((col) => {
            const columnItems = itemsByColumn[col.id];
            const ColIcon = COLUMN_ICONS[col.id];
            const visibleOnMobile = mobileColumn === col.id;
            const draggedItem = draggedItemId
              ? items.find((i) => i.id === draggedItemId) || null
              : null;
            const isValidDropTarget =
              canChangeStatus && Boolean(draggedItem) && draggedItem!.status !== col.id;
            const isDragOver = dragOverColumn === col.id && isValidDropTarget;

            return (
              <section
                key={col.id}
                aria-label={col.label}
                onDragOver={(e) => {
                  if (!isValidDropTarget) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverColumn !== col.id) setDragOverColumn(col.id);
                }}
                onDragLeave={(e) => {
                  if (!canChangeStatus) return;
                  if (
                    e.relatedTarget instanceof Node &&
                    e.currentTarget.contains(e.relatedTarget)
                  ) {
                    return;
                  }
                  if (dragOverColumn === col.id) setDragOverColumn(null);
                }}
                onDrop={(e) => {
                  if (!canChangeStatus) return;
                  e.preventDefault();
                  const droppedId = e.dataTransfer.getData('text/plain') || draggedItemId;
                  setDragOverColumn(null);
                  setDraggedItemId(null);
                  if (droppedId) {
                    void handleDropStatusChange(droppedId, col.id);
                  }
                }}
                className={`${
                  visibleOnMobile ? 'flex' : 'hidden lg:flex'
                } lg:min-w-[300px] lg:flex-1 flex-col rounded-xl p-4 space-y-3 min-h-[260px] border transition-colors duration-150 ${
                  isDragOver
                    ? 'bg-blue-950/20 border-blue-500/80'
                    : 'bg-[#101012] border-[#222224]'
                }`}
              >
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-200 dark:border-[#1E1E22]">
                  <div className="flex items-center gap-2">
                    <ColIcon
                      className={`w-4 h-4 ${
                        col.id === 'live'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : col.id === 'in_progress'
                          ? 'text-blue-600 dark:text-blue-400'
                          : col.id === 'planned'
                          ? 'text-sky-600 dark:text-sky-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    />
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{col.label}</h2>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-gray-400">
                    {columnItems.length}
                  </span>
                </div>

                {columnItems.length === 0 ? (
                  <div className="py-10 px-4 text-center space-y-3">
                    <p className="text-xs text-gray-500">{col.emptyText}</p>
                    {col.id === 'idea_bug' && !isGuest && uid && (
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#2C2C34] text-xs font-medium text-slate-800 dark:text-gray-200 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Proposer</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">{columnItems.map(renderCard)}</div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <RoadmapFormModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingItem(null);
        }}
        editingItem={editingItem}
        features={availableFeatures}
        isSuperAdmin={canManageFeatures}
        onOpenManageFeatures={() => setIsFeaturesModalOpen(true)}
        disableEscapeClose={isFeaturesModalOpen}
      />

      {/* Detail + Comments Modal */}
      <RoadmapDetailModal
        item={selectedItem}
        features={availableFeatures}
        isLiked={selectedItem ? likedIds.has(selectedItem.id) : false}
        onClose={() => setSelectedItemId(null)}
        onEdit={openEditModal}
      />

      {/* Super-Admin Feature Management Modal */}
      {canManageFeatures && uid && (
        <RoadmapFeaturesModal
          isOpen={isFeaturesModalOpen}
          onClose={() => setIsFeaturesModalOpen(false)}
          features={featuresFromDb}
          authorUid={uid}
          onAfterSeed={() => {
            try {
              window.localStorage.setItem(ROADMAP_FEATURES_SEEDED_KEY, '1');
            } catch {
              // ignore storage errors
            }
          }}
        />
      )}
    </div>
  );
};
