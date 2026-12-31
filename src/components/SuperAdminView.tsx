import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crop,
  Eye,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  RotateCcw,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Moon,
  Trash2,
  Type,
  Upload,
  Users,
  X,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  ListOrdered,
  Lock,
  Music2,
  ListMusic,
  CalendarCheck2,
  Tv,
  Library,
  Gauge,
  Piano,
  Sliders,
  Map as RoadmapIcon,
  LayoutDashboard,
  Download,
  Tag,
  Plus
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  AccessPermission,
  AppBrandingConfig,
  DesktopNavItemId,
  Group,
  MenuGroupId,
  MenuItemId,
  NavigationMenuConfig,
  OpenGraphConfig,
  OpenGraphTwitterCard,
  UserProfile
} from '../types';
import {
  ACCESS_DEFINITIONS,
  ACCESS_ORDER,
  formatAccessSummary,
  toggleAccessInList
} from '../utils/accessUtils';
import {
  ACCENT_PRESETS,
  APP_BRANDING_FONTS,
  DEFAULT_APP_BRANDING,
  SURFACE_PALETTE_PRESETS,
  getBrandingFontMeta,
  getContrastTextColor,
  normalizeHexColor,
  processLogoFile,
  sanitizeBrandingConfig
} from '../utils/brandingUtils';
import {
  DEFAULT_OPEN_GRAPH_CONFIG,
  DEFAULT_OPEN_GRAPH_IMAGE_PATH,
  OPEN_GRAPH_ASPECT_PRESETS,
  readImageFileAsElement,
  sanitizeOpenGraphConfig
} from '../utils/openGraphUtils';
import { AppSelect } from './AppSelect';
import { MelobookLogo } from './MelobookLogo';
import { OpenGraphCropperModal } from './OpenGraphCropperModal';
import { UserAvatar } from '../utils/avatarPresets';
import { compareMembersByFirstName, formatMemberDisplayName } from '../utils/memberNameUtils';
import { MetronomeIcon } from './MetronomeIcon';
import {
  DEFAULT_NAVIGATION_MENU_CONFIG,
  DESKTOP_NAV_CATALOG,
  MENU_ITEM_CATALOG,
  areNavigationMenuConfigsEqual,
  moveDesktopNavItem,
  moveGroupInConfig,
  moveItemToGroup,
  moveItemWithinGroup,
  renameGroupInConfig,
  sanitizeNavigationMenuConfig
} from '../utils/navigationMenuUtils';
import {
  DEFAULT_EXCLUDED_CATEGORY_TAGS,
  MAX_CATEGORY_LENGTH,
  MAX_EXCLUDED_CATEGORY_TAGS,
  getExcludedTagReason,
  normalizeCategoryKey,
  sanitizeCategoryList
} from '../utils/categoryUtils';

import { useEscapeKey } from '../utils/useEscapeKey';
import { findPersonalMusicalSpaces } from '../utils/personalSpaceCleanup';
import { PersonalSpaceCleanupModal } from './admin/PersonalSpaceCleanupModal';
import { SongCleanupTab } from './admin/SongCleanupTab';

type SuperAdminSubTab = 'libraries' | 'branding' | 'navigation' | 'categories' | 'bpm';

export const SuperAdminView: React.FC = () => {
  const {
    isSuperAdmin,
    currentUser,
    currentGroup,
    groups,
    switchGroup,
    setActiveTab,
    toggleLibraryGuestMode,
    deleteGroup,
    fetchLibraryMembersForSuperAdmin,
    updateGroupMemberAccessesForSuperAdmin,
    appBranding,
    saveAppBranding,
    resetAppBranding,
    openGraphConfig,
    saveOpenGraphConfig,
    resetOpenGraphConfig,
    navigationMenuConfig,
    saveNavigationMenuConfig,
    resetNavigationMenuConfig,
    songCategoriesConfig,
    saveSongCategoriesConfig,
    resetSongCategoriesConfig,
    showNotification
  } = useApp();

  const [subTab, setSubTab] = useState<SuperAdminSubTab>('libraries');

  // --- Sub-tab 1: Libraries & Access State ---
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'guest'>('all');
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [togglingGuestGroupId, setTogglingGuestGroupId] = useState<string | null>(null);

  const [inspectGroup, setInspectGroup] = useState<Group | null>(null);
  const [inspectMembers, setInspectMembers] = useState<UserProfile[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [updatingMemberUid, setUpdatingMemberUid] = useState<string | null>(null);

  const [groupToDelete, setGroupToDelete] = useState<Group | null>(null);
  const [deleteAssociatedData, setDeleteAssociatedData] = useState(true);
  const [isDeletingGroup, setIsDeletingGroup] = useState(false);
  const [isPersonalCleanupOpen, setIsPersonalCleanupOpen] = useState(false);

  const personalMusicalSpaces = useMemo(() => findPersonalMusicalSpaces(groups), [groups]);

  // --- Sub-tab 2: Global Branding State ---
  const [draft, setDraft] = useState<AppBrandingConfig>(() => sanitizeBrandingConfig(appBranding));
  const [previewTheme, setPreviewTheme] = useState<'light' | 'dark'>('dark');
  const [logoError, setLogoError] = useState<string | null>(null);
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);
  const [isSavingBranding, setIsSavingBranding] = useState(false);
  const [isConfirmingResetAll, setIsConfirmingResetAll] = useState(false);
  const [accentHexInput, setAccentHexInput] = useState(appBranding.accentColor);
  const [surfaceHexInputs, setSurfaceHexInputs] = useState({
    lightBgColor: appBranding.lightBgColor,
    lightSurfaceColor: appBranding.lightSurfaceColor,
    darkBgColor: appBranding.darkBgColor,
    darkSurfaceColor: appBranding.darkSurfaceColor
  });
  const logoInputRef = useRef<HTMLInputElement>(null);

  // --- Sub-tab 2 (continued): Open Graph Protocol State ---
  const [ogDraft, setOgDraft] = useState<OpenGraphConfig>(() => sanitizeOpenGraphConfig(openGraphConfig));
  const [ogError, setOgError] = useState<string | null>(null);
  const [isOgCropperOpen, setIsOgCropperOpen] = useState(false);
  const [ogCropperSource, setOgCropperSource] = useState<string | null>(null);
  const ogImageInputRef = useRef<HTMLInputElement>(null);

  // --- Sub-tab 3: Menus & Navigation State ---
  const [menuDraft, setMenuDraft] = useState<NavigationMenuConfig>(() =>
    sanitizeNavigationMenuConfig(navigationMenuConfig)
  );
  const [isSavingMenu, setIsSavingMenu] = useState(false);
  const [isConfirmingResetMenu, setIsConfirmingResetMenu] = useState(false);

  // --- Sub-tab 4: Global Excluded Song Categories State ---
  const [excludedTagsDraft, setExcludedTagsDraft] = useState<string[]>(() => songCategoriesConfig.excludedTags);
  const [newExcludedTag, setNewExcludedTag] = useState('');
  const [excludedSearch, setExcludedSearch] = useState('');
  const [excludedTestInput, setExcludedTestInput] = useState('');
  const [isSavingExcluded, setIsSavingExcluded] = useState(false);
  const [isConfirmingResetExcluded, setIsConfirmingResetExcluded] = useState(false);

  const hasUnsavedExcludedChanges = useMemo(() => {
    const a = excludedTagsDraft.map(normalizeCategoryKey).sort().join('|');
    const b = songCategoriesConfig.excludedTags.map(normalizeCategoryKey).sort().join('|');
    return a !== b;
  }, [excludedTagsDraft, songCategoriesConfig.excludedTags]);

  useEffect(() => {
    if (!hasUnsavedExcludedChanges) {
      setExcludedTagsDraft(songCategoriesConfig.excludedTags);
    }
  }, [songCategoriesConfig.excludedTags]);

  const filteredExcludedTags = useMemo(() => {
    const q = normalizeCategoryKey(excludedSearch);
    const sorted = [...excludedTagsDraft].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));
    if (!q) return sorted;
    return sorted.filter(t => normalizeCategoryKey(t).includes(q));
  }, [excludedTagsDraft, excludedSearch]);

  const excludedTestReason = useMemo(
    () => (excludedTestInput.trim() ? getExcludedTagReason(excludedTestInput, excludedTagsDraft) : null),
    [excludedTestInput, excludedTagsDraft]
  );

  const handleAddExcludedTag = () => {
    const trimmed = newExcludedTag.trim().slice(0, MAX_CATEGORY_LENGTH);
    if (!trimmed) return;
    if (excludedTagsDraft.length >= MAX_EXCLUDED_CATEGORY_TAGS) return;
    const key = normalizeCategoryKey(trimmed);
    if (excludedTagsDraft.some(t => normalizeCategoryKey(t) === key)) {
      setNewExcludedTag('');
      return;
    }
    setExcludedTagsDraft(prev => sanitizeCategoryList([...prev, trimmed], MAX_EXCLUDED_CATEGORY_TAGS));
    setNewExcludedTag('');
  };

  const handleRemoveExcludedTag = (tagToRemove: string) => {
    const key = normalizeCategoryKey(tagToRemove);
    setExcludedTagsDraft(prev => prev.filter(t => normalizeCategoryKey(t) !== key));
  };

  const handleSaveExcludedTags = async () => {
    setIsSavingExcluded(true);
    try {
      await saveSongCategoriesConfig(excludedTagsDraft);
    } catch (err) {
      showNotification({
        title: "Erreur d'enregistrement",
        message: err instanceof Error ? err.message : "Impossible d'enregistrer les catégories exclues.",
        type: 'error'
      });
    } finally {
      setIsSavingExcluded(false);
    }
  };

  const handleResetExcludedTags = async () => {
    setIsSavingExcluded(true);
    try {
      await resetSongCategoriesConfig();
      setExcludedTagsDraft([...DEFAULT_EXCLUDED_CATEGORY_TAGS]);
      setIsConfirmingResetExcluded(false);
    } catch (err) {
      showNotification({
        title: 'Erreur de réinitialisation',
        message: err instanceof Error ? err.message : 'Impossible de réinitialiser les catégories exclues.',
        type: 'error'
      });
    } finally {
      setIsSavingExcluded(false);
    }
  };

  // Sync draft when remote appBranding updates (and no dirty local override)
  const hasUnsavedBrandingChanges = useMemo(() => {
    const cleanDraft = sanitizeBrandingConfig(draft);
    const cleanSaved = sanitizeBrandingConfig(appBranding);
    return (
      cleanDraft.logoMode !== cleanSaved.logoMode ||
      cleanDraft.customLogoDataUrl !== cleanSaved.customLogoDataUrl ||
      cleanDraft.accentColor !== cleanSaved.accentColor ||
      cleanDraft.lightBgColor !== cleanSaved.lightBgColor ||
      cleanDraft.lightSurfaceColor !== cleanSaved.lightSurfaceColor ||
      cleanDraft.darkBgColor !== cleanSaved.darkBgColor ||
      cleanDraft.darkSurfaceColor !== cleanSaved.darkSurfaceColor ||
      cleanDraft.fontFamily !== cleanSaved.fontFamily
    );
  }, [draft, appBranding]);

  const hasUnsavedOgChanges = useMemo(() => {
    const cleanDraft = sanitizeOpenGraphConfig(ogDraft);
    const cleanSaved = sanitizeOpenGraphConfig(openGraphConfig);
    return (
      cleanDraft.siteName !== cleanSaved.siteName ||
      cleanDraft.title !== cleanSaved.title ||
      cleanDraft.description !== cleanSaved.description ||
      cleanDraft.twitterCard !== cleanSaved.twitterCard ||
      cleanDraft.imageMode !== cleanSaved.imageMode ||
      cleanDraft.imageAspectRatio !== cleanSaved.imageAspectRatio ||
      cleanDraft.customImageDataUrl !== cleanSaved.customImageDataUrl
    );
  }, [ogDraft, openGraphConfig]);

  const hasAnyUnsavedChanges = hasUnsavedBrandingChanges || hasUnsavedOgChanges;

  useEffect(() => {
    setDraft(sanitizeBrandingConfig(appBranding));
    setAccentHexInput(appBranding.accentColor);
    setSurfaceHexInputs({
      lightBgColor: appBranding.lightBgColor,
      lightSurfaceColor: appBranding.lightSurfaceColor,
      darkBgColor: appBranding.darkBgColor,
      darkSurfaceColor: appBranding.darkSurfaceColor
    });
  }, [appBranding]);

  useEffect(() => {
    setOgDraft(sanitizeOpenGraphConfig(openGraphConfig));
  }, [openGraphConfig]);

  useEffect(() => {
    setMenuDraft(sanitizeNavigationMenuConfig(navigationMenuConfig));
  }, [navigationMenuConfig]);

  const hasUnsavedMenuChanges = useMemo(
    () => !areNavigationMenuConfigsEqual(menuDraft, navigationMenuConfig),
    [menuDraft, navigationMenuConfig]
  );

  // Preload Google Fonts in SuperAdminView Branding tab so each font option renders accurately
  useEffect(() => {
    if (subTab !== 'branding' || typeof document === 'undefined') return;
    const queries = APP_BRANDING_FONTS.map(f => f.googleFontsQuery).filter((q): q is string => Boolean(q));
    if (queries.length === 0) return;
    const linkId = 'melobook-superadmin-font-previews';
    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href = `https://fonts.googleapis.com/css2?${queries.map(q => `family=${q}`).join('&')}&display=swap`;
      document.head.appendChild(link);
    }
  }, [subTab]);

  // Keep inspectGroup synchronized with live groups snapshot
  const liveInspectGroup = useMemo(() => {
    if (!inspectGroup) return null;
    return groups.find(g => g.id === inspectGroup.id) || inspectGroup;
  }, [inspectGroup, groups]);

  useEscapeKey(Boolean(liveInspectGroup), () => setInspectGroup(null));
  useEscapeKey(Boolean(groupToDelete && !isDeletingGroup), () => setGroupToDelete(null));

  const filteredGroups = useMemo(() => {
    const term = librarySearch.trim().toLowerCase();
    return [...groups]
      .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }))
      .filter(g => {
        if (libraryFilter === 'guest' && !g.guestEnabled) return false;
        if (!term) return true;
        return (
          g.name.toLowerCase().includes(term) ||
          (g.inviteCode || '').toLowerCase().includes(term) ||
          g.id.toLowerCase().includes(term) ||
          (g.description || '').toLowerCase().includes(term)
        );
      });
  }, [groups, librarySearch, libraryFilter]);

  const stats = useMemo(() => {
    const totalLibraries = groups.length;
    const totalMemberSlots = groups.reduce((acc, g) => acc + (Array.isArray(g.members) ? g.members.length : 0), 0);
    const guestEnabledCount = groups.filter(g => Boolean(g.guestEnabled)).length;
    return { totalLibraries, totalMemberSlots, guestEnabledCount };
  }, [groups]);

  const filteredInspectMembers = useMemo(() => {
    const term = memberSearch.trim().toLowerCase();
    const list = term
      ? inspectMembers.filter(
          m =>
            formatMemberDisplayName(m, '').toLowerCase().includes(term) ||
            (m.firstName || '').toLowerCase().includes(term) ||
            (m.lastName || '').toLowerCase().includes(term) ||
            (m.displayName || '').toLowerCase().includes(term) ||
            (m.email || '').toLowerCase().includes(term) ||
            m.uid.toLowerCase().includes(term)
        )
      : inspectMembers;
    return [...list].sort(compareMembersByFirstName);
  }, [inspectMembers, memberSearch]);

  if (!isSuperAdmin) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mx-auto text-rose-600 dark:text-rose-400">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">Accès réservé à l’Admin Suprême</h1>
        <p className="text-xs text-slate-600 dark:text-gray-400">
          Cette section est exclusivement autorisée au compte administrateur principal de l’application.
        </p>
        <button
          type="button"
          onClick={() => setActiveTab('repertoire')}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
        >
          Retour au répertoire
        </button>
      </div>
    );
  }

  const handleOpenInspect = async (group: Group) => {
    setInspectGroup(group);
    setMemberSearch('');
    setIsLoadingMembers(true);
    try {
      const list = await fetchLibraryMembersForSuperAdmin(group.id);
      setInspectMembers(list);
    } catch (err) {
      showNotification({
        title: 'Erreur de chargement',
        message: err instanceof Error ? err.message : 'Impossible de charger les membres de cet espace.',
        type: 'error'
      });
    } finally {
      setIsLoadingMembers(false);
    }
  };

  const handleToggleMemberAccess = async (member: UserProfile, acc: AccessPermission) => {
    if (!liveInspectGroup) return;
    const isOwner = member.uid === liveInspectGroup.ownerId;
    if (isOwner) return;

    const currentAccesses = member.accesses || ['membre'];
    const nextAccesses = toggleAccessInList(currentAccesses, acc, false);

    setUpdatingMemberUid(member.uid);
    // Optimistic update
    setInspectMembers(prev => prev.map(m => (m.uid === member.uid ? { ...m, accesses: nextAccesses } : m)));
    try {
      await updateGroupMemberAccessesForSuperAdmin(liveInspectGroup.id, member.uid, nextAccesses);
    } catch (err) {
      setInspectMembers(prev => prev.map(m => (m.uid === member.uid ? { ...m, accesses: currentAccesses } : m)));
      showNotification({
        title: 'Erreur de mise à jour des accès',
        message: err instanceof Error ? err.message : 'Impossible de modifier les droits de ce membre.',
        type: 'error'
      });
    } finally {
      setUpdatingMemberUid(null);
    }
  };

  const handleCopyCode = (group: Group) => {
    if (!group.inviteCode) return;
    navigator.clipboard.writeText(group.inviteCode);
    setCopiedCodeId(group.id);
    setTimeout(() => setCopiedCodeId(prev => (prev === group.id ? null : prev)), 1800);
  };

  const handleToggleGuest = async (group: Group) => {
    setTogglingGuestGroupId(group.id);
    try {
      await toggleLibraryGuestMode(group.id, !group.guestEnabled);
    } catch (err) {
      showNotification({
        title: 'Erreur mode visiteur',
        message: err instanceof Error ? err.message : 'Impossible de modifier le mode visiteur.',
        type: 'error'
      });
    } finally {
      setTogglingGuestGroupId(null);
    }
  };

  const handleConfirmDeleteGroup = async () => {
    if (!groupToDelete) return;
    setIsDeletingGroup(true);
    try {
      const deletingId = groupToDelete.id;
      await deleteGroup(deletingId, { deleteAssociatedData });
      if (inspectGroup?.id === deletingId) {
        setInspectGroup(null);
        setInspectMembers([]);
      }
      setGroupToDelete(null);
    } catch (err) {
      showNotification({
        title: 'Erreur de suppression',
        message: err instanceof Error ? err.message : 'Impossible de supprimer cet espace.',
        type: 'error'
      });
    } finally {
      setIsDeletingGroup(false);
    }
  };

  // --- Branding handlers ---
  const handleLogoFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setLogoError(null);
    setIsProcessingLogo(true);
    try {
      const dataUrl = await processLogoFile(file);
      setDraft(prev => ({
        ...prev,
        logoMode: 'custom',
        customLogoDataUrl: dataUrl
      }));
    } catch (err: any) {
      setLogoError(err?.message || 'Impossible de traiter ce logo.');
    } finally {
      setIsProcessingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleResetLogo = () => {
    setLogoError(null);
    setDraft(prev => ({
      ...prev,
      logoMode: 'default',
      customLogoDataUrl: null
    }));
  };

  const handleAccentChange = (rawHex: string) => {
    setAccentHexInput(rawHex);
    const clean = rawHex.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
      setDraft(prev => ({ ...prev, accentColor: clean.toUpperCase() }));
    }
  };

  const handleSurfaceHexChange = (
    field: 'lightBgColor' | 'lightSurfaceColor' | 'darkBgColor' | 'darkSurfaceColor',
    rawHex: string
  ) => {
    setSurfaceHexInputs(prev => ({ ...prev, [field]: rawHex }));
    const clean = rawHex.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
      setDraft(prev => ({ ...prev, [field]: clean.toUpperCase() }));
    }
  };

  const handleApplySurfacePreset = (preset: (typeof SURFACE_PALETTE_PRESETS)[number]) => {
    setDraft(prev => ({
      ...prev,
      lightBgColor: preset.lightBgColor,
      lightSurfaceColor: preset.lightSurfaceColor,
      darkBgColor: preset.darkBgColor,
      darkSurfaceColor: preset.darkSurfaceColor
    }));
    setSurfaceHexInputs({
      lightBgColor: preset.lightBgColor,
      lightSurfaceColor: preset.lightSurfaceColor,
      darkBgColor: preset.darkBgColor,
      darkSurfaceColor: preset.darkSurfaceColor
    });
  };

  // --- Open Graph handlers ---
  const handleOgImageFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setOgError(null);
    try {
      const { dataUrl } = await readImageFileAsElement(file);
      setOgCropperSource(dataUrl);
      setIsOgCropperOpen(true);
    } catch (err: any) {
      setOgError(err?.message || "Impossible de charger cette image Open Graph.");
    } finally {
      if (ogImageInputRef.current) ogImageInputRef.current.value = '';
    }
  };

  const handleOpenExistingOgCropper = () => {
    setOgError(null);
    const src =
      ogDraft.imageMode === 'custom' && ogDraft.customImageDataUrl
        ? ogDraft.customImageDataUrl
        : DEFAULT_OPEN_GRAPH_IMAGE_PATH;
    setOgCropperSource(src);
    setIsOgCropperOpen(true);
  };

  const handleResetOgImage = () => {
    setOgError(null);
    setOgDraft(prev => ({
      ...prev,
      imageMode: 'default',
      customImageDataUrl: null,
      imageVersion: Date.now()
    }));
  };

  const handleResetOgFieldsToDefault = () => {
    setOgError(null);
    setOgDraft({
      ...DEFAULT_OPEN_GRAPH_CONFIG,
      imageVersion: Date.now()
    });
  };

  const handleSaveBranding = async () => {
    setIsSavingBranding(true);
    try {
      if (hasUnsavedBrandingChanges) {
        await saveAppBranding(sanitizeBrandingConfig(draft));
      }
      if (hasUnsavedOgChanges) {
        await saveOpenGraphConfig(
          sanitizeOpenGraphConfig({
            ...ogDraft,
            imageVersion: Date.now()
          })
        );
      }
    } catch (err) {
      showNotification({
        title: "Erreur d'enregistrement",
        message: err instanceof Error ? err.message : "Impossible d'enregistrer l'apparence globale.",
        type: 'error'
      });
    } finally {
      setIsSavingBranding(false);
    }
  };

  const handleDiscardBrandingChanges = () => {
    const clean = sanitizeBrandingConfig(appBranding);
    setDraft(clean);
    setAccentHexInput(clean.accentColor);
    setSurfaceHexInputs({
      lightBgColor: clean.lightBgColor,
      lightSurfaceColor: clean.lightSurfaceColor,
      darkBgColor: clean.darkBgColor,
      darkSurfaceColor: clean.darkSurfaceColor
    });
    setLogoError(null);
    setOgDraft(sanitizeOpenGraphConfig(openGraphConfig));
    setOgError(null);
  };

  const handleResetAllBranding = async () => {
    setIsSavingBranding(true);
    try {
      await Promise.all([resetAppBranding(), resetOpenGraphConfig()]);
      setIsConfirmingResetAll(false);
    } catch (err) {
      showNotification({
        title: 'Erreur de réinitialisation',
        message: err instanceof Error ? err.message : "Impossible de réinitialiser l'apparence globale.",
        type: 'error'
      });
    } finally {
      setIsSavingBranding(false);
    }
  };

  const previewFontMeta = getBrandingFontMeta(draft.fontFamily);
  const previewBg = previewTheme === 'dark' ? draft.darkBgColor : draft.lightBgColor;
  const previewSurface = previewTheme === 'dark' ? draft.darkSurfaceColor : draft.lightSurfaceColor;
  const previewBorder = previewTheme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
  const previewText = previewTheme === 'dark' ? '#F1F5F9' : '#0F172A';
  const previewMuted = previewTheme === 'dark' ? '#94A3B8' : '#64748B';
  const accentOnColor = getContrastTextColor(draft.accentColor);

  const handleSaveMenuLayout = async () => {
    setIsSavingMenu(true);
    try {
      await saveNavigationMenuConfig(sanitizeNavigationMenuConfig(menuDraft));
    } catch (err) {
      showNotification({
        title: "Erreur d'enregistrement",
        message: err instanceof Error ? err.message : "Impossible d'enregistrer l'organisation des menus.",
        type: 'error'
      });
    } finally {
      setIsSavingMenu(false);
    }
  };

  const handleDiscardMenuChanges = () => {
    setMenuDraft(sanitizeNavigationMenuConfig(navigationMenuConfig));
    setIsConfirmingResetMenu(false);
  };

  const handleResetMenuLayout = async () => {
    setIsSavingMenu(true);
    try {
      await resetNavigationMenuConfig();
      setIsConfirmingResetMenu(false);
    } catch (err) {
      showNotification({
        title: 'Erreur de réinitialisation',
        message: err instanceof Error ? err.message : "Impossible de réinitialiser l'organisation des menus.",
        type: 'error'
      });
    } finally {
      setIsSavingMenu(false);
    }
  };

  const renderMenuItemIcon = (itemId: MenuItemId) => {
    switch (itemId) {
      case 'dashboard': return <LayoutDashboard className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'repertoire': return <Music2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'setlists': return <ListMusic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'planning': return <CalendarCheck2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'presentation': return <Tv className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'library_switcher': return <FolderOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'members': return <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'groups': return <Library className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'superadmin': return <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />;
      case 'metronome': return <MetronomeIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'piano': return <Piano className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'tuner': return <Gauge className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'settings': return <Sliders className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />;
      case 'roadmap': return <RoadmapIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'changelog': return <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
      case 'install_pwa': return <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
    }
  };

  const renderDesktopItemIcon = (itemId: DesktopNavItemId) => renderMenuItemIcon(itemId);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-6 pb-14 text-slate-900 dark:text-[#E0E0E0] space-y-6">
      {/* Header + Segmented Navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#222224]">
        <div className="min-w-0">
          <p className="text-xs text-slate-600 dark:text-gray-400 truncate">
            Supervision globale de tous les espaces et identité visuelle de l’application · {currentUser?.email}
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-[#EDF1F5] dark:bg-[#141417] border border-slate-200 dark:border-[#242428] self-start md:self-auto shrink-0 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSubTab('libraries')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'libraries'
                ? 'bg-white dark:bg-[#1E1E24] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#2E2E36]'
                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Espaces &amp; Accès</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('branding')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'branding'
                ? 'bg-white dark:bg-[#1E1E24] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#2E2E36]'
                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Palette className="w-3.5 h-3.5 text-amber-500" />
            <span>Apparence &amp; Identité</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('navigation')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'navigation'
                ? 'bg-white dark:bg-[#1E1E24] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#2E2E36]'
                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ListOrdered className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Menus &amp; Navigation</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('categories')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'categories'
                ? 'bg-white dark:bg-[#1E1E24] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#2E2E36]'
                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Tag className="w-3.5 h-3.5 text-rose-500" />
            <span>Catégories exclues</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bpm')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              subTab === 'bpm'
                ? 'bg-white dark:bg-[#1E1E24] text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-[#2E2E36]'
                : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Gauge className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span>Nettoyage chants</span>
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: LIBRARIES & ACCESS ==================== */}
      {subTab === 'libraries' && (
        <div className="space-y-5">
          {/* Unboxed KPI Strip */}
          <div className="grid grid-cols-3 gap-4 sm:gap-6 px-1">
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-gray-400">Espaces</div>
              <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {stats.totalLibraries}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-gray-400">Inscriptions membres</div>
              <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {stats.totalMemberSlots}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-gray-400">Mode visiteur actif</div>
              <div className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {stats.guestEnabledCount}
              </div>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                placeholder="Rechercher par nom, code d’invitation ou ID..."
                className="w-full bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#242428] focus:border-blue-500 rounded-lg pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />
              {librarySearch && (
                <button
                  type="button"
                  onClick={() => setLibrarySearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  aria-label="Effacer la recherche"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex items-center p-0.5 rounded-lg bg-[#EDF1F5] dark:bg-[#141417] border border-slate-200 dark:border-[#242428]">
                <button
                  type="button"
                  onClick={() => setLibraryFilter('all')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                    libraryFilter === 'all'
                      ? 'bg-white dark:bg-[#1E1E24] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-gray-400'
                  }`}
                >
                  Toutes ({groups.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLibraryFilter('guest')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                    libraryFilter === 'guest'
                      ? 'bg-white dark:bg-[#1E1E24] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-gray-400'
                  }`}
                >
                  Visiteur actif ({stats.guestEnabledCount})
                </button>
              </div>

              {personalMusicalSpaces.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsPersonalCleanupOpen(true)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Nettoyer « Mon espace musical » ({personalMusicalSpaces.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Libraries Table Surface */}
          <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl overflow-hidden">
            {filteredGroups.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-2">
                <Layers className="w-7 h-7 text-slate-400 mx-auto" />
                <div className="text-sm font-semibold text-slate-800 dark:text-gray-200">
                  Aucun espace correspondant
                </div>
                <p className="text-xs text-slate-500 dark:text-gray-400">
                  {librarySearch || libraryFilter !== 'all'
                    ? 'Modifiez ou réinitialisez vos filtres pour voir tous les espaces.'
                    : 'Aucun espace n’est encore enregistré.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#222224] bg-slate-50/70 dark:bg-[#151518] text-[11px] font-semibold text-slate-500 dark:text-gray-400">
                      <th className="py-2.5 px-4">Espace</th>
                      <th className="py-2.5 px-3">Code d’invitation</th>
                      <th className="py-2.5 px-3 text-right">Membres</th>
                      <th className="py-2.5 px-3">Mode visiteur</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1F1F23]">
                    {filteredGroups.map(g => {
                      const isActive = currentGroup?.id === g.id;
                      const memberCount = Array.isArray(g.members) ? g.members.length : 0;
                      const isTogglingGuest = togglingGuestGroupId === g.id;
                      return (
                        <tr
                          key={g.id}
                          className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-[#16161A] ${
                            isActive ? 'bg-blue-50/40 dark:bg-blue-950/15' : ''
                          }`}
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[230px]">
                                {g.name}
                              </span>
                              {isActive && (
                                <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                                  Active
                                </span>
                              )}
                            </div>
                            {g.description && (
                              <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate max-w-[280px] mt-0.5">
                                {g.description}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            {g.inviteCode ? (
                              <button
                                type="button"
                                onClick={() => handleCopyCode(g)}
                                className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                                title="Copier le code d’invitation"
                              >
                                <span>{g.inviteCode}</span>
                                {copiedCodeId === g.id ? (
                                  <Check className="w-3 h-3 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3 h-3 opacity-60" />
                                )}
                              </button>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>

                          <td className="py-3 px-3 text-right font-semibold tabular-nums text-slate-700 dark:text-gray-300">
                            {memberCount}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={Boolean(g.guestEnabled)}
                              disabled={isTogglingGuest}
                              onClick={() => handleToggleGuest(g)}
                              className="inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                              <span
                                className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                                  g.guestEnabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-[#2E2E36]'
                                }`}
                              >
                                <span
                                  className={`inline-block h-3 w-3 rounded-full bg-white transition-transform ${
                                    g.guestEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                                  }`}
                                />
                              </span>
                              <span className="text-[11px] text-slate-600 dark:text-gray-400">
                                {isTogglingGuest ? '...' : g.guestEnabled ? 'Activé' : 'Désactivé'}
                              </span>
                            </button>
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  switchGroup(g.id);
                                  setActiveTab('repertoire');
                                }}
                                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2A2A32] hover:border-blue-500/50 text-slate-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                title="Ouvrir cet espace dans le répertoire"
                              >
                                <FolderOpen className="w-3 h-3" />
                                <span>Ouvrir</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenInspect(g)}
                                className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Users className="w-3 h-3" />
                                <span>Gérer les accès</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setGroupToDelete(g)}
                                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                title="Supprimer cet espace"
                                aria-label={`Supprimer ${g.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: GLOBAL APPEARANCE & BRANDING ==================== */}
      {subTab === 'branding' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left column: Controls */}
          <div className="lg:col-span-7 space-y-5">
            {/* 1. App Logo */}
            <section className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Logo de l’application</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                    PNG, JPG, WebP ou SVG (redimensionné automatiquement à 256×256 max). Appliqué sur la barre, l’écran de connexion et l’icône du navigateur.
                  </p>
                </div>
                {draft.logoMode === 'custom' && (
                  <button
                    type="button"
                    onClick={handleResetLogo}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A2A32] hover:bg-slate-100 dark:hover:bg-[#1B1B20] text-[11px] font-semibold text-slate-700 dark:text-gray-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Réinitialiser</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                <div className="flex items-center gap-3 shrink-0">
                  <div className="w-16 h-16 rounded-xl bg-[#F4F6F9] border border-slate-200 flex items-center justify-center p-2" title="Aperçu sur fond clair">
                    <MelobookLogo
                      className="w-11 h-11"
                      overrideLogoUrl={draft.logoMode === 'custom' ? draft.customLogoDataUrl : null}
                      forceDefault={draft.logoMode === 'default'}
                    />
                  </div>
                  <div className="w-16 h-16 rounded-xl bg-[#0A0A0B] border border-[#242428] flex items-center justify-center p-2" title="Aperçu sur fond sombre">
                    <MelobookLogo
                      className="w-11 h-11"
                      overrideLogoUrl={draft.logoMode === 'custom' ? draft.customLogoDataUrl : null}
                      forceDefault={draft.logoMode === 'default'}
                    />
                  </div>
                </div>

                <div className="flex-1">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={(e) => handleLogoFileSelected(e.target.files?.[0])}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isProcessingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="w-full px-4 py-3 rounded-lg border border-dashed border-slate-300 dark:border-[#303038] hover:border-blue-500 bg-slate-50/70 dark:bg-[#151519] text-xs font-semibold text-slate-700 dark:text-gray-200 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isProcessingLogo ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                        <span>Optimisation en cours...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span>Importer un logo personnalisé (SVG / PNG / WebP / JPG)</span>
                      </>
                    )}
                  </button>
                  {logoError && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1.5">{logoError}</p>
                  )}
                </div>
              </div>
            </section>

            {/* 2. Open Graph & Social Sharing */}
            <section className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Share2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Protocole Open Graph &amp; Partage social</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                    Métadonnées et vignette affichées lors du partage du lien sur WhatsApp, Discord, Slack, iMessage ou X.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetOgFieldsToDefault}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A2A32] hover:bg-slate-100 dark:hover:bg-[#1B1B20] text-[11px] font-semibold text-slate-700 dark:text-gray-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Réinitialiser</span>
                </button>
              </div>

              {/* Site Name + Twitter Card Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="og-site-name-input"
                      className="text-xs font-semibold text-slate-700 dark:text-gray-300"
                    >
                      Nom du site (og:site_name)
                    </label>
                    <span className="text-[10px] text-slate-500 dark:text-gray-400 tabular-nums">
                      {ogDraft.siteName.length}/80
                    </span>
                  </div>
                  <input
                    id="og-site-name-input"
                    type="text"
                    maxLength={80}
                    value={ogDraft.siteName}
                    onChange={(e) => setOgDraft(prev => ({ ...prev, siteName: e.target.value }))}
                    placeholder="Melobook"
                    className="w-full bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E36] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-gray-300">
                    Format de carte (twitter:card)
                  </label>
                  <AppSelect
                    value={ogDraft.twitterCard}
                    onChange={(val) =>
                      setOgDraft(prev => ({
                        ...prev,
                        twitterCard: val as OpenGraphTwitterCard
                      }))
                    }
                    size="md"
                    ariaLabel="Format de carte Twitter"
                    options={[
                      { value: 'summary_large_image', label: 'Grande image (summary_large_image)' },
                      { value: 'summary', label: 'Carte compacte (summary)' }
                    ]}
                  />
                </div>
              </div>

              {/* OG Title */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="og-title-input"
                    className="text-xs font-semibold text-slate-700 dark:text-gray-300"
                  >
                    Titre Open Graph (og:title)
                  </label>
                  <span className="text-[10px] text-slate-500 dark:text-gray-400 tabular-nums">
                    {ogDraft.title.length}/120 · recommandé 30–60
                  </span>
                </div>
                <input
                  id="og-title-input"
                  type="text"
                  maxLength={120}
                  value={ogDraft.title}
                  onChange={(e) => setOgDraft(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="Melobook — Répertoire & Projection"
                  className="w-full bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E36] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* OG Description */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="og-description-input"
                    className="text-xs font-semibold text-slate-700 dark:text-gray-300"
                  >
                    Description Open Graph (og:description)
                  </label>
                  <span className="text-[10px] text-slate-500 dark:text-gray-400 tabular-nums">
                    {ogDraft.description.length}/300 · recommandé 120–160
                  </span>
                </div>
                <textarea
                  id="og-description-input"
                  rows={2}
                  maxLength={300}
                  value={ogDraft.description}
                  onChange={(e) => setOgDraft(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Description affichée dans l’aperçu du lien..."
                  className="w-full bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E36] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 resize-y"
                />
              </div>

              {/* OG Image + Cropper Controls */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-gray-300">
                    Image Open Graph (og:image)
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-gray-400 tabular-nums">
                    {ogDraft.imageMode === 'custom'
                      ? `${OPEN_GRAPH_ASPECT_PRESETS[ogDraft.imageAspectRatio].label}`
                      : 'Vignette par défaut (512×512)'}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
                  <div
                    className="w-full sm:w-44 rounded-lg overflow-hidden border border-slate-200 dark:border-[#2A2A32] bg-[#0A0A0B] shrink-0 flex items-center justify-center"
                    style={{
                      aspectRatio:
                        ogDraft.imageMode === 'custom' && ogDraft.imageAspectRatio === '1:1'
                          ? '1 / 1'
                          : '1.91 / 1',
                      maxHeight: '112px'
                    }}
                  >
                    <img
                      src={
                        ogDraft.imageMode === 'custom' && ogDraft.customImageDataUrl
                          ? ogDraft.customImageDataUrl
                          : DEFAULT_OPEN_GRAPH_IMAGE_PATH
                      }
                      alt="Vignette Open Graph actuelle"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 space-y-2">
                    <input
                      ref={ogImageInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
                      onChange={(e) => handleOgImageFileSelected(e.target.files?.[0])}
                      className="hidden"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => ogImageInputRef.current?.click()}
                        className="px-3 py-2 rounded-lg border border-dashed border-slate-300 dark:border-[#303038] hover:border-blue-500 bg-slate-50/70 dark:bg-[#151519] text-xs font-semibold text-slate-700 dark:text-gray-200 inline-flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Importer une image</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleOpenExistingOgCropper}
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A2A32] bg-white dark:bg-[#18181D] hover:border-blue-500/50 text-xs font-semibold text-slate-700 dark:text-gray-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Crop className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Recadrer / Cadrer</span>
                      </button>

                      {ogDraft.imageMode === 'custom' && (
                        <button
                          type="button"
                          onClick={handleResetOgImage}
                          className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#2A2A32] hover:border-rose-500/40 bg-white dark:bg-[#18181D] text-xs font-semibold text-slate-600 dark:text-gray-300 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Image par défaut</span>
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-gray-400">
                      L’import ouvre directement l’éditeur de cadrage (zoom, déplacement, format 1200×630 ou 800×800 et fond).
                    </p>
                  </div>
                </div>

                {ogError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400">{ogError}</p>
                )}
              </div>
            </section>

            {/* 2. Accent Color */}
            <section className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 sm:p-5 space-y-3.5">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Couleur d’accentuation principale</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                  Couleur appliquée aux boutons principaux, indicateurs actifs, liens et sélections dans toute l’application.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_PRESETS.map(preset => {
                  const selected = draft.accentColor.toUpperCase() === preset.hex.toUpperCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => handleAccentChange(preset.hex)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'border-slate-900 dark:border-white bg-slate-100 dark:bg-[#1C1C22] text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-[#282830] text-slate-700 dark:text-gray-300 hover:bg-slate-50 dark:hover:bg-[#18181D]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: preset.hex }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-gray-300">
                  <span>Personnalisée :</span>
                  <input
                    type="color"
                    value={normalizeHexColor(draft.accentColor, DEFAULT_APP_BRANDING.accentColor)}
                    onChange={(e) => handleAccentChange(e.target.value)}
                    className="w-8 h-8 rounded cursor-pointer border border-slate-300 dark:border-[#333] bg-transparent p-0"
                  />
                </label>
                <input
                  type="text"
                  value={accentHexInput}
                  onChange={(e) => handleAccentChange(e.target.value)}
                  maxLength={7}
                  spellCheck={false}
                  placeholder="#2563EB"
                  className="w-28 font-mono text-xs bg-slate-50 dark:bg-[#16161A] border border-slate-300 dark:border-[#2E2E36] rounded-lg px-2.5 py-1.5 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
                <span
                  className="text-[11px] font-semibold px-2.5 py-1 rounded-md"
                  style={{ backgroundColor: draft.accentColor, color: accentOnColor }}
                >
                  Contraste bouton
                </span>
              </div>
            </section>

            {/* 3. Background & Surface Palette */}
            <section className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 sm:p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Palette className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Palette Fond &amp; Surfaces (Clair / Sombre)</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                  Personnalisez le fond général et la couleur des panneaux pour les thèmes clair et sombre.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {SURFACE_PALETTE_PRESETS.map(preset => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleApplySurfacePreset(preset)}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#282830] hover:bg-slate-50 dark:hover:bg-[#18181D] text-[11px] font-semibold text-slate-700 dark:text-gray-300 cursor-pointer"
                  >
                    <span className="inline-flex items-center -space-x-1">
                      <span className="w-3 h-3 rounded-full border border-black/15" style={{ backgroundColor: preset.lightBgColor }} />
                      <span className="w-3 h-3 rounded-full border border-white/20" style={{ backgroundColor: preset.darkBgColor }} />
                    </span>
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {([
                  { key: 'lightBgColor', label: 'Fond général (Clair)' },
                  { key: 'lightSurfaceColor', label: 'Surfaces / Cartes (Clair)' },
                  { key: 'darkBgColor', label: 'Fond général (Sombre)' },
                  { key: 'darkSurfaceColor', label: 'Surfaces / Cartes (Sombre)' }
                ] as const).map(item => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-[#242428] bg-slate-50/50 dark:bg-[#151519]"
                  >
                    <span className="text-[11px] font-medium text-slate-700 dark:text-gray-300 truncate">
                      {item.label}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="color"
                        value={draft[item.key]}
                        onChange={(e) => handleSurfaceHexChange(item.key, e.target.value)}
                        className="w-6 h-6 rounded cursor-pointer border border-slate-300 dark:border-[#333] bg-transparent p-0"
                      />
                      <input
                        type="text"
                        value={surfaceHexInputs[item.key]}
                        onChange={(e) => handleSurfaceHexChange(item.key, e.target.value)}
                        maxLength={7}
                        spellCheck={false}
                        className="w-20 font-mono text-[11px] bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#2E2E36] rounded px-1.5 py-1 text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 4. Global Font Family */}
            <section className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 sm:p-5 space-y-3.5">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Type className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Police globale de l’interface</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                  Typographie appliquée à l’ensemble de la navigation, des fiches et du répertoire.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {APP_BRANDING_FONTS.map(font => {
                  const selected = draft.fontFamily === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() => setDraft(prev => ({ ...prev, fontFamily: font.id }))}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20'
                          : 'border-slate-200 dark:border-[#242428] hover:bg-slate-50 dark:hover:bg-[#16161B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-sm font-bold text-slate-900 dark:text-white"
                          style={{ fontFamily: font.cssFamily }}
                        >
                          {font.label}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-gray-400 shrink-0">
                          {font.category}
                        </span>
                      </div>
                      <div
                        className="text-[11px] text-slate-600 dark:text-gray-400 mt-1 truncate"
                        style={{ fontFamily: font.cssFamily }}
                      >
                        Abc 123 · Chants &amp; Louange
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Save / Discard / Reset Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224]">
              <div className="flex items-center gap-2">
                {!isConfirmingResetAll ? (
                  <button
                    type="button"
                    onClick={() => setIsConfirmingResetAll(true)}
                    disabled={isSavingBranding}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A2A32] hover:border-rose-500/40 text-xs font-semibold text-slate-600 dark:text-gray-300 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Valeurs par défaut</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isSavingBranding}
                      onClick={handleResetAllBranding}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirmer la réinitialisation
                    </button>
                    <button
                      type="button"
                      disabled={isSavingBranding}
                      onClick={() => setIsConfirmingResetAll(false)}
                      className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-[#1E1E24] text-xs font-semibold text-slate-700 dark:text-gray-300 cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {hasAnyUnsavedChanges && (
                  <button
                    type="button"
                    disabled={isSavingBranding}
                    onClick={handleDiscardBrandingChanges}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A2A32] text-xs font-semibold text-slate-700 dark:text-gray-300 hover:bg-slate-100 dark:hover:bg-[#1A1A20] cursor-pointer"
                  >
                    Annuler
                  </button>
                )}
                <button
                  type="button"
                  disabled={isSavingBranding || !hasAnyUnsavedChanges}
                  onClick={handleSaveBranding}
                  className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  {isSavingBranding ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Application...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>Enregistrer pour toute l’app</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right column: Live Preview */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-3">
            <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Aperçu en direct
                </span>
                <div className="inline-flex items-center p-0.5 rounded-lg bg-[#EDF1F5] dark:bg-[#18181D] border border-slate-200 dark:border-[#282830]">
                  <button
                    type="button"
                    onClick={() => setPreviewTheme('light')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      previewTheme === 'light'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 dark:text-gray-400'
                    }`}
                  >
                    <Sun className="w-3 h-3" />
                    <span>Clair</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTheme('dark')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      previewTheme === 'dark'
                        ? 'bg-[#22222A] text-white shadow-xs'
                        : 'text-slate-500 dark:text-gray-400'
                    }`}
                  >
                    <Moon className="w-3 h-3" />
                    <span>Sombre</span>
                  </button>
                </div>
              </div>

              {/* Preview Viewport Canvas */}
              <div
                className="rounded-xl overflow-hidden border transition-colors"
                style={{
                  backgroundColor: previewBg,
                  borderColor: previewBorder,
                  color: previewText,
                  fontFamily: previewFontMeta.cssFamily
                }}
              >
                {/* Simulated Top Bar */}
                <div
                  className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
                  style={{ backgroundColor: previewSurface, borderColor: previewBorder }}
                >
                  <div className="flex items-center gap-2">
                    <MelobookLogo
                      className="w-7 h-7"
                      overrideLogoUrl={draft.logoMode === 'custom' ? draft.customLogoDataUrl : null}
                      forceDefault={draft.logoMode === 'default'}
                    />
                    <span className="text-xs font-bold tracking-tight">Melobook</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                    <span className="px-2 py-1 rounded" style={{ color: draft.accentColor }}>
                      Répertoire
                    </span>
                    <span className="px-2 py-1 rounded" style={{ color: previewMuted }}>
                      Planning
                    </span>
                  </div>
                </div>

                {/* Simulated Content */}
                <div className="p-4 space-y-3">
                  <div
                    className="rounded-lg border p-3.5 space-y-2"
                    style={{ backgroundColor: previewSurface, borderColor: previewBorder }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold">Louange du Dimanche</div>
                        <div className="text-[11px] mt-0.5" style={{ color: previewMuted }}>
                          Police : {previewFontMeta.label} · 12 chants
                        </div>
                      </div>
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded"
                        style={{ backgroundColor: draft.accentColor, color: accentOnColor }}
                      >
                        Ouvrir
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px]" style={{ color: previewMuted }}>
                      Accent : <span className="font-mono font-semibold" style={{ color: draft.accentColor }}>{draft.accentColor}</span>
                    </span>
                    <span className="text-[11px]" style={{ color: previewMuted }}>
                      {hasAnyUnsavedChanges ? 'Modifications non enregistrées' : 'Synchronisé en temps réel'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Social Share Card (Open Graph) Live Preview */}
            <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Aperçu Partage social</span>
                </span>
                <span className="text-[10px] text-slate-500 dark:text-gray-400">
                  {ogDraft.twitterCard === 'summary_large_image' ? 'Grande carte' : 'Carte compacte'}
                </span>
              </div>

              {ogDraft.twitterCard === 'summary_large_image' ? (
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-[#282830] bg-slate-50 dark:bg-[#16161B]">
                  <div
                    className="w-full bg-[#0A0A0B] overflow-hidden border-b border-slate-200 dark:border-[#282830]"
                    style={{ aspectRatio: '1.91 / 1' }}
                  >
                    <img
                      src={
                        ogDraft.imageMode === 'custom' && ogDraft.customImageDataUrl
                          ? ogDraft.customImageDataUrl
                          : DEFAULT_OPEN_GRAPH_IMAGE_PATH
                      }
                      alt={ogDraft.title || 'Aperçu Open Graph'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-3 space-y-1">
                    <div className="text-[10px] font-medium text-slate-500 dark:text-gray-400 truncate">
                      {ogDraft.siteName.trim() || 'Melobook'} · {typeof window !== 'undefined' ? window.location.host : 'melobook.app'}
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                      {ogDraft.title.trim() || 'Melobook'}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-gray-400 line-clamp-2 leading-snug">
                      {ogDraft.description.trim() || DEFAULT_OPEN_GRAPH_CONFIG.description}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-[#282830] bg-slate-50 dark:bg-[#16161B] flex items-stretch">
                  <div className="w-24 shrink-0 bg-[#0A0A0B] border-r border-slate-200 dark:border-[#282830]">
                    <img
                      src={
                        ogDraft.imageMode === 'custom' && ogDraft.customImageDataUrl
                          ? ogDraft.customImageDataUrl
                          : DEFAULT_OPEN_GRAPH_IMAGE_PATH
                      }
                      alt={ogDraft.title || 'Aperçu Open Graph'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-3 min-w-0 flex-1 space-y-1">
                    <div className="text-[10px] font-medium text-slate-500 dark:text-gray-400 truncate">
                      {ogDraft.siteName.trim() || 'Melobook'}
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                      {ogDraft.title.trim() || 'Melobook'}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-gray-400 line-clamp-2 leading-snug">
                      {ogDraft.description.trim() || DEFAULT_OPEN_GRAPH_CONFIG.description}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: GLOBAL MENUS & NAVIGATION ==================== */}
      {subTab === 'navigation' && (
        <div className="space-y-5">
          {/* Save / Reset Action Bar */}
          <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ListOrdered className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Organisation globale des menus</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                Définissez l’ordre des groupes, déplacez les entrées et ordonnez la barre desktop pour tous les utilisateurs. « Navigation » reste toujours en premier.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {isConfirmingResetMenu ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isSavingMenu}
                    onClick={handleResetMenuLayout}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Confirmer la réinitialisation
                  </button>
                  <button
                    type="button"
                    disabled={isSavingMenu}
                    onClick={() => setIsConfirmingResetMenu(false)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] text-xs font-semibold text-slate-700 dark:text-gray-200 cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isSavingMenu}
                  onClick={() => setIsConfirmingResetMenu(true)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] text-xs font-semibold text-slate-700 dark:text-gray-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Par défaut</span>
                </button>
              )}

              {hasUnsavedMenuChanges && (
                <button
                  type="button"
                  disabled={isSavingMenu}
                  onClick={handleDiscardMenuChanges}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] text-xs font-semibold text-slate-700 dark:text-gray-200 transition-colors cursor-pointer"
                >
                  Annuler
                </button>
              )}

              <button
                type="button"
                disabled={!hasUnsavedMenuChanges || isSavingMenu}
                onClick={handleSaveMenuLayout}
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
              >
                {isSavingMenu ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Enregistrer globalement</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left column: Group & Item Editor + Desktop Bar Order */}
            <div className="lg:col-span-7 space-y-5">
              {/* Groups & Dropdown Items */}
              <div className="space-y-4">
                {menuDraft.groups.map((group, groupIdx) => {
                  const isNavigationGroup = group.id === 'navigation';
                  const canMoveGroupUp = !isNavigationGroup && groupIdx > 1;
                  const canMoveGroupDown = !isNavigationGroup && groupIdx < menuDraft.groups.length - 1;
                  const groupSelectOptions = menuDraft.groups.map(g => ({
                    value: g.id,
                    label: g.label.trim() || DEFAULT_NAVIGATION_MENU_CONFIG.groups.find(d => d.id === g.id)?.label || g.id
                  }));

                  return (
                    <section
                      key={group.id}
                      className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl overflow-hidden"
                    >
                      {/* Group Header */}
                      <div className="px-4 py-3 bg-slate-50/80 dark:bg-[#151518] border-b border-slate-200 dark:border-[#222224] flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400 shrink-0">
                            0{groupIdx + 1}
                          </span>
                          <input
                            type="text"
                            maxLength={40}
                            value={group.label}
                            aria-label={`Nom du groupe ${group.label}`}
                            onChange={(e) =>
                              setMenuDraft(prev => renameGroupInConfig(prev, group.id, e.target.value))
                            }
                            className="min-w-0 flex-1 max-w-[220px] bg-white dark:bg-[#111112] border border-slate-300 dark:border-[#2E2E36] focus:border-blue-500 rounded-md px-2.5 py-1 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                          />
                          {isNavigationGroup && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                              <Lock className="w-3 h-3" />
                              <span>Toujours en premier</span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[11px] text-slate-500 dark:text-gray-400 tabular-nums mr-1">
                            {group.items.length} élément{group.items.length > 1 ? 's' : ''}
                          </span>
                          <button
                            type="button"
                            disabled={!canMoveGroupUp}
                            onClick={() => setMenuDraft(prev => moveGroupInConfig(prev, group.id, -1))}
                            className="p-1.5 rounded-md border border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] text-slate-700 dark:text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            title="Monter ce groupe"
                            aria-label={`Monter le groupe ${group.label}`}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!canMoveGroupDown}
                            onClick={() => setMenuDraft(prev => moveGroupInConfig(prev, group.id, 1))}
                            className="p-1.5 rounded-md border border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] text-slate-700 dark:text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            title="Descendre ce groupe"
                            aria-label={`Descendre le groupe ${group.label}`}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Group Items */}
                      {group.items.length === 0 ? (
                        <div className="px-4 py-5 text-center text-xs text-slate-500 dark:text-gray-400">
                          Aucun élément dans ce groupe. Utilisez le sélecteur d’un autre élément pour le déplacer ici.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-200 dark:divide-[#1F1F24]">
                          {group.items.map((itemId, itemIdx) => {
                            const meta = MENU_ITEM_CATALOG[itemId];
                            return (
                              <div
                                key={itemId}
                                className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/70 dark:hover:bg-[#151519] transition-colors"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {renderMenuItemIcon(itemId)}
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                      {meta.label}
                                    </div>
                                    <div className="text-[10px] text-slate-500 dark:text-gray-400 truncate">
                                      Accès · {meta.scopeLabel}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <div className="w-40">
                                    <AppSelect
                                      size="xs"
                                      ariaLabel={`Groupe de ${meta.label}`}
                                      value={group.id}
                                      onChange={(nextGroupId) =>
                                        setMenuDraft(prev =>
                                          moveItemToGroup(prev, itemId, nextGroupId as MenuGroupId)
                                        )
                                      }
                                      options={groupSelectOptions}
                                    />
                                  </div>

                                  <button
                                    type="button"
                                    disabled={itemIdx === 0}
                                    onClick={() =>
                                      setMenuDraft(prev => moveItemWithinGroup(prev, group.id, itemId, -1))
                                    }
                                    className="p-1.5 rounded-md border border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] text-slate-700 dark:text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                    title="Monter dans le groupe"
                                    aria-label={`Monter ${meta.label}`}
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={itemIdx === group.items.length - 1}
                                    onClick={() =>
                                      setMenuDraft(prev => moveItemWithinGroup(prev, group.id, itemId, 1))
                                    }
                                    className="p-1.5 rounded-md border border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] text-slate-700 dark:text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                                    title="Descendre dans le groupe"
                                    aria-label={`Descendre ${meta.label}`}
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>

              {/* Desktop Top Navigation Bar Order */}
              <section className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-slate-50/80 dark:bg-[#151518] border-b border-slate-200 dark:border-[#222224]">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    Barre de navigation desktop (en-tête)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                    Ordre horizontal des onglets principaux affichés sur tablette et ordinateur.
                  </p>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-[#1F1F24]">
                  {menuDraft.desktopNavOrder.map((tabId, idx) => {
                    const meta = DESKTOP_NAV_CATALOG[tabId];
                    return (
                      <div
                        key={tabId}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-[#151519] transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-gray-400 w-5">
                            0{idx + 1}
                          </span>
                          {renderDesktopItemIcon(tabId)}
                          <div className="min-w-0">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate block">
                              {meta.label}
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-gray-400 truncate block">
                              {meta.scopeLabel}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => setMenuDraft(prev => moveDesktopNavItem(prev, tabId, -1))}
                            className="p-1.5 rounded-md border border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] text-slate-700 dark:text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            title="Déplacer à gauche"
                            aria-label={`Déplacer ${meta.label} vers la gauche`}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === menuDraft.desktopNavOrder.length - 1}
                            onClick={() => setMenuDraft(prev => moveDesktopNavItem(prev, tabId, 1))}
                            className="p-1.5 rounded-md border border-slate-300 dark:border-[#333] bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] text-slate-700 dark:text-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            title="Déplacer à droite"
                            aria-label={`Déplacer ${meta.label} vers la droite`}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Right column: Live Preview */}
            <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
              <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Aperçu en direct</span>
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-gray-400">
                    {hasUnsavedMenuChanges ? 'Modifications non enregistrées' : 'Synchronisé'}
                  </span>
                </div>

                {/* Desktop Bar Preview */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">
                    Barre desktop
                  </div>
                  <div className="p-1 rounded-lg bg-[#F4F6F9] dark:bg-[#0A0A0B] border border-slate-200 dark:border-[#222224] flex items-center gap-1 overflow-x-auto scrollbar-none">
                    {menuDraft.desktopNavOrder.map((tabId, idx) => {
                      const meta = DESKTOP_NAV_CATALOG[tabId];
                      return (
                        <div
                          key={tabId}
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 border ${
                            idx === 0
                              ? 'bg-[#EDF1F5] dark:bg-[#1C1C1E] border-slate-300 dark:border-[#333] text-slate-900 dark:text-white shadow-2xs'
                              : 'border-transparent text-slate-600 dark:text-gray-400'
                          }`}
                        >
                          {renderDesktopItemIcon(tabId)}
                          <span>{meta.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Hamburger Dropdown Preview */}
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">
                    Menu principal
                  </div>
                  <div className="w-full max-w-[270px] mx-auto bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl shadow-lg py-1.5 divide-y divide-slate-200 dark:divide-[#222224] text-xs">
                    {menuDraft.groups.map((group) => (
                      <div key={group.id} className="py-1.5 px-1.5 space-y-0.5">
                        <div className="px-2 pt-0.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400 truncate">
                          {group.label.trim() || DEFAULT_NAVIGATION_MENU_CONFIG.groups.find(d => d.id === group.id)?.label}
                        </div>
                        {group.items.length === 0 ? (
                          <div className="px-2 py-1 text-[11px] text-slate-400 dark:text-gray-500">
                            Vide
                          </div>
                        ) : (
                          group.items.map((itemId) => (
                            <div
                              key={itemId}
                              className="px-2.5 py-1.5 rounded-lg border border-transparent flex items-center gap-2 text-slate-700 dark:text-gray-200"
                            >
                              {renderMenuItemIcon(itemId)}
                              <span className="truncate">{MENU_ITEM_CATALOG[itemId].label}</span>
                            </div>
                          ))
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: EXCLUDED SONG CATEGORIES ==================== */}
      {subTab === 'categories' && (
        <div className="space-y-5">
          {/* Header actions */}
          <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Tag className="w-4 h-4 text-rose-500 shrink-0" />
                <span>Catégories de chants exclues</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
                Supprimées automatiquement lors des imports et proposées au nettoyage dans tous les espaces.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {isConfirmingResetExcluded ? (
                <div className="flex items-center gap-1.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/50 rounded-lg px-2 py-1">
                  <span className="text-[11px] font-medium text-amber-800 dark:text-amber-200">Réinitialiser ?</span>
                  <button
                    type="button"
                    disabled={isSavingExcluded}
                    onClick={handleResetExcludedTags}
                    className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 border border-amber-700/40 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Oui
                  </button>
                  <button
                    type="button"
                    disabled={isSavingExcluded}
                    onClick={() => setIsConfirmingResetExcluded(false)}
                    className="px-2 py-1 rounded bg-white dark:bg-[#1E1E24] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-200 text-[11px] font-medium cursor-pointer"
                  >
                    Non
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isSavingExcluded}
                  onClick={() => setIsConfirmingResetExcluded(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#26262C] border border-slate-300 dark:border-[#333] text-slate-700 dark:text-gray-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Par défaut</span>
                </button>
              )}
              <button
                type="button"
                disabled={!hasUnsavedExcludedChanges || isSavingExcluded}
                onClick={handleSaveExcludedTags}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed border border-blue-500/40 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                {isSavingExcluded ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Enregistrer</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left column: Manage list */}
            <div className="lg:col-span-8 space-y-4">
              {/* Auto version rule info */}
              <div className="bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 rounded-xl p-3.5 flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 dark:text-gray-300 space-y-1">
                  <div className="font-semibold text-blue-900 dark:text-blue-200">
                    Règle automatique de versions (toujours active)
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Toutes les étiquettes de type <span className="font-mono px-1 py-0.5 rounded bg-white dark:bg-[#141418] border border-blue-200 dark:border-blue-800/50">v1</span>,{' '}
                    <span className="font-mono px-1 py-0.5 rounded bg-white dark:bg-[#141418] border border-blue-200 dark:border-blue-800/50">v2</span>,{' '}
                    <span className="font-mono px-1 py-0.5 rounded bg-white dark:bg-[#141418] border border-blue-200 dark:border-blue-800/50">v3</span>,{' '}
                    <span className="font-mono px-1 py-0.5 rounded bg-white dark:bg-[#141418] border border-blue-200 dark:border-blue-800/50">ver 2</span> ou{' '}
                    <span className="font-mono px-1 py-0.5 rounded bg-white dark:bg-[#141418] border border-blue-200 dark:border-blue-800/50">version 2</span> sont filtrées automatiquement, sans correspondance partielle sur les mots légitimes.
                  </p>
                </div>
              </div>

              {/* Add + list panel */}
              <section className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-[#222224] bg-slate-50/70 dark:bg-[#151518] space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Tag className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        maxLength={MAX_CATEGORY_LENGTH}
                        value={newExcludedTag}
                        onChange={(e) => setNewExcludedTag(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddExcludedTag();
                          }
                        }}
                        placeholder="Ex: guitare, chords, tablature, cifras..."
                        className="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!newExcludedTag.trim() || excludedTagsDraft.length >= MAX_EXCLUDED_CATEGORY_TAGS}
                      onClick={handleAddExcludedTag}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 disabled:cursor-not-allowed border border-rose-500/40 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Exclure</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-500 dark:text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={excludedSearch}
                        onChange={(e) => setExcludedSearch(e.target.value)}
                        placeholder="Filtrer la liste..."
                        className="w-full bg-white dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#2E2E36] rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-gray-200 placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-gray-400 tabular-nums whitespace-nowrap">
                      {excludedTagsDraft.length} / {MAX_EXCLUDED_CATEGORY_TAGS}
                    </span>
                  </div>
                </div>

                <div className="p-4">
                  {filteredExcludedTags.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500 dark:text-gray-400">
                      Aucune catégorie exclue ne correspond à la recherche.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {filteredExcludedTags.map(tag => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-lg bg-slate-100 dark:bg-[#1A1A1F] border border-slate-300 dark:border-[#2E2E36] text-xs font-medium text-slate-800 dark:text-gray-200"
                        >
                          <span>{tag}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveExcludedTag(tag)}
                            aria-label={`Retirer ${tag} de la liste d'exclusion`}
                            className="p-0.5 rounded bg-white dark:bg-[#25252C] hover:bg-rose-100 dark:hover:bg-rose-950/50 border border-slate-300 dark:border-[#3A3A44] text-slate-500 hover:text-rose-600 dark:text-gray-400 dark:hover:text-rose-400 transition-colors cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Right column: Live filter tester */}
            <div className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
              <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Tester une étiquette</span>
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-gray-400">
                    {hasUnsavedExcludedChanges ? 'Non enregistré' : 'Synchronisé'}
                  </span>
                </div>
                <input
                  type="text"
                  value={excludedTestInput}
                  onChange={(e) => setExcludedTestInput(e.target.value)}
                  placeholder="Ex: v4, Guitare, Louange..."
                  className="w-full bg-[#EDF1F5] dark:bg-[#1C1C1E] border border-slate-300 dark:border-[#333] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500"
                />
                {excludedTestInput.trim() ? (
                  excludedTestReason ? (
                    <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800/50 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        <strong>Exclue</strong> ({excludedTestReason === 'version' ? 'motif de version auto' : 'liste globale'})
                      </span>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800/50 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span><strong>Autorisée</strong> et conservée à l&apos;import</span>
                    </div>
                  )
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-gray-400">
                    La comparaison est insensible à la casse et aux accents.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: SONG CLEANUP (100 BPM / 04:00 / INCOMPLETE) ==================== */}
      {subTab === 'bpm' && <SongCleanupTab />}

      {/* ==================== MODAL: LIBRARY MEMBER ACCESS INSPECTOR ==================== */}
      {liveInspectGroup && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Accès membres ${liveInspectGroup.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setInspectGroup(null);
              setInspectMembers([]);
            }
          }}
        >
          <div className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#24242A] rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#222226] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  Accès membres · {liveInspectGroup.name}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                  Code : <span className="font-mono font-semibold">{liveInspectGroup.inviteCode}</span> · {(liveInspectGroup.members || []).length} membre(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setInspectGroup(null);
                  setInspectMembers([]);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E1E24] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-slate-200 dark:border-[#222226] bg-slate-50/70 dark:bg-[#151519]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Filtrer les membres par nom ou email..."
                  className="w-full bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#2A2A32] rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-[#1F1F24]">
              {isLoadingMembers ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                  <span>Chargement des membres...</span>
                </div>
              ) : filteredInspectMembers.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-gray-400">
                  Aucun membre trouvé dans cet espace.
                </div>
              ) : (
                filteredInspectMembers.map(member => {
                  const isOwner = member.uid === liveInspectGroup.ownerId;
                  const accesses = member.accesses || ['membre'];
                  const isBusy = updatingMemberUid === member.uid;
                  return (
                    <div key={member.uid} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar
                          displayName={formatMemberDisplayName(member, 'Membre')}
                          sizeClass="w-8 h-8 text-xs"
                          iconClass="w-4 h-4"
                          fallbackClassName="bg-slate-100 dark:bg-[#1C1C22] border border-slate-200 dark:border-[#2C2C34] text-slate-800 dark:text-white"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {formatMemberDisplayName(member, 'Membre')}
                            </span>
                            {isOwner && (
                              <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                                Propriétaire
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                            {member.email || formatAccessSummary(accesses)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 flex-wrap shrink-0">
                        {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500 mr-1" />}
                        {ACCESS_ORDER.map(acc => {
                          const enabled = isOwner || accesses.includes(acc);
                          const def = ACCESS_DEFINITIONS[acc];
                          return (
                            <button
                              key={acc}
                              type="button"
                              disabled={isOwner || isBusy}
                              onClick={() => handleToggleMemberAccess(member, acc)}
                              className={`px-2 py-1 rounded-md border text-[10px] font-semibold transition-colors ${
                                enabled
                                  ? 'bg-blue-600 border-blue-600 text-white'
                                  : 'bg-slate-50 dark:bg-[#16161B] border-slate-200 dark:border-[#2A2A32] text-slate-600 dark:text-gray-400 hover:border-blue-500/40'
                              } ${isOwner ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'}`}
                            >
                              {def.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: DELETE LIBRARY CONFIRMATION ==================== */}
      {groupToDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Supprimer l’espace ${groupToDelete.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeletingGroup) {
              setGroupToDelete(null);
            }
          }}
        >
          <div className="bg-white dark:bg-[#141418] border border-slate-200 dark:border-[#2E2E38] rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Supprimer l’espace ?
                </h3>
                <p className="text-xs text-slate-600 dark:text-gray-400 mt-0.5 truncate">
                  « <strong className="text-slate-900 dark:text-white">{groupToDelete.name}</strong> »
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-700 dark:text-gray-300 leading-relaxed">
              Cette action est irréversible. Les membres perdront l’accès à cet espace ({groupToDelete.inviteCode}).
            </p>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-gray-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={deleteAssociatedData}
                onChange={(e) => setDeleteAssociatedData(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 accent-rose-600 cursor-pointer"
              />
              <span>Supprimer également les chants et setlists associés</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#24242A]">
              <button
                type="button"
                disabled={isDeletingGroup}
                onClick={() => setGroupToDelete(null)}
                className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-[#1E1E24] text-xs font-semibold text-slate-700 dark:text-gray-300 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isDeletingGroup}
                onClick={handleConfirmDeleteGroup}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeletingGroup ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Supprimer définitivement</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <PersonalSpaceCleanupModal
        isOpen={isPersonalCleanupOpen}
        onClose={() => setIsPersonalCleanupOpen(false)}
        targetGroups={personalMusicalSpaces}
        allGroups={groups}
        currentGroupId={currentGroup?.id || null}
        switchGroup={switchGroup}
        deleteGroup={deleteGroup}
        onCompleted={({ deleted, skipped, failed }) => {
          showNotification({
            title: failed > 0 ? 'Nettoyage partiel' : 'Nettoyage terminé',
            message: `${deleted} supprimé(s), ${skipped} ignoré(s)${failed > 0 ? `, ${failed} erreur(s)` : ''}.`,
            type: failed > 0 ? 'error' : 'success'
          });
        }}
      />

      <OpenGraphCropperModal
        isOpen={isOgCropperOpen}
        initialImageSrc={ogCropperSource}
        initialAspectRatio={ogDraft.imageAspectRatio}
        defaultBgColor={draft.darkBgColor}
        onClose={() => setIsOgCropperOpen(false)}
        onApply={({ dataUrl, aspectRatio }) => {
          setOgDraft(prev => ({
            ...prev,
            imageMode: 'custom',
            imageAspectRatio: aspectRatio,
            customImageDataUrl: dataUrl,
            imageVersion: Date.now()
          }));
          setIsOgCropperOpen(false);
        }}
      />
    </div>
  );
};
