import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { UserProfile, Group, Song, Setlist, SetlistHistoryRecord, StageSettings, DisplaySettings, SongTypographySettings, SectionColors, SectionBorders, SongCardMetadataSettings, SongMetadataVisibility, UserRole, AccessPermission, SyncStatus, CustomPad, PlanningTeam, PlanningTeamMember, PlanningLocation, PlanningAvailability, PlanningAssignment, MemberGroup, AvailabilityRequest, ChangelogEntry, MemberNotificationItem, MemberNotificationPreferences, PianoNoteDisplayMode, RoadmapItem } from '../types';
import { subscribeChangelogEntries } from '../services/changelogService';
import { fetchRecentRoadmapItems } from '../services/roadmapService';
import { buildMemberNotifications } from '../utils/dashboardUtils';
import { applySlotResponses, getTodayIsoDate } from '../utils/planningUtils';
import { requestLeaveEditor } from '../utils/editorLeaveGuard';
import { pushTabHistory, resolvePreviousTab } from '../utils/edgeSwipeUtils';
import {
  AssignmentChangeNotice,
  DEFAULT_NOTIFICATION_PREFERENCES,
  diffUpcomingAssignmentChanges,
  getNativeNotificationPermission,
  loadAssignmentChanges,
  loadAssignmentSnapshots,
  loadDeliveredNativeIds,
  loadLocalNotificationPrefs,
  pickNativeNotificationsToDispatch,
  requestNativeNotificationPermission,
  sanitizeNotificationPreferences,
  saveAssignmentChanges,
  saveAssignmentSnapshots,
  saveDeliveredNativeIds,
  saveLocalNotificationPrefs,
  showNativeNotification
} from '../utils/notificationUtils';
import { splitLegacyVocalRolesAndTessitura } from '../utils/vocalRangeUtils';
import { isMainAppAdmin } from '../utils/roadmapUtils';
import { sanitizePhoneInput } from '../utils/memberPhoneUtils';
import { sanitizePlanningTeamMembers } from '../utils/planningUtils';
import { detectSetlistKeyChanges, getPersonalKeysCacheKey, getPianoNoteDisplayCacheKey, getSeenSetlistKeyVersionsCacheKey, normalizePersonalKeyValue, sanitizePersonalKeys, sanitizePianoNoteDisplay, sanitizeSeenSetlistKeyVersions } from '../utils/personalMusicSettings';
import { computeLegacyGroupToTeamMigrations, computePlanningTeamMembershipUpdates } from '../utils/memberGroupsUtils';
import { formatMemberDisplayName, splitMemberNameParts } from '../utils/memberNameUtils';
import { ALL_ACCESSES, accessesToLegacyRole, isRegieOnlyAccesses, normalizeAccessList, normalizeJoinableAccessList, resolveMemberAccesses } from '../utils/accessUtils';
import { DEFAULT_DISPLAY_SETTINGS, DEFAULT_SONG_METADATA_VISIBILITY } from '../utils/displayDefaults';
import { auth, db, storage, storageRef, uploadBytes, getDownloadURL, collection, doc, getDoc, getDocs, limit, orderBy, setDoc, updateDoc, deleteDoc, query, where, onSnapshot, signOut, serverTimestamp, arrayUnion, deleteField, OperationType, logFirestoreError } from '../firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { detectSongLanguage } from '../utils/languageUtils';
import { registerServiceWorker, checkForAppUpdateDetailed, refreshAppCachePreservingOfflineData, formatBuildInfo, canAutoReloadForBuild, markAutoReloadForBuild, isDevEnvironmentHost, detectPWAEnvironment, cacheSongInWorker, cacheSetlistInWorker, cacheAllDataInWorker, getAllCachedSongs, getAllCachedSetlists, clearAllLocalCaches, getOfflineStorageStats } from '../utils/pwaCache';
import { saveCustomPadToIndexedDB, getAllCustomPadsFromIndexedDB, deleteCustomPadFromIndexedDB } from '../utils/indexedDB';
import { safeStorageGet, safeStorageRemove, safeStorageSet, safeStorageSetJson } from '../utils/safeStorage';
import {
  clearCachedSessionGroups,
  loadCachedSessionGroups,
  loadCachedUserProfile,
  requestPersistentStorage,
  resolveGroupsAfterFetch,
  saveCachedSessionGroups,
  saveLastSignedInEmail
} from '../utils/authPersistence';
import { padAudio } from '../utils/padAudio';
import { NotificationProvider, useNotificationActions } from './NotificationContext';
import { AppContextType, DEFAULT_STAGE_SETTINGS, EMPTY_NOTIFICATIONS, SYNC_SOFT_CAPS, generateInviteCode, getFirestoreReadErrorMessage, getFirestoreWriteErrorMessage, getPersonalCaposCacheKey, loadLibraryLocalCache, sanitizePersonalCapos, stripUndefined } from './appContextShared';
import { useAppConfigs } from './useAppConfigs';
import { useLibraryCategories } from './useLibraryCategories';
import { useSongAndSetlistActions } from './useSongAndSetlistActions';
import { usePlanningActions } from './usePlanningActions';
import { useGroupAndMemberActions } from './useGroupAndMemberActions';
import { registerRemoteMergeApplier } from '../utils/localSyncBridge';

const AppContext = createContext<AppContextType | null>(null);

const AppProviderInner: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Navigation & Selection
  const [activeTab, setActiveTabState] = useState<'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin'>(() => {
    if (typeof window !== 'undefined') {
      const saved = safeStorageGet('songbook_active_tab');
      if (saved && ['dashboard', 'repertoire', 'setlists', 'planning', 'members', 'stage', 'groups', 'editor', 'settings', 'tuner', 'presentation', 'roadmap', 'changelog', 'superadmin'].includes(saved)) {
        return saved as any;
      }
    }
    return 'repertoire';
  });
  const wasSignedOutRef = useRef<boolean>(false);

  // Auth & Guest state - par défaut le visiteur arrive sur la page de connexion
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [isGuest, setIsGuest] = useState<boolean>(false);
  const [needsLibraryOnboarding, setNeedsLibraryOnboarding] = useState<boolean>(false);
  const [needsMemberProfileOnboarding, setNeedsMemberProfileOnboarding] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const isSuperAdmin = useMemo(() => {
    if (isGuest) return false;
    return isMainAppAdmin(currentUser?.email || firebaseUser?.email);
  }, [isGuest, currentUser?.email, firebaseUser?.email]);
  const signupInProgressRef = useRef<boolean>(false);
  const setSignupInProgress = useCallback((inProgress: boolean) => {
    signupInProgressRef.current = inProgress;
  }, []);

  const permissionsRef = useRef({
    isSuperAdmin: false,
    isRegieOnly: false,
    canAccessRepertoire: true,
    canAccessPlanning: true,
    canAccessMembers: true,
    canAccessStage: true,
    canAccessProjection: true,
    canAccessGroupsView: true,
    canManageSongs: false,
    canManageSetlists: false,
    canAccessSettings: true
  });

  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  type TabId = AppContextType['activeTab'];
  const [tabHistory, setTabHistory] = useState<TabId[]>(() => [activeTab]);
  const tabHistoryRef = useRef<TabId[]>(tabHistory);
  tabHistoryRef.current = tabHistory;
  const pendingHistoryPopRef = useRef<{ tab: TabId; nextHistory: TabId[] } | null>(null);

  useEffect(() => {
    const pendingPop = pendingHistoryPopRef.current;
    if (pendingPop && pendingPop.tab === activeTab) {
      pendingHistoryPopRef.current = null;
      setTabHistory(pendingPop.nextHistory);
      return;
    }
    setTabHistory((prev) => pushTabHistory(prev, activeTab));
  }, [activeTab]);

  const resolveAccessibleTab = useCallback((tab: TabId): TabId => {
    const p = permissionsRef.current;
    const defaultHome: TabId = p.isSuperAdmin
      ? 'dashboard'
      : p.isRegieOnly
        ? 'presentation'
        : (p.canAccessRepertoire ? 'repertoire' : (p.canAccessPlanning ? 'planning' : 'presentation'));

    if (tab === 'superadmin') return p.isSuperAdmin ? 'superadmin' : defaultHome;
    if (tab === 'dashboard') return !isGuest ? 'dashboard' : defaultHome;
    if (tab === 'roadmap') return 'roadmap';
    if (tab === 'changelog') return 'changelog';
    if (isGuest) {
      if (tab === 'editor' || tab === 'groups' || tab === 'settings' || tab === 'members') {
        return 'repertoire';
      }
      return tab;
    }
    if (p.isRegieOnly) {
      return tab === 'planning' ? 'planning' : (tab === 'members' ? 'members' : 'presentation');
    }
    if (tab === 'repertoire' && !p.canAccessRepertoire) return defaultHome;
    if (tab === 'setlists' && !p.canAccessRepertoire) return defaultHome;
    if (tab === 'planning' && !p.canAccessPlanning) return defaultHome;
    if (tab === 'members' && !p.canAccessMembers) return defaultHome;
    if (tab === 'stage' && !p.canAccessStage) return defaultHome;
    if (tab === 'editor' && !p.canManageSongs) return defaultHome;
    if (tab === 'groups' && !p.canAccessGroupsView) return defaultHome;
    if (tab === 'settings' && !p.canAccessSettings) return defaultHome;
    if (tab === 'presentation' && !p.canAccessProjection) return defaultHome;
    return tab;
  }, [isGuest]);

  const applyResolvedTab = useCallback((resolvedTab: TabId, nextHistory?: TabId[]) => {
    const applyTab = () => {
      if (resolvedTab !== 'planning' && resolvedTab !== 'setlists' && resolvedTab !== 'editor') {
        setIsLiveSetlistOpen(false);
        setIsLiveAddSongModalOpen(false);
        setEditorReturnTarget(null);
      }
      // Stage pop only once editor leave guard (if active) has confirmed navigation.
      if (nextHistory) {
        pendingHistoryPopRef.current = { tab: resolvedTab, nextHistory };
      }
      setActiveTabState(resolvedTab);
      if (!isGuest && typeof window !== 'undefined') {
        safeStorageSet('songbook_active_tab', resolvedTab);
      }
    };

    if (activeTabRef.current === 'editor' && resolvedTab !== 'editor') {
      requestLeaveEditor(applyTab);
      return;
    }
    applyTab();
  }, [isGuest]);

  const setActiveTab = useCallback((tab: TabId) => {
    applyResolvedTab(resolveAccessibleTab(tab));
  }, [applyResolvedTab, resolveAccessibleTab]);

  const goBackTab = useCallback((): boolean => {
    const target = resolvePreviousTab(
      tabHistoryRef.current,
      activeTabRef.current,
      (candidate) => resolveAccessibleTab(candidate) === candidate
    );
    if (!target) return false;
    applyResolvedTab(target.tab, target.nextHistory);
    return true;
  }, [applyResolvedTab, resolveAccessibleTab]);

  useEffect(() => {
    if (isGuest && (activeTab === 'dashboard' || activeTab === 'editor' || activeTab === 'groups' || activeTab === 'settings' || activeTab === 'superadmin')) {
      setActiveTabState('repertoire');
    }
  }, [isGuest, activeTab]);

  const [editorSubTab, setEditorSubTab] = useState<'data' | 'chords'>('chords');
  const appBuildInfo = useMemo(() => formatBuildInfo(), []);
  const [isUpdateAvailable, setIsUpdateAvailable] = useState(false);
  const [isUpdateDismissed, setIsUpdateDismissed] = useState(false);
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const isApplyingUpdateRef = useRef(false);
  const applyAppUpdate = useCallback(async () => {
    if (isApplyingUpdateRef.current) return;
    isApplyingUpdateRef.current = true;
    setIsApplyingUpdate(true);
    await refreshAppCachePreservingOfflineData();
  }, []);
  const dismissUpdateBanner = useCallback(() => {
    setIsUpdateDismissed(true);
  }, []);
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [selectedSetlist, setSelectedSetlist] = useState<Setlist | null>(null);
  const pendingDeepLinkRef = useRef<{ inviteCode?: string; setlistId?: string; songId?: string } | null>((() => {
    if (typeof window === 'undefined') return null;
    try {
      const params = new URLSearchParams(window.location.search);
      const hashParams = window.location.hash ? new URLSearchParams(window.location.hash.replace(/^#/, '')) : null;
      const inviteCode = (
        params.get('inviteCode') ||
        params.get('joinCode') ||
        params.get('invite') ||
        params.get('code') ||
        hashParams?.get('inviteCode') ||
        hashParams?.get('joinCode') ||
        hashParams?.get('invite') ||
        hashParams?.get('code') ||
        ''
      ).trim().toUpperCase();
      const setlistId = (params.get('setlistId') || hashParams?.get('setlistId') || '').trim();
      const songId = (params.get('songId') || params.get('song') || hashParams?.get('songId') || hashParams?.get('song') || '').trim();
      if (!inviteCode && !setlistId && !songId) return null;
      return {
        ...(inviteCode ? { inviteCode } : {}),
        ...(setlistId ? { setlistId } : {}),
        ...(songId ? { songId } : {}),
      };
    } catch {
      return null;
    }
  })());
  const [activeSetlistIndex, setActiveSetlistIndex] = useState<number>(0);
  const [isLiveSetlistOpen, setIsLiveSetlistOpen] = useState<boolean>(false);
  const [isLiveAddSongModalOpen, setIsLiveAddSongModalOpen] = useState<boolean>(false);
  const [liveSetlistOriginTab, setLiveSetlistOriginTab] = useState<'planning' | 'setlists'>('planning');
  useEffect(() => {
    if (activeTab === 'planning' || activeTab === 'setlists') {
      setLiveSetlistOriginTab(activeTab);
    }
  }, [activeTab]);
  const isPresentationWindow =
    typeof window !== 'undefined' &&
    (window.location.search.includes('mode=presentation') || window.location.hash === '#presentation');
  const isProtectedLiveMode =
    activeTab === 'stage' ||
    activeTab === 'presentation' ||
    isLiveSetlistOpen ||
    isPresentationWindow;
  const isProtectedLiveModeRef = useRef(isProtectedLiveMode);
  isProtectedLiveModeRef.current = isProtectedLiveMode;
  const [editorReturnTarget, setEditorReturnTarget] = useState<'stage' | 'setlistLive' | 'repertoire' | null>(null);

  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isPianoOpen, setIsPianoOpen] = useState(false);
  const [isMetronomeOpen, setIsMetronomeOpen] = useState(false);
  const [isTunerOpen, setIsTunerOpen] = useState(false);

  // Snackbar notifications isolated in NotificationContext (avoids global AppContext re-renders)
  const { showNotification, dismissNotification } = useNotificationActions();

  // Helper to read deleted item IDs so sample items are not restored if explicitly deleted by user
  const getDeletedSongIds = (): Set<string> => {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = safeStorageGet('songbook_deleted_song_ids');
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  };

  const getDeletedSetlistIds = (): Set<string> => {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = safeStorageGet('songbook_deleted_setlist_ids');
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  };

  const getDeletedHistoryIds = (): Set<string> => {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = safeStorageGet('songbook_deleted_history_ids');
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  };

  // Registre des bibliothèques de l'utilisateur connecté
  const [allGroups, setAllGroups] = useState<Group[]>([]);

  const [guestJoinedGroupIds, setGuestJoinedGroupIds] = useState<string[]>([]);

  const recordGuestJoinedGroup = useCallback((groupId: string) => {
    setGuestJoinedGroupIds(prev => (prev.includes(groupId) ? prev : [...prev, groupId]));
  }, []);

  // Règle d'isolation stricte : chaque bibliothèque est totalement privée aux utilisateurs qui en sont membres ou propriétaires.
  const isMemberOfLibrary = useCallback((group: Group, user: UserProfile | null): boolean => {
    if (!user || !user.uid) {
      return false;
    }
    const uid = user.uid;
    if (group.ownerId === uid) {
      return true;
    }
    if (Array.isArray(group.members) && group.members.includes(uid)) {
      return true;
    }
    return false;
  }, []);

  const [currentGroup, setCurrentGroup] = useState<Group | null>(null);

  // Liste des bibliothèques visibles par l'utilisateur connecté (ou invité actif)
  const groups = useMemo(() => {
    if (isGuest) {
      return currentGroup && currentGroup.guestEnabled ? [currentGroup] : [];
    }
    if (isSuperAdmin) {
      return allGroups;
    }
    return allGroups.filter(g => isMemberOfLibrary(g, currentUser));
  }, [isGuest, isSuperAdmin, currentGroup, allGroups, currentUser, isMemberOfLibrary]);

  // Si la bibliothèque active ne fait pas partie des bibliothèques autorisées, basculer automatiquement
  useEffect(() => {
    if (isGuest) return;
    if (groups.length > 0) {
      const isCurrentAuthorized = currentGroup && groups.some(g => g.id === currentGroup.id);
      if (!isCurrentAuthorized) {
        const preferredId = currentUser?.currentGroupId;
        const fallbackGroup = (preferredId && groups.find(g => g.id === preferredId)) || groups[0];
        setCurrentGroup(fallbackGroup);
        if (typeof window !== 'undefined') {
          safeStorageSet('songbook_current_group_id', fallbackGroup.id);
        }
      }
    }
  }, [isGuest, groups, currentGroup?.id, currentUser?.currentGroupId]);

  const [songs, setSongs] = useState<Song[]>([]);
  const [setlists, setSetlists] = useState<Setlist[]>([]);
  const [librarySyncError, setLibrarySyncError] = useState<string | null>(null);
  const [setlistHistory, setSetlistHistory] = useState<SetlistHistoryRecord[]>([]);
  const [customPads, setCustomPads] = useState<CustomPad[]>([]);
  const [planningTeams, setPlanningTeams] = useState<PlanningTeam[]>([]);
  const [planningLocations, setPlanningLocations] = useState<PlanningLocation[]>([]);
  const [planningAvailabilities, setPlanningAvailabilities] = useState<PlanningAvailability[]>([]);
  const [planningAssignments, setPlanningAssignments] = useState<PlanningAssignment[]>([]);
  const [availabilityRequests, setAvailabilityRequests] = useState<AvailabilityRequest[]>([]);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [hasNotificationStateDoc, setHasNotificationStateDoc] = useState<boolean>(false);
  const [dashboardChangelogEntries, setDashboardChangelogEntries] = useState<ChangelogEntry[]>([]);
  const [recentRoadmapItems, setRecentRoadmapItems] = useState<RoadmapItem[]>([]);
  const [notificationPreferences, setNotificationPreferences] = useState<MemberNotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [nativeNotificationPermission, setNativeNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNativeNotificationPermission()
  );
  const [notificationNowMs, setNotificationNowMs] = useState<number>(() => Date.now());
  const [assignmentChanges, setAssignmentChanges] = useState<AssignmentChangeNotice[]>([]);
  const [requestedSettingsSection, setRequestedSettingsSection] = useState<string | null>(null);
  const deliveredNativeIdsRef = useRef<string[]>([]);
  const hasSeededNativeIdsRef = useRef<boolean>(false);
  const lastRoadmapFetchAtRef = useRef<number>(0);
  // Legacy member_groups kept strictly internal for automatic migration -> planning_teams
  const [memberGroups, setMemberGroups] = useState<MemberGroup[]>([]);
  const [planningTeamsSyncedGroupId, setPlanningTeamsSyncedGroupId] = useState<string | null>(null);
  const [memberGroupsSyncedGroupId, setMemberGroupsSyncedGroupId] = useState<string | null>(null);
  const [selectedPlanningTargetId, setSelectedPlanningTargetId] = useState<string | null>(null);

  const songsRef = useRef<Song[]>(songs);
  const setlistsRef = useRef<Setlist[]>(setlists);
  const selectedSetlistRef = useRef<Setlist | null>(selectedSetlist);
  const songsServerReadyGroupRef = useRef<string | null>(null);
  const setlistsServerReadyGroupRef = useRef<string | null>(null);
  const hasSetlistsBaselineGroupRef = useRef<string | null>(null);
  const cleanedOrphansGroupRef = useRef<string | null>(null);
  const migratingMemberGroupsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    songsRef.current = songs;
  }, [songs]);

  useEffect(() => {
    setlistsRef.current = setlists;
  }, [setlists]);

  useEffect(() => {
    selectedSetlistRef.current = selectedSetlist;
  }, [selectedSetlist]);

  useEffect(() => {
    registerRemoteMergeApplier(({ upsertedSongs, deletedSongIds, upsertedSetlists, deletedSetlistIds }) => {
      if (upsertedSongs.length > 0 || deletedSongIds.length > 0) {
        const delSongSet = new Set(deletedSongIds);
        const upsertSongMap = new Map(upsertedSongs.map((s) => [s.id, s]));
        const nextSongs = [
          ...upsertedSongs.filter((s) => !songsRef.current.some((cur) => cur.id === s.id)),
          ...songsRef.current
            .filter((cur) => !delSongSet.has(cur.id))
            .map((cur) => upsertSongMap.get(cur.id) || cur)
        ];
        songsRef.current = nextSongs;
        setSongs(nextSongs);
        setSelectedSong((prev) => {
          if (!prev) return prev;
          if (delSongSet.has(prev.id)) return nextSongs[0] || null;
          return upsertSongMap.get(prev.id) || prev;
        });
      }
      if (upsertedSetlists.length > 0 || deletedSetlistIds.length > 0) {
        const delSetlistSet = new Set(deletedSetlistIds);
        const upsertSetlistMap = new Map(upsertedSetlists.map((st) => [st.id, st]));
        const nextSetlists = [
          ...upsertedSetlists.filter((st) => !setlistsRef.current.some((cur) => cur.id === st.id)),
          ...setlistsRef.current
            .filter((cur) => !delSetlistSet.has(cur.id))
            .map((cur) => upsertSetlistMap.get(cur.id) || cur)
        ];
        setlistsRef.current = nextSetlists;
        setSetlists(nextSetlists);
        setSelectedSetlist((prev) => {
          if (!prev) return prev;
          if (delSetlistSet.has(prev.id)) return null;
          return upsertSetlistMap.get(prev.id) || prev;
        });
      }
    });
    return () => registerRemoteMergeApplier(null);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && currentGroup?.id && !isGuest) {
      try {
        safeStorageSet(`songbook_cached_custom_pads_${currentGroup.id}`, JSON.stringify(customPads));
      } catch (e) {}
    }
  }, [customPads, currentGroup?.id, isGuest]);

  // Initial hydration from IndexedDB for custom audio pads of current library
  useEffect(() => {
    if (!currentGroup?.id || isGuest) return;
    getAllCustomPadsFromIndexedDB(currentGroup.id).then(stored => {
      if (stored && stored.length > 0) {
        setCustomPads(prev => {
          const padMap = new Map<string, CustomPad>();
          stored.forEach(p => padMap.set(p.id, p));
          prev.forEach(p => padMap.set(p.id, p));
          return Array.from(padMap.values());
        });
      }
    }).catch(() => {});
  }, [currentGroup?.id]);

  // Stage view custom settings
  const [stageSettings, setStageSettings] = useState<StageSettings>(() => {
    const saved = safeStorageGet('songbook_stage_settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_STAGE_SETTINGS,
          ...parsed,
          theme: parsed.theme === 'light' ? 'light' : 'dark',
          reduceMotion: parsed.reduceMotion === true,
          keepScreenAwake: parsed.keepScreenAwake !== false,
          showChordDiagrams: parsed.showChordDiagrams === true,
          chordDiagramInstrument: parsed.chordDiagramInstrument === 'piano' ? 'piano' : 'guitar',
          chordDiagramPosition: parsed.chordDiagramPosition === 'bottom' ? 'bottom' : 'top',
          chordDiagramLayout: parsed.chordDiagramLayout === 'grid' ? 'grid' : 'carousel'
        };
      } catch (e) {}
    }
    return DEFAULT_STAGE_SETTINGS;
  });

  // Per-account personal capos (defaults to 0) & personal keys
  const [personalCapos, setPersonalCapos] = useState<Record<string, number>>({});
  const personalCaposRef = useRef<Record<string, number>>({});
  useEffect(() => {
    personalCaposRef.current = personalCapos;
  }, [personalCapos]);

  const [personalKeys, setPersonalKeys] = useState<Record<string, string>>({});
  const personalKeysRef = useRef<Record<string, string>>({});
  useEffect(() => {
    personalKeysRef.current = personalKeys;
  }, [personalKeys]);

  const [pianoNoteDisplay, setPianoNoteDisplayState] = useState<PianoNoteDisplayMode>('latin');
  const pianoNoteDisplayRef = useRef<PianoNoteDisplayMode>('latin');
  useEffect(() => {
    pianoNoteDisplayRef.current = pianoNoteDisplay;
  }, [pianoNoteDisplay]);
  const personalSettingSeqRef = useRef<{ capo: Record<string, number>; key: Record<string, number>; piano: number }>({
    capo: {},
    key: {},
    piano: 0
  });

  const seenKeyVersionsRef = useRef<Record<string, number>>({});

  const persistSeenKeyVersions = useCallback((nextSeen: Record<string, number>, uidOverride?: string | null) => {
    seenKeyVersionsRef.current = nextSeen;
    if (typeof window !== 'undefined') {
      try {
        const uid = !isGuest ? (uidOverride ?? currentUser?.uid ?? auth.currentUser?.uid) : null;
        const seenCacheKey = getSeenSetlistKeyVersionsCacheKey(uid, isGuest, currentGroup?.id);
        safeStorageSet(seenCacheKey, JSON.stringify(nextSeen));
      } catch {}
    }
  }, [isGuest, currentUser?.uid, currentGroup?.id]);

  const recordSeenKeyVersion = useCallback((storageKey: string, timestamp: number) => {
    if (!storageKey) return;
    const prevTs = seenKeyVersionsRef.current[storageKey] || 0;
    const nextTs = Math.max(prevTs, Math.trunc(timestamp));
    if (nextTs === prevTs) return;
    persistSeenKeyVersions({ ...seenKeyVersionsRef.current, [storageKey]: nextTs });
  }, [persistSeenKeyVersions]);

  useEffect(() => {
    const uid = !isGuest ? currentUser?.uid : null;
    if (!uid && !isGuest) {
      personalCaposRef.current = {};
      setPersonalCapos({});
      personalKeysRef.current = {};
      setPersonalKeys({});
      pianoNoteDisplayRef.current = 'latin';
      setPianoNoteDisplayState('latin');
      seenKeyVersionsRef.current = {};
      return;
    }

    const cacheKey = getPersonalCaposCacheKey(uid, isGuest, currentGroup?.id);
    const keysCacheKey = getPersonalKeysCacheKey(uid, isGuest, currentGroup?.id);
    const pianoDisplayCacheKey = getPianoNoteDisplayCacheKey(uid, isGuest, currentGroup?.id);
    const seenCacheKey = getSeenSetlistKeyVersionsCacheKey(uid, isGuest, currentGroup?.id);
    if (typeof window !== 'undefined') {
      try {
        const cachedRaw = safeStorageGet(cacheKey);
        const initial = cachedRaw
          ? sanitizePersonalCapos(JSON.parse(cachedRaw))
          : sanitizePersonalCapos(currentUser?.personalCapos);
        personalCaposRef.current = initial;
        setPersonalCapos(initial);
      } catch {
        const fallback = sanitizePersonalCapos(currentUser?.personalCapos);
        personalCaposRef.current = fallback;
        setPersonalCapos(fallback);
      }

      try {
        const cachedKeysRaw = safeStorageGet(keysCacheKey);
        const legacyKeysRaw = !cachedKeysRaw ? safeStorageGet('melobook_personal_keys') : null;
        const initialKeys = cachedKeysRaw
          ? sanitizePersonalKeys(JSON.parse(cachedKeysRaw))
          : (currentUser?.personalKeys && Object.keys(currentUser.personalKeys).length > 0)
            ? sanitizePersonalKeys(currentUser.personalKeys)
            : legacyKeysRaw
              ? sanitizePersonalKeys(JSON.parse(legacyKeysRaw))
              : {};
        personalKeysRef.current = initialKeys;
        setPersonalKeys(initialKeys);
      } catch {
        const fallbackKeys = sanitizePersonalKeys(currentUser?.personalKeys);
        personalKeysRef.current = fallbackKeys;
        setPersonalKeys(fallbackKeys);
      }

      try {
        const cachedSeenRaw = safeStorageGet(seenCacheKey);
        seenKeyVersionsRef.current = cachedSeenRaw
          ? sanitizeSeenSetlistKeyVersions(JSON.parse(cachedSeenRaw))
          : {};
      } catch {
        seenKeyVersionsRef.current = {};
      }

      try {
        const cachedPianoDisplay = safeStorageGet(pianoDisplayCacheKey);
        const initialPianoDisplay = cachedPianoDisplay
          ? sanitizePianoNoteDisplay(cachedPianoDisplay)
          : sanitizePianoNoteDisplay(currentUser?.pianoNoteDisplay);
        pianoNoteDisplayRef.current = initialPianoDisplay;
        setPianoNoteDisplayState(initialPianoDisplay);
      } catch {
        const fallbackPianoDisplay = sanitizePianoNoteDisplay(currentUser?.pianoNoteDisplay);
        pianoNoteDisplayRef.current = fallbackPianoDisplay;
        setPianoNoteDisplayState(fallbackPianoDisplay);
      }
    }

    if (!uid || isGuest) return;

    const userRef = doc(db, 'users', uid);
    const unsubCapos = onSnapshot(
      userRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        const remoteCapos = sanitizePersonalCapos(data?.personalCapos);
        personalCaposRef.current = remoteCapos;
        setPersonalCapos(remoteCapos);
        if (typeof window !== 'undefined') {
          try {
            safeStorageSet(cacheKey, JSON.stringify(remoteCapos));
          } catch {}
        }

        if (data && 'personalKeys' in data) {
          const remoteKeys = sanitizePersonalKeys(data.personalKeys);
          personalKeysRef.current = remoteKeys;
          setPersonalKeys(remoteKeys);
          if (typeof window !== 'undefined') {
            try {
              safeStorageSet(keysCacheKey, JSON.stringify(remoteKeys));
            } catch {}
          }
        }

        if (data && 'pianoNoteDisplay' in data) {
          const remotePianoDisplay = sanitizePianoNoteDisplay(data.pianoNoteDisplay);
          pianoNoteDisplayRef.current = remotePianoDisplay;
          setPianoNoteDisplayState(remotePianoDisplay);
          if (typeof window !== 'undefined') {
            try {
              safeStorageSet(pianoDisplayCacheKey, remotePianoDisplay);
            } catch {}
          }
        }
      },
      (err) => {
        console.warn('Personal music settings listener note:', err);
      }
    );

    return () => unsubCapos();
  }, [isGuest, currentUser?.uid, currentGroup?.id]);

  const setPersonalCapo = useCallback(async (capoKey: string, fret: number): Promise<void> => {
    if (!capoKey || capoKey.length > 260) return;
    const prevValue = personalCaposRef.current[capoKey];
    const reqSeq = (personalSettingSeqRef.current.capo[capoKey] || 0) + 1;
    personalSettingSeqRef.current.capo[capoKey] = reqSeq;
    const normalizedFret = Math.max(0, Math.min(7, Math.trunc(Number(fret) || 0)));
    const nextMap = { ...personalCaposRef.current };
    if (normalizedFret <= 0) {
      delete nextMap[capoKey];
    } else {
      nextMap[capoKey] = normalizedFret;
      recordSeenKeyVersion(capoKey, Date.now());
    }

    personalCaposRef.current = nextMap;
    setPersonalCapos(nextMap);

    const uid = !isGuest ? (currentUser?.uid || auth.currentUser?.uid) : null;
    const cacheKey = getPersonalCaposCacheKey(uid, isGuest, currentGroup?.id);
    if (typeof window !== 'undefined') {
      try {
        safeStorageSet(cacheKey, JSON.stringify(nextMap));
      } catch {}
    }

    if (!uid || isGuest) return;

    setCurrentUser(prev => prev && prev.uid === uid ? { ...prev, personalCapos: nextMap } : prev);

    const rollbackCapos = () => {
      if (personalSettingSeqRef.current.capo[capoKey] !== reqSeq) return;
      const reverted = { ...personalCaposRef.current };
      if (prevValue === undefined) {
        delete reverted[capoKey];
      } else {
        reverted[capoKey] = prevValue;
      }
      personalCaposRef.current = reverted;
      setPersonalCapos(reverted);
      setCurrentUser(prev => prev && prev.uid === uid ? { ...prev, personalCapos: reverted } : prev);
      if (typeof window !== 'undefined') {
        try {
          safeStorageSet(cacheKey, JSON.stringify(reverted));
        } catch {}
      }
    };

    const userRef = doc(db, 'users', uid);
    try {
      await updateDoc(userRef, {
        personalCapos: nextMap,
        updatedAt: serverTimestamp()
      });
    } catch (err: any) {
      if (err?.code === 'not-found') {
        try {
          const baseUser = stripUndefined({
            uid,
            email: currentUser?.email || auth.currentUser?.email || '',
            displayName: currentUser?.displayName || auth.currentUser?.displayName || 'Musicien',
            currentGroupId: currentGroup?.id || currentUser?.currentGroupId || null,
            role: currentUser?.role || 'member',
            personalCapos: nextMap,
            personalKeys: personalKeysRef.current
          });
          await setDoc(userRef, {
            ...baseUser,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }, { merge: true });
        } catch (setErr: any) {
          const msg = getFirestoreWriteErrorMessage(setErr);
          if (msg) {
            rollbackCapos();
            showNotification(msg, 'error', 5500);
          }
          if (setErr?.code === 'permission-denied') {
            logFirestoreError(setErr, OperationType.WRITE, `users/${uid}`);
          } else {
            console.warn('Personal capo fallback save note:', setErr);
          }
        }
      } else {
        const msg = getFirestoreWriteErrorMessage(err);
        if (msg) {
          rollbackCapos();
          showNotification(msg, 'error', 5500);
        }
        if (err?.code === 'permission-denied') {
          logFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
        } else {
          console.warn('Personal capo sync note:', err);
        }
      }
    }
  }, [isGuest, currentUser?.uid, currentUser?.email, currentUser?.displayName, currentUser?.currentGroupId, currentUser?.role, currentGroup?.id, recordSeenKeyVersion, showNotification]);

  const setPersonalKey = useCallback(async (storageKey: string, keyValue: string | null): Promise<void> => {
    if (!storageKey || storageKey.length > 260) return;
    const prevValue = personalKeysRef.current[storageKey];
    const reqSeq = (personalSettingSeqRef.current.key[storageKey] || 0) + 1;
    personalSettingSeqRef.current.key[storageKey] = reqSeq;
    const normalizedKey = keyValue ? normalizePersonalKeyValue(keyValue) : null;
    const nextMap = { ...personalKeysRef.current };
    if (!normalizedKey) {
      delete nextMap[storageKey];
    } else {
      nextMap[storageKey] = normalizedKey;
      recordSeenKeyVersion(storageKey, Date.now());
    }

    personalKeysRef.current = nextMap;
    setPersonalKeys(nextMap);

    const uid = !isGuest ? (currentUser?.uid || auth.currentUser?.uid) : null;
    const cacheKey = getPersonalKeysCacheKey(uid, isGuest, currentGroup?.id);
    if (typeof window !== 'undefined') {
      try {
        safeStorageSet(cacheKey, JSON.stringify(nextMap));
      } catch {}
    }

    if (!uid || isGuest) return;

    setCurrentUser(prev => prev && prev.uid === uid ? { ...prev, personalKeys: nextMap } : prev);

    const rollbackKeys = () => {
      if (personalSettingSeqRef.current.key[storageKey] !== reqSeq) return;
      const reverted = { ...personalKeysRef.current };
      if (prevValue === undefined) {
        delete reverted[storageKey];
      } else {
        reverted[storageKey] = prevValue;
      }
      personalKeysRef.current = reverted;
      setPersonalKeys(reverted);
      setCurrentUser(prev => prev && prev.uid === uid ? { ...prev, personalKeys: reverted } : prev);
      if (typeof window !== 'undefined') {
        try {
          safeStorageSet(cacheKey, JSON.stringify(reverted));
        } catch {}
      }
    };

    const userRef = doc(db, 'users', uid);
    try {
      await updateDoc(userRef, {
        personalKeys: nextMap,
        updatedAt: serverTimestamp()
      });
    } catch (err: any) {
      if (err?.code === 'not-found') {
        try {
          const baseUser = stripUndefined({
            uid,
            email: currentUser?.email || auth.currentUser?.email || '',
            displayName: currentUser?.displayName || auth.currentUser?.displayName || 'Musicien',
            currentGroupId: currentGroup?.id || currentUser?.currentGroupId || null,
            role: currentUser?.role || 'member',
            personalCapos: personalCaposRef.current,
            personalKeys: nextMap
          });
          await setDoc(userRef, {
            ...baseUser,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }, { merge: true });
        } catch (setErr: any) {
          const msg = getFirestoreWriteErrorMessage(setErr);
          if (msg) {
            rollbackKeys();
            showNotification(msg, 'error', 5500);
          }
          if (setErr?.code === 'permission-denied') {
            logFirestoreError(setErr, OperationType.WRITE, `users/${uid}`);
          } else {
            console.warn('Personal key fallback save note:', setErr);
          }
        }
      } else {
        const msg = getFirestoreWriteErrorMessage(err);
        if (msg) {
          rollbackKeys();
          showNotification(msg, 'error', 5500);
        }
        if (err?.code === 'permission-denied') {
          logFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
        } else {
          console.warn('Personal key sync note:', err);
        }
      }
    }
  }, [isGuest, currentUser?.uid, currentUser?.email, currentUser?.displayName, currentUser?.currentGroupId, currentUser?.role, currentGroup?.id, recordSeenKeyVersion, showNotification]);

  const setPianoNoteDisplay = useCallback(async (mode: PianoNoteDisplayMode): Promise<void> => {
    const prevMode = pianoNoteDisplayRef.current;
    const reqSeq = personalSettingSeqRef.current.piano + 1;
    personalSettingSeqRef.current.piano = reqSeq;
    const normalized = sanitizePianoNoteDisplay(mode);
    pianoNoteDisplayRef.current = normalized;
    setPianoNoteDisplayState(normalized);

    const uid = !isGuest ? (currentUser?.uid || auth.currentUser?.uid) : null;
    const cacheKey = getPianoNoteDisplayCacheKey(uid, isGuest, currentGroup?.id);
    if (typeof window !== 'undefined') {
      try {
        safeStorageSet(cacheKey, normalized);
      } catch {}
    }

    if (!uid || isGuest) return;

    setCurrentUser(prev => prev && prev.uid === uid ? { ...prev, pianoNoteDisplay: normalized } : prev);

    const rollbackPianoDisplay = () => {
      if (personalSettingSeqRef.current.piano !== reqSeq) return;
      pianoNoteDisplayRef.current = prevMode;
      setPianoNoteDisplayState(prevMode);
      setCurrentUser(prev => prev && prev.uid === uid ? { ...prev, pianoNoteDisplay: prevMode } : prev);
      if (typeof window !== 'undefined') {
        try {
          safeStorageSet(cacheKey, prevMode);
        } catch {}
      }
    };

    const userRef = doc(db, 'users', uid);
    try {
      await updateDoc(userRef, {
        pianoNoteDisplay: normalized,
        updatedAt: serverTimestamp()
      });
    } catch (err: any) {
      if (err?.code === 'not-found') {
        try {
          const baseUser = stripUndefined({
            uid,
            email: currentUser?.email || auth.currentUser?.email || '',
            displayName: currentUser?.displayName || auth.currentUser?.displayName || 'Musicien',
            currentGroupId: currentGroup?.id || currentUser?.currentGroupId || null,
            role: currentUser?.role || 'member',
            personalCapos: personalCaposRef.current,
            personalKeys: personalKeysRef.current,
            pianoNoteDisplay: normalized
          });
          await setDoc(userRef, {
            ...baseUser,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }, { merge: true });
        } catch (setErr: any) {
          const msg = getFirestoreWriteErrorMessage(setErr);
          if (msg) {
            rollbackPianoDisplay();
            showNotification(msg, 'error', 5500);
          }
          if (setErr?.code === 'permission-denied') {
            logFirestoreError(setErr, OperationType.WRITE, `users/${uid}`);
          } else {
            console.warn('Piano note display fallback save note:', setErr);
          }
        }
      } else {
        const msg = getFirestoreWriteErrorMessage(err);
        if (msg) {
          rollbackPianoDisplay();
          showNotification(msg, 'error', 5500);
        }
        if (err?.code === 'permission-denied') {
          logFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
        } else {
          console.warn('Piano note display sync note:', err);
        }
      }
    }
  }, [isGuest, currentUser?.uid, currentUser?.email, currentUser?.displayName, currentUser?.currentGroupId, currentUser?.role, currentGroup?.id, showNotification]);

  const resetPersonalModulationsForKeys = useCallback(async (storageKeys: string[]): Promise<void> => {
    if (!storageKeys || storageKeys.length === 0) return;
    const prevCapos = personalCaposRef.current;
    const prevKeys = personalKeysRef.current;
    const nextCapos = { ...prevCapos };
    const nextKeys = { ...prevKeys };
    let caposChanged = false;
    let keysChanged = false;

    for (const k of storageKeys) {
      if (!k) continue;
      if (nextCapos[k] !== undefined) {
        delete nextCapos[k];
        caposChanged = true;
      }
      if (nextKeys[k] !== undefined) {
        delete nextKeys[k];
        keysChanged = true;
      }
    }

    if (!caposChanged && !keysChanged) return;

    const uid = !isGuest ? (currentUser?.uid || auth.currentUser?.uid) : null;
    if (caposChanged) {
      personalCaposRef.current = nextCapos;
      setPersonalCapos(nextCapos);
      if (typeof window !== 'undefined') {
        try {
          safeStorageSet(getPersonalCaposCacheKey(uid, isGuest, currentGroup?.id), JSON.stringify(nextCapos));
        } catch {}
      }
    }
    if (keysChanged) {
      personalKeysRef.current = nextKeys;
      setPersonalKeys(nextKeys);
      if (typeof window !== 'undefined') {
        try {
          safeStorageSet(getPersonalKeysCacheKey(uid, isGuest, currentGroup?.id), JSON.stringify(nextKeys));
        } catch {}
      }
    }

    if (!uid || isGuest) return;

    setCurrentUser(prev => prev && prev.uid === uid
      ? {
          ...prev,
          ...(caposChanged ? { personalCapos: nextCapos } : {}),
          ...(keysChanged ? { personalKeys: nextKeys } : {})
        }
      : prev);

    const userRef = doc(db, 'users', uid);
    try {
      const updatePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (caposChanged) updatePayload.personalCapos = nextCapos;
      if (keysChanged) updatePayload.personalKeys = nextKeys;
      await updateDoc(userRef, updatePayload);
    } catch (err: any) {
      const msg = getFirestoreWriteErrorMessage(err);
      if (msg) {
        if (caposChanged) {
          personalCaposRef.current = prevCapos;
          setPersonalCapos(prevCapos);
          if (typeof window !== 'undefined') {
            try {
              safeStorageSet(getPersonalCaposCacheKey(uid, isGuest, currentGroup?.id), JSON.stringify(prevCapos));
            } catch {}
          }
        }
        if (keysChanged) {
          personalKeysRef.current = prevKeys;
          setPersonalKeys(prevKeys);
          if (typeof window !== 'undefined') {
            try {
              safeStorageSet(getPersonalKeysCacheKey(uid, isGuest, currentGroup?.id), JSON.stringify(prevKeys));
            } catch {}
          }
        }
        setCurrentUser(prev => prev && prev.uid === uid
          ? {
              ...prev,
              ...(caposChanged ? { personalCapos: prevCapos } : {}),
              ...(keysChanged ? { personalKeys: prevKeys } : {})
            }
          : prev);
        showNotification(msg, 'error', 5500);
      }
      if (err?.code === 'permission-denied') {
        logFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      } else {
        console.warn('Reset personal modulations sync note:', err);
      }
    }
  }, [isGuest, currentUser?.uid, currentGroup?.id, showNotification]);

  // Display Typography, Section Colors & Section Borders (synced with localStorage)
  const [displaySettings, setDisplaySettings] = useState<DisplaySettings>(() => {
    const saved = safeStorageGet('songbook_display_settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          typography: { ...DEFAULT_DISPLAY_SETTINGS.typography, ...(parsed.typography || {}) },
          sectionColors: { ...DEFAULT_DISPLAY_SETTINGS.sectionColors, ...(parsed.sectionColors || {}) },
          sectionBorders: { ...DEFAULT_DISPLAY_SETTINGS.sectionBorders, ...(parsed.sectionBorders || {}) },
          chordColor: parsed.chordColor || DEFAULT_DISPLAY_SETTINGS.chordColor || '#60a5fa',
          metadataVisibility: {
            ...DEFAULT_SONG_METADATA_VISIBILITY,
            ...(parsed.metadataVisibility || {})
          }
        };
      } catch (e) {}
    }
    return DEFAULT_DISPLAY_SETTINGS;
  });

  const updateDisplaySettings = useCallback((newSettings: { 
    typography?: Partial<SongTypographySettings>; 
    sectionColors?: Partial<SectionColors>;
    sectionBorders?: Partial<SectionBorders>;
    chordColor?: string;
    metadataVisibility?: Partial<SongMetadataVisibility>;
  }, silent = false) => {
    setDisplaySettings(prev => {
      const updated: DisplaySettings = {
        typography: {
          ...prev.typography,
          ...(newSettings.typography || {})
        },
        sectionColors: {
          ...prev.sectionColors,
          ...(newSettings.sectionColors || {})
        },
        sectionBorders: {
          ...(prev.sectionBorders || DEFAULT_DISPLAY_SETTINGS.sectionBorders!),
          ...(newSettings.sectionBorders || {})
        },
        chordColor: newSettings.chordColor !== undefined ? newSettings.chordColor : (prev.chordColor || DEFAULT_DISPLAY_SETTINGS.chordColor || '#60a5fa'),
        metadataVisibility: {
          ...(prev.metadataVisibility || DEFAULT_SONG_METADATA_VISIBILITY),
          ...(newSettings.metadataVisibility || {})
        }
      };
      safeStorageSetJson('songbook_display_settings', updated);
      return updated;
    });
    if (!silent) {
      showNotification('Enregistré');
    }
  }, [showNotification]);

  const DEFAULT_SONG_CARD_METADATA: SongCardMetadataSettings = {
    showKey: false,
    showTempo: false,
    showDuration: false,
    showCategories: false,
    showAlbum: true,
    showCcli: false,
    showCopyright: false,
  };

  const [songCardMetadata, setSongCardMetadata] = useState<SongCardMetadataSettings>(() => {
    if (typeof window === 'undefined') return DEFAULT_SONG_CARD_METADATA;
    const saved = safeStorageGet('songbook_song_card_metadata');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          showKey: parsed.showKey === true,
          showTempo: parsed.showTempo === true,
          showDuration: parsed.showDuration === true,
          showCategories: parsed.showCategories === true,
          showAlbum: parsed.showAlbum !== false,
          showCcli: parsed.showCcli === true,
          showCopyright: parsed.showCopyright === true,
        };
      } catch (e) {}
    }
    return DEFAULT_SONG_CARD_METADATA;
  });

  const updateSongCardMetadata = useCallback((newSettings: Partial<SongCardMetadataSettings>) => {
    setSongCardMetadata(prev => {
      const updated: SongCardMetadataSettings = {
        ...prev,
        ...newSettings
      };
      safeStorageSetJson('songbook_song_card_metadata', updated);
      return updated;
    });
    showNotification('Enregistré');
  }, [showNotification]);

  const resetDisplaySettings = useCallback(() => {
    setDisplaySettings(DEFAULT_DISPLAY_SETTINGS);
    safeStorageSetJson('songbook_display_settings', DEFAULT_DISPLAY_SETTINGS);
    setSongCardMetadata(DEFAULT_SONG_CARD_METADATA);
    safeStorageSetJson('songbook_song_card_metadata', DEFAULT_SONG_CARD_METADATA);
    showNotification({ title: 'Réinitialisé', type: 'info' });
  }, [showNotification]);

  // Network & PWA status
  const [isOnline, setIsOnline] = useState(typeof window !== 'undefined' ? navigator.onLine : true);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(typeof window !== 'undefined' && !navigator.onLine ? 'offline' : 'synced');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(new Date());
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [pwaEnv, setPwaEnv] = useState(() => detectPWAEnvironment());
  const [isIOSInstallGuideOpen, setIsIOSInstallGuideOpen] = useState(false);

  const checkForManualUpdate = useCallback(async () => {
    if (isCheckingUpdate || isApplyingUpdateRef.current) return;
    if (!isOnline) {
      showNotification({
        title: 'Hors-ligne',
        message: 'Connexion Internet requise pour vérifier les mises à jour.',
        type: 'warning',
        duration: 3000,
      });
      return;
    }

    setIsCheckingUpdate(true);
    try {
      const result = await checkForAppUpdateDetailed();
      if (result.hasUpdate) {
        setIsUpdateAvailable(true);
        setIsUpdateDismissed(false);
        if (isProtectedLiveModeRef.current) {
          showNotification({
            title: 'Nouvelle version disponible',
            message: 'Cliquez sur Actualiser dans la bannière pour recharger après le mode scène.',
            type: 'info',
            duration: 4000,
          });
        } else {
          showNotification({
            title: 'Nouvelle version détectée',
            message: 'Actualisation de l’application en cours...',
            type: 'info',
            duration: 2500,
          });
          const guardKey = result.remoteBuildId || 'manual-sw-update';
          markAutoReloadForBuild(guardKey);
          await applyAppUpdate();
        }
      } else {
        showNotification({
          title: 'Application à jour',
          message: `Build actuel : ${appBuildInfo.displayLabel}`,
          type: 'success',
          duration: 3000,
        });
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  }, [isCheckingUpdate, isOnline, showNotification, applyAppUpdate, appBuildInfo.displayLabel]);

  // Offline stats state (IndexedDB & Service Worker)
  const [offlineStats, setOfflineStats] = useState<{
    songCount: number;
    setlistCount: number;
    lastCachedAt: string | null;
    usageBytes: number;
    quotaBytes: number;
    isSupported: boolean;
  }>({
    songCount: 0,
    setlistCount: 0,
    lastCachedAt: null,
    usageBytes: 0,
    quotaBytes: 0,
    isSupported: typeof window !== 'undefined' && 'indexedDB' in window
  });

  const refreshOfflineStats = useCallback(async () => {
    try {
      const stats = await getOfflineStorageStats();
      setOfflineStats(stats);
    } catch (e) {
      console.warn('Erreur lecture stats offline:', e);
    }
  }, []);

  const cacheAllSongsOffline = useCallback(async () => {
    try {
      await cacheAllDataInWorker(songs, setlists);
      await refreshOfflineStats();
      showNotification({
        title: 'Cache hors-ligne complet',
        message: `${songs.length} chants et ${setlists.length} setlists stockés en local (IndexedDB & Service Worker).`,
        type: 'success',
        duration: 3200
      });
    } catch (e) {
      showNotification({
        title: 'Erreur stockage local',
        message: 'Impossible de finaliser la mise en cache.',
        type: 'error'
      });
    }
  }, [songs, setlists, refreshOfflineStats, showNotification]);

  const clearOfflineStorage = useCallback(async () => {
    try {
      await clearAllLocalCaches();
      try {
        const draftKeys: string[] = [];
        for (let i = 0; i < localStorage.length; i += 1) {
          const k = localStorage.key(i);
          if (k && k.startsWith('melobook_editor_draft_')) draftKeys.push(k);
        }
        draftKeys.forEach(k => safeStorageRemove(k));
      } catch {
        // Ignore storage access errors
      }
      await refreshOfflineStats();
      showNotification({
        title: 'Stockage local réinitialisé',
        message: 'Le cache hors-ligne et les brouillons locaux ont été vidés.',
        type: 'info'
      });
    } catch (e) {
      showNotification({
        title: 'Erreur',
        message: 'Impossible de vider le cache.',
        type: 'error'
      });
    }
  }, [refreshOfflineStats, showNotification]);

  // Hydratation initiale depuis IndexedDB pour disponibilité instantanée hors-ligne (scopée par bibliothèque)
  useEffect(() => {
    let isMounted = true;
    const hydrateFromIndexedDB = async () => {
      if (!currentGroup?.id || isGuest) return;
      try {
        const targetGroup = currentGroup.id;
        const [cachedSongs, cachedSetlists] = await Promise.all([
          getAllCachedSongs(targetGroup),
          getAllCachedSetlists(targetGroup)
        ]);

        if (!isMounted) return;

        const deletedSongIds = getDeletedSongIds();
        const deletedSetlistIds = getDeletedSetlistIds();

        if (cachedSongs && cachedSongs.length > 0) {
          setSongs(prev => {
            const songMap = new Map<string, Song>();
            cachedSongs.forEach(s => {
              if (!deletedSongIds.has(s.id) && s.groupId === targetGroup) songMap.set(s.id, s);
            });
            prev.forEach(s => {
              if (!deletedSongIds.has(s.id) && s.groupId === targetGroup) songMap.set(s.id, s);
            });
            return Array.from(songMap.values());
          });
        }

        if (cachedSetlists && cachedSetlists.length > 0) {
          setSetlists(prev => {
            const stMap = new Map<string, Setlist>();
            cachedSetlists.forEach(st => {
              if (!deletedSetlistIds.has(st.id) && st.groupId === targetGroup) stMap.set(st.id, st);
            });
            prev.forEach(st => {
              if (!deletedSetlistIds.has(st.id) && st.groupId === targetGroup) stMap.set(st.id, st);
            });
            return Array.from(stMap.values());
          });
        }

        await refreshOfflineStats();
      } catch (err) {
        console.warn('Hydratation IndexedDB:', err);
      }
    };

    hydrateFromIndexedDB();
    return () => {
      isMounted = false;
    };
  }, [currentGroup?.id, refreshOfflineStats]);

  // Manual sync trigger
  const syncNow = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      setSyncStatus('offline');
      return;
    }
    setSyncStatus('syncing');
    try {
      await new Promise(resolve => setTimeout(resolve, 750));
      // Re-sauvegarder dans IndexedDB après sync
      await cacheAllDataInWorker(songs, setlists);
      await refreshOfflineStats();
      setSyncStatus('synced');
      setLastSyncedAt(new Date());
    } catch (e) {
      setSyncStatus('error');
    }
  }, [songs, setlists, refreshOfflineStats]);

  // PWA Install and Online Listener
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setSyncStatus('syncing');
      setTimeout(() => {
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
      }, 1000);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    setPwaEnv(detectPWAEnvironment());

    const handleBeforeInstall = (e: any) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
      setIsInstallable(true);
    };
    const handleAppInstalled = () => {
      setIsInstallable(false);
      setDeferredInstallPrompt(null);
      setIsIOSInstallGuideOpen(false);
      setPwaEnv((prev) => ({ ...prev, isInstalled: true }));
      requestPersistentStorage();
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    const handleDetectedUpdate = (targetKey: string) => {
      setIsUpdateAvailable(true);
      if (!isDevEnvironmentHost() && !isProtectedLiveModeRef.current && canAutoReloadForBuild(targetKey)) {
        markAutoReloadForBuild(targetKey);
        applyAppUpdate();
      }
    };

    // Register Service Worker pour acces complet hors-ligne avec détection de mise à jour
    const cleanupSw = registerServiceWorker(
      () => {
        refreshOfflineStats();
      },
      () => {
        refreshOfflineStats();
        handleDetectedUpdate('sw-waiting');
      }
    );

    const verifyBuildUpdate = () => {
      checkForAppUpdateDetailed().then((res) => {
        if (res.hasUpdate) {
          handleDetectedUpdate(res.remoteBuildId || 'sw-waiting');
        }
      });
    };

    verifyBuildUpdate();
    const handleVisibilityCheck = () => {
      if (!document.hidden) {
        verifyBuildUpdate();
      }
    };
    window.addEventListener('focus', verifyBuildUpdate);
    document.addEventListener('visibilitychange', handleVisibilityCheck);
    const updatePollId = window.setInterval(verifyBuildUpdate, 180_000);

    refreshOfflineStats();

    return () => {
      cleanupSw();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('focus', verifyBuildUpdate);
      document.removeEventListener('visibilitychange', handleVisibilityCheck);
      window.clearInterval(updatePollId);
    };
  }, [refreshOfflineStats, applyAppUpdate]);

  // Mise en cache du chant consulte
  useEffect(() => {
    if (selectedSong) {
      cacheSongInWorker(selectedSong).then(() => {
        refreshOfflineStats();
      });
    }
  }, [selectedSong, refreshOfflineStats]);

  // Mise en cache de la setlist consultee et de ses partitions
  useEffect(() => {
    if (selectedSetlist) {
      const setlistSongs = selectedSetlist.songIds
        .map(id => songs.find(s => s.id === id))
        .filter((s): s is Song => Boolean(s));
      cacheSetlistInWorker(selectedSetlist, setlistSongs).then(() => {
        refreshOfflineStats();
      });
    }
  }, [selectedSetlist, songs, refreshOfflineStats]);

  // Sauvegarde globale débouclée du répertoire dans IndexedDB et CacheStorage (évite les rafales d'I/O)
  useEffect(() => {
    if (isGuest) return;
    if (songs.length === 0 && setlists.length === 0) return;
    const timer = window.setTimeout(() => {
      cacheAllDataInWorker(songs, setlists).then(() => {
        refreshOfflineStats();
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [isGuest, songs, setlists, refreshOfflineStats]);

  // Deep linking for group shared via URL or QR Code (?inviteCode=... / ?group=... / ?code=...)
  useEffect(() => {
    if (typeof window === 'undefined' || isGuest) return;

    try {
      const params = new URLSearchParams(window.location.search);
      const hashParams = window.location.hash ? new URLSearchParams(window.location.hash.replace(/^#/, '')) : null;
      const targetGroupId =
        params.get('library') ||
        params.get('libraryId') ||
        params.get('group') ||
        params.get('groupId') ||
        hashParams?.get('library') ||
        hashParams?.get('libraryId') ||
        hashParams?.get('group') ||
        hashParams?.get('groupId');
      const targetCode =
        params.get('inviteCode') ||
        params.get('joinCode') ||
        params.get('invite') ||
        params.get('code') ||
        hashParams?.get('inviteCode') ||
        hashParams?.get('joinCode') ||
        hashParams?.get('invite') ||
        hashParams?.get('code') ||
        pendingDeepLinkRef.current?.inviteCode;

      if (targetGroupId) {
        const found = allGroups.find(g => g.id === targetGroupId);
        if (found && currentGroup?.id !== found.id) {
          recordGuestJoinedGroup(found.id);
          setCurrentGroup(found);
          safeStorageSet('songbook_current_group_id', found.id);
        }
      } else if (targetCode) {
        const foundByCode = allGroups.find(g => g.inviteCode?.toUpperCase() === targetCode.toUpperCase());
        if (foundByCode && currentGroup?.id !== foundByCode.id) {
          recordGuestJoinedGroup(foundByCode.id);
          setCurrentGroup(foundByCode);
          safeStorageSet('songbook_current_group_id', foundByCode.id);
        }
      }
    } catch (e) {
      console.warn('Erreur lecture lien groupe :', e);
    }
  }, [allGroups, currentGroup?.id, isGuest, recordGuestJoinedGroup]);

  const promptInstall = useCallback(() => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      deferredInstallPrompt.userChoice.then((choice: any) => {
        if (choice.outcome === 'accepted') {
          setIsInstallable(false);
          setPwaEnv((prev) => ({ ...prev, isInstalled: true }));
        }
        setDeferredInstallPrompt(null);
      });
      return;
    }
    if (pwaEnv.isIOS && !pwaEnv.isInstalled) {
      setIsIOSInstallGuideOpen(true);
    }
  }, [deferredInstallPrompt, pwaEnv.isIOS, pwaEnv.isInstalled]);

  // Stage settings save
  const updateStageSettings = useCallback((newSettings: Partial<StageSettings>) => {
    setStageSettings(prev => {
      const updated: StageSettings = {
        ...prev,
        ...newSettings,
        theme: (newSettings.theme ?? prev.theme) === 'light' ? 'light' : 'dark'
      };
      safeStorageSetJson('songbook_stage_settings', updated);
      return updated;
    });
    showNotification('Enregistré');
  }, [showNotification]);

  // Sync manual theme mode (dark by default, or light) and reduced motion preference with document root
  useEffect(() => {
    const isPresentation = typeof window !== 'undefined' && (
      new URLSearchParams(window.location.search).get('mode') === 'presentation' ||
      window.location.hash === '#presentation'
    );
    const isLight = !isPresentation && stageSettings.theme === 'light';
    const root = document.documentElement;
    if (isLight) {
      root.classList.remove('dark', 'dark-theme');
      root.classList.add('light-theme');
    } else {
      root.classList.remove('light-theme');
      root.classList.add('dark', 'dark-theme');
    }
    root.classList.toggle('reduce-motion', Boolean(stageSettings.reduceMotion));
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const rootStyles = getComputedStyle(root);
      const headerColor = isLight
        ? (rootStyles.getPropertyValue('--app-surface-light').trim() || '#FFFFFF')
        : (rootStyles.getPropertyValue('--app-surface-dark').trim() || '#111112');
      metaTheme.setAttribute('content', headerColor);
    }
    const metaStatusBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (metaStatusBar) {
      metaStatusBar.setAttribute('content', isLight ? 'default' : 'black-translucent');
    }
  }, [stageSettings.theme, stageSettings.reduceMotion]);

  // Save cache to localStorage scoped strictly per library ID (never wipe before server snapshot arrives)
  useEffect(() => {
    if (currentGroup?.id && !isGuest && (songs.length > 0 || songsServerReadyGroupRef.current === currentGroup.id)) {
      safeStorageSetJson(`songbook_cached_songs_${currentGroup.id}`, songs);
    }
  }, [songs, currentGroup?.id, isGuest]);

  useEffect(() => {
    if (currentGroup?.id && !isGuest && (setlists.length > 0 || setlistsServerReadyGroupRef.current === currentGroup.id)) {
      safeStorageSetJson(`songbook_cached_setlists_${currentGroup.id}`, setlists);
    }
  }, [setlists, currentGroup?.id, isGuest]);

  useEffect(() => {
    if (currentGroup?.id && !isGuest && setlistHistory.length > 0) {
      safeStorageSetJson(`songbook_cached_setlist_history_${currentGroup.id}`, setlistHistory.slice(0, 120));
    }
  }, [setlistHistory, currentGroup?.id, isGuest]);

  useEffect(() => {
    if (currentGroup?.id && !isGuest) {
      safeStorageSetJson(`songbook_cached_planning_teams_${currentGroup.id}`, planningTeams);
      safeStorageSetJson(`songbook_cached_planning_locations_${currentGroup.id}`, planningLocations);
      safeStorageSetJson(`songbook_cached_planning_avail_${currentGroup.id}`, planningAvailabilities);
      safeStorageSetJson(`songbook_cached_planning_assign_${currentGroup.id}`, planningAssignments);
    }
  }, [planningTeams, planningLocations, planningAvailabilities, planningAssignments, currentGroup?.id, isGuest]);

  useEffect(() => {
    if (currentUser && !isGuest) {
      safeStorageSetJson('songbook_user', currentUser);
    } else {
      safeStorageRemove('songbook_user');
    }
  }, [currentUser, isGuest]);

  // Auth Listener & Initial Library Discovery
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setIsGuest(false);
        if (signupInProgressRef.current) {
          setAuthLoading(false);
          return;
        }
        try {
          const userRef = doc(db, 'users', user.uid);
          const isBootstrappedMaster = isMainAppAdmin(user.email);
          let memberQueryFailed = false;
          let ownerQueryFailed = false;
          let allQueryFailed = false;
          const [snap, memberGroupsSnap, ownerGroupsSnap, allGroupsSnap] = await Promise.all([
            getDoc(userRef).catch(() => null),
            getDocs(query(collection(db, 'groups'), where('members', 'array-contains', user.uid))).catch(() => {
              memberQueryFailed = true;
              return null;
            }),
            getDocs(query(collection(db, 'groups'), where('ownerId', '==', user.uid))).catch(() => {
              ownerQueryFailed = true;
              return null;
            }),
            isBootstrappedMaster
              ? getDocs(collection(db, 'groups')).catch(() => {
                  allQueryFailed = true;
                  return null;
                })
              : Promise.resolve(null)
          ]);

          const groupMap = new Map<string, Group>();
          memberGroupsSnap?.forEach(d => {
            groupMap.set(d.id, { ...d.data(), id: d.id } as Group);
          });
          ownerGroupsSnap?.forEach(d => {
            groupMap.set(d.id, { ...d.data(), id: d.id } as Group);
          });
          allGroupsSnap?.forEach(d => {
            groupMap.set(d.id, { ...d.data(), id: d.id } as Group);
          });

          const data = snap?.exists() ? (snap.data() as Partial<UserProfile>) : {};

          // Fallback : si currentGroupId est enregistré sur le profil mais non retourné par la liste
          if (data.currentGroupId && !groupMap.has(data.currentGroupId)) {
            try {
              const curGroupSnap = await getDoc(doc(db, 'groups', data.currentGroupId));
              if (curGroupSnap.exists()) {
                const cg = { ...curGroupSnap.data(), id: curGroupSnap.id } as Group;
                if (isBootstrappedMaster || cg.ownerId === user.uid || (Array.isArray(cg.members) && cg.members.includes(user.uid))) {
                  groupMap.set(cg.id, cg);
                }
              }
            } catch {}
          }

          const userGroups = Array.from(groupMap.values());
          const fetchFailed = memberQueryFailed || ownerQueryFailed || (isBootstrappedMaster && allQueryFailed);
          const allQueriesFailed = memberQueryFailed && ownerQueryFailed && (!isBootstrappedMaster || allQueryFailed);
          const fromCacheOnly = Boolean(
            (memberGroupsSnap && memberGroupsSnap.metadata?.fromCache) ||
            (ownerGroupsSnap && ownerGroupsSnap.metadata?.fromCache) ||
            (isBootstrappedMaster && allGroupsSnap && allGroupsSnap.metadata?.fromCache)
          );
          const cachedSnapshot = loadCachedSessionGroups(user.uid);
          const cachedUser = loadCachedUserProfile(user.uid);
          const resolution = resolveGroupsAfterFetch({
            uid: user.uid,
            userGroups,
            fetchFailed,
            allQueriesFailed,
            fromCacheOnly,
            cachedSnapshot,
            cachedUser
          });

          if (resolution.source === 'remote' || resolution.source === 'cache') {
            const resolvedGroups = resolution.groups;
            const preferredId =
              (typeof window !== 'undefined' ? safeStorageGet('songbook_current_group_id') : null) ||
              (resolution.source === 'cache' ? resolution.preferredGroupId : undefined) ||
              data.currentGroupId ||
              cachedUser?.currentGroupId;
            const preferredGroup = (preferredId && resolvedGroups.find(g => g.id === preferredId)) || resolvedGroups[0];
            const sourceProfile = resolution.source === 'cache' && resolution.cachedUser ? resolution.cachedUser : data;
            const accessesInGroup = resolveMemberAccesses(
              preferredGroup,
              user.uid,
              sourceProfile.role as UserRole,
              sourceProfile.accesses as AccessPermission[] | undefined
            );
            const roleInGroup: UserRole = accessesToLegacyRole(accessesInGroup);
            const rawFirst = typeof sourceProfile.firstName === 'string' ? sourceProfile.firstName.trim().slice(0, 80) : undefined;
            const rawLast = typeof sourceProfile.lastName === 'string' ? sourceProfile.lastName.trim().slice(0, 80) : undefined;
            const rawPhone = typeof sourceProfile.phone === 'string' ? sanitizePhoneInput(sourceProfile.phone) : undefined;
            const resolvedDisplayName = formatMemberDisplayName({
              firstName: rawFirst,
              lastName: rawLast,
              displayName: sourceProfile.displayName || user.displayName,
              email: sourceProfile.email || user.email
            }, 'Musicien');
            const mergedUser: UserProfile = stripUndefined({
              uid: user.uid,
              email: sourceProfile.email || user.email || '',
              displayName: resolvedDisplayName,
              firstName: rawFirst || undefined,
              lastName: rawLast || undefined,
              phone: rawPhone || undefined,
              currentGroupId: preferredGroup.id,
              role: roleInGroup,
              accesses: accessesInGroup,
              personalCapos: sanitizePersonalCapos(sourceProfile.personalCapos),
              personalKeys: sanitizePersonalKeys(sourceProfile.personalKeys),
              pianoNoteDisplay: sourceProfile.pianoNoteDisplay ? sanitizePianoNoteDisplay(sourceProfile.pianoNoteDisplay) : undefined
            });
            if (resolution.source === 'remote') {
              if (!snap || !snap.exists()) {
                setDoc(userRef, {
                  ...mergedUser,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp()
                }, { merge: true }).catch(() => {});
              } else if ((data as Record<string, unknown>).photoURL !== undefined) {
                updateDoc(userRef, { photoURL: deleteField() }).catch(() => {});
              }
              saveCachedSessionGroups(user.uid, resolvedGroups, preferredGroup.id);
              saveLastSignedInEmail(mergedUser.email || user.email);
            }
            setAllGroups(resolvedGroups);
            setCurrentGroup(preferredGroup);
            if (typeof window !== 'undefined') {
              safeStorageSet('songbook_current_group_id', preferredGroup.id);
            }
            setCurrentUser(mergedUser);
            setNeedsLibraryOnboarding(false);
            const defaultTabForUser = isMainAppAdmin(mergedUser.email || user.email) ? 'dashboard' : 'repertoire';
            if (wasSignedOutRef.current) {
              wasSignedOutRef.current = false;
              setActiveTabState(defaultTabForUser);
              if (typeof window !== 'undefined') {
                safeStorageSet('songbook_active_tab', defaultTabForUser);
              }
            } else if (typeof window !== 'undefined' && !safeStorageGet('songbook_active_tab')) {
              setActiveTabState(defaultTabForUser);
            }
          } else if (resolution.source === 'offline-empty') {
            // Erreur réseau / hors-ligne sans cache de groupes : ne pas rediriger à tort vers l'onboarding
            setNeedsLibraryOnboarding(false);
            if (cachedUser) {
              setCurrentUser(cachedUser);
            }
          } else {
            // Aucun espace de groupe associé (confirmé par le serveur) : orienter vers la création ou l'adhésion
            clearCachedSessionGroups();
            setAllGroups([]);
            setCurrentGroup(null);
            setCurrentUser(null);
            setNeedsLibraryOnboarding(true);
          }
        } catch (e) {
          console.warn('Firestore user/library fetch note:', e);
          const fallbackCache = loadCachedSessionGroups(user.uid);
          const fallbackUser = loadCachedUserProfile(user.uid);
          if (fallbackCache && fallbackCache.groups.length > 0) {
            const preferredId = (typeof window !== 'undefined' ? safeStorageGet('songbook_current_group_id') : null) || fallbackCache.currentGroupId;
            const preferredGroup = (preferredId && fallbackCache.groups.find(g => g.id === preferredId)) || fallbackCache.groups[0];
            setAllGroups(fallbackCache.groups);
            setCurrentGroup(preferredGroup);
            setCurrentUser(fallbackUser || stripUndefined({
              uid: user.uid,
              email: user.email || '',
              displayName: formatMemberDisplayName({ displayName: user.displayName, email: user.email }, 'Musicien'),
              currentGroupId: preferredGroup.id,
              role: 'membre' as UserRole
            }));
            setNeedsLibraryOnboarding(false);
          } else {
            setNeedsLibraryOnboarding(false);
            if (fallbackUser) {
              setCurrentUser(fallbackUser);
            }
          }
        } finally {
          setAuthLoading(false);
        }
      } else {
        wasSignedOutRef.current = true;
        setCurrentUser(null);
        setPersonalCapos({});
        personalCaposRef.current = {};
        setPersonalKeys({});
        personalKeysRef.current = {};
        pianoNoteDisplayRef.current = 'latin';
        setPianoNoteDisplayState('latin');
        seenKeyVersionsRef.current = {};
        setNeedsLibraryOnboarding(false);
        setAllGroups([]);
        setCurrentGroup(null);
        setSongs([]);
        setSetlists([]);
        setSetlistHistory([]);
        setCustomPads([]);
        setPlanningTeams([]);
        setPlanningAvailabilities([]);
        setPlanningAssignments([]);
        setAvailabilityRequests([]);
        setReadNotificationIds([]);
        setHasNotificationStateDoc(false);
        setMemberGroups([]);
        setSelectedPlanningTargetId(null);
        setAllUsers([]);
        setSelectedSong(null);
        setSelectedSetlist(null);
        clearCachedSessionGroups();
        if (typeof window !== 'undefined') {
          safeStorageRemove('songbook_user');
          safeStorageRemove('songbook_current_group_id');
        }
        setAuthLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Compléter l'inscription en créant une nouvelle bibliothèque isolée
  const completeSignupCreateLibrary = useCallback(async (
    libraryName: string,
    libraryDescription = '',
    displayNameOverride?: string | { displayName?: string; firstName?: string; lastName?: string; phone?: string },
    options?: { keepProfileOnboardingOpen?: boolean }
  ): Promise<Group> => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Vous devez être connecté pour créer un espace.');
    }

    const cleanName = libraryName.trim();
    if (!cleanName) {
      throw new Error('Veuillez saisir un nom pour votre espace.');
    }

    const uid = user.uid;
    const cleanEmail = (user.email || '').toLowerCase().trim();
    const overrideObj = typeof displayNameOverride === 'object' && displayNameOverride !== null
      ? displayNameOverride
      : { displayName: typeof displayNameOverride === 'string' ? displayNameOverride : undefined };
    const cleanFirst = overrideObj.firstName?.trim().slice(0, 80) || undefined;
    const cleanLast = overrideObj.lastName?.trim().slice(0, 80) || undefined;
    const cleanPhone = overrideObj.phone?.trim().slice(0, 32) || undefined;
    const fallbackParts = (!cleanFirst && !cleanLast && overrideObj.displayName)
      ? splitMemberNameParts(overrideObj.displayName)
      : null;
    const finalDisplayName = formatMemberDisplayName({
      firstName: cleanFirst,
      lastName: cleanLast,
      displayName: overrideObj.displayName || user.displayName || cleanEmail.split('@')[0],
      email: cleanEmail
    }, 'Musicien');
    const storedFirst = cleanFirst || (fallbackParts?.firstName && fallbackParts?.lastName ? fallbackParts.firstName : undefined);
    const storedLast = cleanLast || (fallbackParts?.firstName && fallbackParts?.lastName ? fallbackParts.lastName : undefined);
    const newId = 'lib_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);
    const inviteCode = generateInviteCode();

    const newGroup: Group = {
      id: newId,
      name: cleanName,
      description: libraryDescription.trim(),
      ownerId: uid,
      members: [uid],
      memberRoles: { [uid]: 'admin' },
      memberAccesses: { [uid]: [...ALL_ACCESSES] },
      inviteCode
    };

    const userProfile: UserProfile = stripUndefined({
      uid,
      email: cleanEmail,
      displayName: finalDisplayName,
      firstName: storedFirst,
      lastName: storedLast,
      phone: cleanPhone,
      currentGroupId: newId,
      role: 'admin',
      accesses: [...ALL_ACCESSES]
    });

    const memberEntry = stripUndefined({
      uid,
      displayName: finalDisplayName,
      firstName: storedFirst,
      lastName: storedLast,
      phone: cleanPhone,
      role: 'admin' as UserRole,
      accesses: [...ALL_ACCESSES]
    });

    try {
      await setDoc(doc(db, 'groups', newId), {
        ...newGroup,
        createdAt: serverTimestamp()
      });
      await setDoc(doc(db, 'library_invites', inviteCode), {
        inviteCode,
        groupId: newId,
        name: cleanName,
        ownerId: uid,
        createdAt: serverTimestamp()
      });
      await setDoc(doc(db, 'groups', newId, 'members', uid), {
        ...memberEntry,
        joinedAt: serverTimestamp()
      });
      await setDoc(doc(db, 'users', uid), {
        ...userProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (error) {
      logFirestoreError(error, OperationType.CREATE, `groups/${newId}`);
      throw new Error(getFirestoreWriteErrorMessage(error) || "Impossible de créer cet espace.");
    }

    setSongs([]);
    setSetlists([]);
    setSetlistHistory([]);
    setCustomPads([]);
    setPlanningTeams([]);
    setPlanningAvailabilities([]);
    setPlanningAssignments([]);
    setMemberGroups([]);
    setSelectedPlanningTargetId(null);
    setSelectedSong(null);
    setSelectedSetlist(null);
    setAllGroups(prev => [...prev.filter(g => g.id !== newId), newGroup]);
    setCurrentGroup(newGroup);
    if (typeof window !== 'undefined') {
      safeStorageSet('songbook_current_group_id', newId);
    }
    setCurrentUser(userProfile);
    setNeedsLibraryOnboarding(false);
    if (options?.keepProfileOnboardingOpen) {
      setNeedsMemberProfileOnboarding(true);
    }
    setActiveTab(permissionsRef.current.isSuperAdmin ? 'dashboard' : 'repertoire');

    showNotification({
      title: 'Espace créé',
      message: `Identifiant à partager : ${inviteCode}`,
      type: 'success',
      duration: 4500
    });

    return newGroup;
  }, [setActiveTab, showNotification]);

  const [pendingJoinGroup, setPendingJoinGroup] = useState<{
    groupId: string;
    name: string;
    inviteCode: string;
    setlistId?: string;
    songId?: string;
  } | null>(null);

  const dismissPendingJoinGroup = useCallback(() => {
    setPendingJoinGroup(null);
    pendingDeepLinkRef.current = null;
    if (typeof window !== 'undefined' && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      ['inviteCode', 'joinCode', 'invite', 'code', 'setlistId', 'songId', 'song'].forEach(k => params.delete(k));
      const qs = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
    }
  }, []);

  // Compléter l'inscription en rejoignant une bibliothèque existante via son identifiant
  const completeSignupJoinLibrary = useCallback(async (
    libraryIdentifier: string,
    displayNameOverride?: string | { displayName?: string; firstName?: string; lastName?: string; phone?: string },
    requestedAccesses?: AccessPermission[],
    options?: { keepProfileOnboardingOpen?: boolean }
  ): Promise<Group> => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Vous devez être connecté pour rejoindre un espace.');
    }

    const rawInput = libraryIdentifier.trim();
    const upperCode = rawInput.toUpperCase();
    if (!rawInput) {
      throw new Error("Veuillez saisir l'identifiant de l'espace.");
    }

    let matchedGroup: Group | null = null;

    // 1. Chercher par code d'invitation dans /library_invites/{code}
    if (/^[a-zA-Z0-9_\-]+$/.test(upperCode)) {
      try {
        const inviteSnap = await getDoc(doc(db, 'library_invites', upperCode));
        if (inviteSnap.exists()) {
          const targetGroupId = inviteSnap.data()?.groupId;
          if (targetGroupId) {
            const groupSnap = await getDoc(doc(db, 'groups', targetGroupId));
            if (groupSnap.exists()) {
              matchedGroup = { id: groupSnap.id, ...groupSnap.data() } as Group;
            }
          }
        }
      } catch (e) {
        console.warn('Invite lookup note:', e);
      }

      // 2. Fallback : recherche directe par identifiant technique /groups/{id}
      if (!matchedGroup) {
        try {
          const directSnap = await getDoc(doc(db, 'groups', rawInput));
          if (directSnap.exists()) {
            matchedGroup = { id: directSnap.id, ...directSnap.data() } as Group;
          }
        } catch (e) {
          console.warn('Direct group lookup note:', e);
        }
      }
    }

    if (!matchedGroup) {
      throw new Error(`Aucun espace trouvé avec l'identifiant « ${rawInput} ». Vérifiez l'identifiant ou créez votre propre espace.`);
    }

    const uid = user.uid;
    const cleanEmail = (user.email || '').toLowerCase().trim();
    const overrideObj = typeof displayNameOverride === 'object' && displayNameOverride !== null
      ? displayNameOverride
      : { displayName: typeof displayNameOverride === 'string' ? displayNameOverride : undefined };
    const cleanFirst = overrideObj.firstName?.trim().slice(0, 80) || undefined;
    const cleanLast = overrideObj.lastName?.trim().slice(0, 80) || undefined;
    const cleanPhone = overrideObj.phone?.trim().slice(0, 32) || undefined;
    const fallbackParts = (!cleanFirst && !cleanLast && overrideObj.displayName)
      ? splitMemberNameParts(overrideObj.displayName)
      : null;
    const finalDisplayName = formatMemberDisplayName({
      firstName: cleanFirst,
      lastName: cleanLast,
      displayName: overrideObj.displayName || user.displayName || cleanEmail.split('@')[0],
      email: cleanEmail
    }, 'Musicien');
    const storedFirst = cleanFirst || (fallbackParts?.firstName && fallbackParts?.lastName ? fallbackParts.firstName : undefined);
    const storedLast = cleanLast || (fallbackParts?.firstName && fallbackParts?.lastName ? fallbackParts.lastName : undefined);
    const isAlreadyMember = matchedGroup.ownerId === uid || Boolean(matchedGroup.members?.includes(uid));
    const safeRequestedAccesses = normalizeJoinableAccessList(requestedAccesses);
    const accessesInLibrary = isAlreadyMember
      ? resolveMemberAccesses(matchedGroup, uid, 'member', safeRequestedAccesses)
      : safeRequestedAccesses;
    const roleInLibrary: UserRole = accessesToLegacyRole(accessesInLibrary);

    try {
      if (!isAlreadyMember) {
        await updateDoc(doc(db, 'groups', matchedGroup.id), {
          members: arrayUnion(uid),
          [`memberAccesses.${uid}`]: safeRequestedAccesses,
          [`memberRoles.${uid}`]: roleInLibrary
        });
        matchedGroup = {
          ...matchedGroup,
          members: [...(matchedGroup.members || []), uid],
          memberAccesses: { ...(matchedGroup.memberAccesses || {}), [uid]: safeRequestedAccesses },
          memberRoles: { ...(matchedGroup.memberRoles || {}), [uid]: roleInLibrary }
        };
      }

      const memberEntry = stripUndefined({
        uid,
        displayName: finalDisplayName,
        firstName: storedFirst,
        lastName: storedLast,
        phone: cleanPhone,
        role: roleInLibrary,
        accesses: accessesInLibrary
      });
      await setDoc(doc(db, 'groups', matchedGroup.id, 'members', uid), {
        ...memberEntry,
        joinedAt: serverTimestamp()
      }, { merge: true });

      const userProfile: UserProfile = stripUndefined({
        uid,
        email: cleanEmail,
        displayName: finalDisplayName,
        firstName: storedFirst,
        lastName: storedLast,
        phone: cleanPhone,
        currentGroupId: matchedGroup.id,
        role: roleInLibrary,
        accesses: accessesInLibrary
      });
      await setDoc(doc(db, 'users', uid), {
        ...userProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }, { merge: true });

      setSongs([]);
      setSetlists([]);
      setSetlistHistory([]);
      setCustomPads([]);
      setPlanningTeams([]);
      setPlanningAvailabilities([]);
      setPlanningAssignments([]);
      setMemberGroups([]);
      setSelectedPlanningTargetId(null);
      setSelectedSong(null);
      setSelectedSetlist(null);
      setAllGroups(prev => [...prev.filter(g => g.id !== matchedGroup!.id), matchedGroup!]);
      setCurrentGroup(matchedGroup);
      if (typeof window !== 'undefined') {
        safeStorageSet('songbook_current_group_id', matchedGroup.id);
      }
      setCurrentUser(userProfile);
      setNeedsLibraryOnboarding(false);
      if (options?.keepProfileOnboardingOpen) {
        setNeedsMemberProfileOnboarding(true);
      }
      setPendingJoinGroup(null);
      const isJoiningRegieOnly = isRegieOnlyAccesses(accessesInLibrary);
      setActiveTab(
        permissionsRef.current.isSuperAdmin
          ? 'dashboard'
          : isJoiningRegieOnly
            ? 'presentation'
            : 'repertoire'
      );

      showNotification({
        title: `Espace « ${matchedGroup.name} » rejoint`,
        message: 'Vous êtes maintenant connecté à la base de données de cet espace.',
        type: 'success'
      });

      return matchedGroup;
    } catch (error) {
      logFirestoreError(error, OperationType.WRITE, `groups/${matchedGroup.id}`);
      throw new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de rejoindre cet espace.');
    }
  }, [setActiveTab, showNotification]);

  const blockIfGuest = useCallback((): boolean => {
    if (!isGuest) return false;
    showNotification('Action non disponible en mode invité (lecture seule)', 'info');
    return true;
  }, [isGuest, showNotification]);

  const enterGuestMode = useCallback(async (
    libraryCode: string,
    target?: { setlistId?: string; songId?: string }
  ): Promise<Group> => {
    const rawInput = libraryCode.trim();
    const upperCode = rawInput.toUpperCase();
    if (!rawInput || !/^[a-zA-Z0-9_\-]+$/.test(upperCode)) {
      throw new Error("Code d'espace invalide.");
    }

    let matchedGroup: Group | null = null;
    try {
      const inviteSnap = await getDoc(doc(db, 'library_invites', upperCode));
      if (inviteSnap.exists()) {
        const targetGroupId = inviteSnap.data()?.groupId;
        if (targetGroupId) {
          const groupSnap = await getDoc(doc(db, 'groups', targetGroupId));
          if (groupSnap.exists()) {
            const candidate = { id: groupSnap.id, ...groupSnap.data() } as Group;
            if (candidate.guestEnabled === true) {
              matchedGroup = candidate;
            }
          }
        }
      }

      if (!matchedGroup) {
        const directSnap = await getDoc(doc(db, 'groups', rawInput));
        if (directSnap.exists()) {
          const candidate = { id: directSnap.id, ...directSnap.data() } as Group;
          if (candidate.guestEnabled === true) {
            matchedGroup = candidate;
          }
        }
      }
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        throw new Error("Accès visiteur désactivé pour ce code ou code invalide. Créez un compte pour rejoindre cet espace.");
      }
      throw new Error(e?.message || "Impossible de vérifier le code de l'espace.");
    }

    if (!matchedGroup) {
      throw new Error("Code d'espace invalide ou accès visiteur désactivé par le propriétaire.");
    }

    const resolvedTarget = target ?? (
      pendingDeepLinkRef.current
        ? { setlistId: pendingDeepLinkRef.current.setlistId, songId: pendingDeepLinkRef.current.songId }
        : undefined
    );
    pendingDeepLinkRef.current = (resolvedTarget?.setlistId || resolvedTarget?.songId)
      ? { inviteCode: upperCode, setlistId: resolvedTarget.setlistId, songId: resolvedTarget.songId }
      : null;

    setSongs([]);
    setSetlists([]);
    setSetlistHistory([]);
    setCustomPads([]);
    setPlanningTeams([]);
    setPlanningAvailabilities([]);
    setPlanningAssignments([]);
    setMemberGroups([]);
    setSelectedPlanningTargetId(resolvedTarget?.setlistId ?? null);
    setAllUsers([]);
    setSelectedSong(null);
    setSelectedSetlist(null);
    setCurrentUser(null);
    setNeedsLibraryOnboarding(false);
    setIsGuest(true);
    setAllGroups([matchedGroup]);
    setCurrentGroup(matchedGroup);
    setActiveTabState(
      resolvedTarget?.setlistId ? 'planning' : resolvedTarget?.songId ? 'stage' : 'repertoire'
    );

    showNotification({
      title: `Mode visiteur : ${matchedGroup.name}`,
      message: 'Consultation du répertoire et des setlists en lecture seule.',
      type: 'info',
      duration: 3500
    });

    return matchedGroup;
  }, [showNotification]);

  const exitGuestMode = useCallback(() => {
    pendingDeepLinkRef.current = null;
    setIsGuest(false);
    setAllGroups([]);
    setCurrentGroup(null);
    setSongs([]);
    setSetlists([]);
    setSetlistHistory([]);
    setCustomPads([]);
    setPlanningTeams([]);
    setPlanningAvailabilities([]);
    setPlanningAssignments([]);
    setMemberGroups([]);
    setSelectedPlanningTargetId(null);
    setAllUsers([]);
    setSelectedSong(null);
    setSelectedSetlist(null);
  }, []);

  // When an already-authenticated user opens a shared setlist/song link,
  // switch directly if already member, or prompt them to join with access selection.
  const authDeepLinkCheckedRef = useRef<string | null>(null);
  useEffect(() => {
    if (authLoading || isGuest || needsLibraryOnboarding || !currentUser?.uid) return;
    const pending = pendingDeepLinkRef.current;
    const inviteCode = pending?.inviteCode?.trim().toUpperCase();
    if (!inviteCode) return;

    const existingMemberGroup = allGroups.find(
      g =>
        g.inviteCode?.toUpperCase() === inviteCode &&
        (g.ownerId === currentUser.uid || Boolean(g.members?.includes(currentUser.uid)))
    );
    if (existingMemberGroup) {
      if (currentGroup?.id !== existingMemberGroup.id) {
        setCurrentGroup(existingMemberGroup);
        if (typeof window !== 'undefined') {
          safeStorageSet('songbook_current_group_id', existingMemberGroup.id);
        }
      }
      setPendingJoinGroup(null);
      return;
    }

    const checkKey = `${currentUser.uid}:${inviteCode}`;
    if (authDeepLinkCheckedRef.current === checkKey) return;
    authDeepLinkCheckedRef.current = checkKey;

    let cancelled = false;
    (async () => {
      try {
        const inviteSnap = await getDoc(doc(db, 'library_invites', inviteCode));
        if (cancelled) return;
        if (inviteSnap.exists()) {
          const data = inviteSnap.data() as { groupId?: string; name?: string; inviteCode?: string };
          if (data.groupId) {
            setPendingJoinGroup({
              groupId: data.groupId,
              name: data.name || 'Espace partagé',
              inviteCode: (data.inviteCode || inviteCode).toUpperCase(),
              ...(pending?.setlistId ? { setlistId: pending.setlistId } : {}),
              ...(pending?.songId ? { songId: pending.songId } : {})
            });
          }
        }
      } catch (e) {
        console.warn('Authenticated invite deep-link lookup note:', e);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authLoading, isGuest, needsLibraryOnboarding, currentUser?.uid, allGroups, currentGroup?.id]);

  const libraryMemberDocsRef = useRef<UserProfile[]>([]);
  const resolvedUserProfilesRef = useRef<Record<string, Partial<UserProfile>>>({});
  const backfilledMemberKeysRef = useRef<Set<string>>(new Set());
  const fetchedUserLookupKeysRef = useRef<Set<string>>(new Set());

  const reconcileLibraryMembers = useCallback((
    snapDocs: UserProfile[],
    group: Group | null,
    user: UserProfile | null
  ): UserProfile[] => {
    const targetGroupId = group?.id;
    if (!targetGroupId || !user?.uid) return [];

    const byUid = new Map<string, UserProfile>();
    for (const docItem of snapDocs) {
      const resolvedAccesses = resolveMemberAccesses(group, docItem.uid, docItem.role, docItem.accesses);
      byUid.set(docItem.uid, {
        ...docItem,
        displayName: formatMemberDisplayName(docItem, 'Musicien'),
        accesses: resolvedAccesses,
        role: accessesToLegacyRole(resolvedAccesses)
      });
    }

    const expectedUids = Array.from(new Set([
      ...(Array.isArray(group.members) ? group.members : []),
      ...(group.ownerId ? [group.ownerId] : [])
    ])).filter(Boolean);

    const isCurUserAdmin = isMainAppAdmin(user.email) || group.ownerId === user.uid || resolveMemberAccesses(group, user.uid).includes('admin');

    for (const uid of expectedUids) {
      if (byUid.has(uid)) continue;

      const accessesInGroup = resolveMemberAccesses(
        group,
        uid,
        uid === user.uid ? user.role : undefined,
        uid === user.uid ? user.accesses : undefined
      );
      const roleInGroup: UserRole = accessesToLegacyRole(accessesInGroup);

      if (uid === user.uid) {
        const displayName = formatMemberDisplayName(user, 'Musicien');
        byUid.set(uid, {
          uid,
          email: user.email || '',
          displayName,
          firstName: user.firstName,
          lastName: user.lastName,
          phone: user.phone,
          currentGroupId: targetGroupId,
          role: roleInGroup,
          accesses: accessesInGroup
        });

        const backfillKey = `${targetGroupId}:${uid}`;
        if (!backfilledMemberKeysRef.current.has(backfillKey)) {
          backfilledMemberKeysRef.current.add(backfillKey);
          setDoc(doc(db, 'groups', targetGroupId, 'members', uid), stripUndefined({
            uid,
            displayName,
            firstName: user.firstName,
            lastName: user.lastName,
            phone: user.phone,
            role: roleInGroup,
            accesses: accessesInGroup,
            joinedAt: serverTimestamp()
          }), { merge: true }).catch(() => {});
        }
      } else {
        const cachedProfile = resolvedUserProfilesRef.current[uid];
        const fallbackName = cachedProfile?.displayName
          ? formatMemberDisplayName(cachedProfile, `Membre (${uid.slice(0, 6)})`)
          : `Membre (${uid.slice(0, 6)})`;
        byUid.set(uid, {
          uid,
          email: cachedProfile?.email || '',
          displayName: fallbackName,
          firstName: cachedProfile?.firstName,
          lastName: cachedProfile?.lastName,
          phone: cachedProfile?.phone,
          currentGroupId: targetGroupId,
          role: roleInGroup,
          accesses: accessesInGroup
        });

        const lookupKey = `${targetGroupId}:${uid}`;
        if (!fetchedUserLookupKeysRef.current.has(lookupKey)) {
          fetchedUserLookupKeysRef.current.add(lookupKey);
          getDoc(doc(db, 'users', uid)).then((userSnap) => {
            if (!userSnap.exists()) return;
            const uData = userSnap.data() as Partial<UserProfile>;
            const rawFirst = typeof uData.firstName === 'string' ? uData.firstName.trim().slice(0, 80) : undefined;
            const rawLast = typeof uData.lastName === 'string' ? uData.lastName.trim().slice(0, 80) : undefined;
            const rawPhone = typeof uData.phone === 'string' ? sanitizePhoneInput(uData.phone) : undefined;
            const resolvedName = formatMemberDisplayName({
              firstName: rawFirst,
              lastName: rawLast,
              displayName: uData.displayName || uData.email?.split('@')[0],
              email: uData.email
            }, `Membre (${uid.slice(0, 6)})`);
            resolvedUserProfilesRef.current[uid] = {
              displayName: resolvedName,
              firstName: rawFirst,
              lastName: rawLast,
              phone: rawPhone,
              email: uData.email || ''
            };
            setAllUsers(prev => prev.map(item => item.uid === uid ? {
              ...item,
              displayName: resolvedName,
              firstName: rawFirst || item.firstName,
              lastName: rawLast || item.lastName,
              phone: rawPhone || item.phone,
              email: uData.email || item.email
            } : item));

            if (isCurUserAdmin && !backfilledMemberKeysRef.current.has(lookupKey)) {
              backfilledMemberKeysRef.current.add(lookupKey);
              setDoc(doc(db, 'groups', targetGroupId, 'members', uid), stripUndefined({
                uid,
                displayName: resolvedName,
                firstName: rawFirst,
                lastName: rawLast,
                phone: rawPhone,
                role: roleInGroup,
                accesses: accessesInGroup,
                joinedAt: serverTimestamp()
              }), { merge: true }).catch(() => {});
            }
          }).catch(() => {});
        }
      }
    }

    return Array.from(byUid.values());
  }, []);

  const migratedLegacyVocalDocsRef = useRef<Set<string>>(new Set());

  // Synchronisation en temps réel des membres de la bibliothèque active uniquement (isolation stricte)
  useEffect(() => {
    const targetGroupId = currentGroup?.id;
    if (!targetGroupId || !currentUser?.uid || isGuest) {
      libraryMemberDocsRef.current = [];
      setAllUsers([]);
      return;
    }

    const membersPath = `groups/${targetGroupId}/members`;
    const unsubMembers = onSnapshot(query(collection(db, 'groups', targetGroupId, 'members'), limit(SYNC_SOFT_CAPS.members)), (snap) => {
      const mList: UserProfile[] = [];
      const curAccesses = resolveMemberAccesses(currentGroup, currentUser.uid, currentUser.role, currentUser.accesses);
      const canEditOtherMembers =
        isSuperAdmin ||
        currentGroup.ownerId === currentUser.uid ||
        curAccesses.includes('admin') ||
        curAccesses.includes('membre');

      snap.forEach(d => {
        const data = d.data() as Partial<UserProfile>;
        const uid = data.uid || d.id;
        const cached = resolvedUserProfilesRef.current[uid];
        const rawFirst = typeof data.firstName === 'string' ? data.firstName.trim().slice(0, 80) : cached?.firstName;
        const rawLast = typeof data.lastName === 'string' ? data.lastName.trim().slice(0, 80) : cached?.lastName;
        const rawPhone = typeof data.phone === 'string' ? sanitizePhoneInput(data.phone) : cached?.phone;
        const email = data.email || cached?.email || (uid === currentUser.uid ? currentUser.email : '');
        const rawVocalRoles = Array.isArray(data.vocalRoles)
          ? data.vocalRoles.filter((x): x is string => typeof x === 'string')
          : undefined;
        const splitVocal = splitLegacyVocalRolesAndTessitura(rawVocalRoles, data.vocalProfile);

        if (splitVocal.migrated) {
          const dedupeKey = `${targetGroupId}::${uid}`;
          const canWriteDoc = uid === currentUser.uid || canEditOtherMembers;
          if (canWriteDoc && !migratedLegacyVocalDocsRef.current.has(dedupeKey)) {
            migratedLegacyVocalDocsRef.current.add(dedupeKey);
            updateDoc(doc(db, 'groups', targetGroupId, 'members', uid), {
              vocalRoles: splitVocal.vocalRoles,
              vocalProfile: splitVocal.vocalProfile,
              updatedAt: serverTimestamp()
            }).catch(() => {});
          }
        }

        mList.push({
          uid,
          email,
          firstName: rawFirst || undefined,
          lastName: rawLast || undefined,
          phone: rawPhone || undefined,
          displayName: formatMemberDisplayName({
            firstName: rawFirst,
            lastName: rawLast,
            displayName: data.displayName || cached?.displayName,
            email
          }, 'Musicien'),
          currentGroupId: targetGroupId,
          role: (data.role as UserRole) || 'member',
          accesses: Array.isArray(data.accesses) ? normalizeAccessList(data.accesses) : undefined,
          instruments: Array.isArray(data.instruments) ? data.instruments.filter((x): x is string => typeof x === 'string') : undefined,
          vocalRoles: rawVocalRoles !== undefined ? splitVocal.vocalRoles : undefined,
          regieRoles: Array.isArray(data.regieRoles) ? data.regieRoles.filter((x): x is string => typeof x === 'string') : undefined,
          vocalProfile: splitVocal.vocalProfile
        });
      });
      libraryMemberDocsRef.current = mList;
      setAllUsers(reconcileLibraryMembers(mList, currentGroup, currentUser));
    }, (err) => {
      if (err?.code !== 'unavailable') {
        console.warn('Library members snapshot note:', membersPath, err.message);
      }
      setAllUsers(reconcileLibraryMembers(libraryMemberDocsRef.current, currentGroup, currentUser));
    });

    return () => unsubMembers();
  }, [currentGroup?.id, currentUser?.uid, currentUser?.email, isGuest, reconcileLibraryMembers]);

  // Réconciliation immédiate si currentGroup.members ou memberRoles change sans recréer le listener Firestore
  useEffect(() => {
    if (!currentGroup?.id || !currentUser?.uid || isGuest) return;
    setAllUsers(reconcileLibraryMembers(libraryMemberDocsRef.current, currentGroup, currentUser));
  }, [currentGroup, currentUser, isGuest, reconcileLibraryMembers]);

  // Synchronisation en temps réel de la base de données dédiée de la bibliothèque active (/groups/{groupId}/...)
  useEffect(() => {
    const targetGroupId = currentGroup?.id;
    songsServerReadyGroupRef.current = null;
    setlistsServerReadyGroupRef.current = null;
    cleanedOrphansGroupRef.current = null;
    setLibrarySyncError(null);

    if (!targetGroupId || (!currentUser?.uid && !isGuest)) {
      setSongs([]);
      setSetlists([]);
      setSetlistHistory([]);
      setCustomPads([]);
      setPlanningTeams([]);
      setPlanningLocations([]);
      setPlanningAvailabilities([]);
      setPlanningAssignments([]);
      setMemberGroups([]);
      setPlanningTeamsSyncedGroupId(null);
      setMemberGroupsSyncedGroupId(null);
      setSelectedSong(null);
      setSelectedSetlist(null);
      return;
    }

    setPlanningTeamsSyncedGroupId(null);
    setMemberGroupsSyncedGroupId(null);
    setMemberGroups([]);

    if (!isGuest) {
      // Hydratation immédiate depuis le cache local isolé de CETTE bibliothèque avant réponse Firestore

      const cachedSongs = loadLibraryLocalCache<Song>(`songbook_cached_songs_${targetGroupId}`);
      const cachedSetlists = loadLibraryLocalCache<Setlist>(`songbook_cached_setlists_${targetGroupId}`);
      const cachedHistory = loadLibraryLocalCache<SetlistHistoryRecord>(`songbook_cached_setlist_history_${targetGroupId}`);
      const cachedPads = loadLibraryLocalCache<CustomPad>(`songbook_cached_custom_pads_${targetGroupId}`);
      const cachedPlanningTeams = loadLibraryLocalCache<PlanningTeam>(`songbook_cached_planning_teams_${targetGroupId}`);
      const cachedPlanningLocations = loadLibraryLocalCache<PlanningLocation>(`songbook_cached_planning_locations_${targetGroupId}`);
      const cachedPlanningAvail = loadLibraryLocalCache<PlanningAvailability>(`songbook_cached_planning_avail_${targetGroupId}`);
      const cachedPlanningAssign = loadLibraryLocalCache<PlanningAssignment>(`songbook_cached_planning_assign_${targetGroupId}`);

      songsRef.current = cachedSongs;
      setlistsRef.current = cachedSetlists;
      setSongs(cachedSongs);
      setSetlists(cachedSetlists);
      setSetlistHistory(cachedHistory);
      setCustomPads(cachedPads);
      setPlanningTeams(cachedPlanningTeams);
      setPlanningLocations(cachedPlanningLocations);
      setPlanningAvailabilities(cachedPlanningAvail);
      setPlanningAssignments(cachedPlanningAssign);
      setSelectedSong(cachedSongs[0] || null);
      setSelectedSetlist(null);
    }

    const reconcileOrphanedSetlistSongs = () => {
      if (isGuest) return;
      if (
        songsServerReadyGroupRef.current !== targetGroupId ||
        setlistsServerReadyGroupRef.current !== targetGroupId ||
        cleanedOrphansGroupRef.current === targetGroupId
      ) {
        return;
      }
      // Guard: never strip every songId from every setlist if songs unexpectedly came back empty.
      if (songsRef.current.length === 0) return;
      cleanedOrphansGroupRef.current = targetGroupId;

      const existingSongIds = new Set(songsRef.current.map(s => s.id));
      const dirtySetlists = setlistsRef.current.filter(st =>
        st.songIds.some(sId => !existingSongIds.has(sId))
      );
      if (dirtySetlists.length === 0) return;

      const cleanedMap = new Map<string, string[]>();
      dirtySetlists.forEach(st => {
        cleanedMap.set(st.id, st.songIds.filter(sId => existingSongIds.has(sId)));
      });

      const nextSetlists = setlistsRef.current.map(st =>
        cleanedMap.has(st.id) ? { ...st, songIds: cleanedMap.get(st.id)! } : st
      );
      setlistsRef.current = nextSetlists;
      setSetlists(nextSetlists);
      setSelectedSetlist(prev => {
        if (!prev) return null;
        return cleanedMap.has(prev.id)
          ? { ...prev, songIds: cleanedMap.get(prev.id)! }
          : prev;
      });

      dirtySetlists.forEach(st => {
        const cleanedIds = cleanedMap.get(st.id)!;
        updateDoc(doc(db, 'groups', targetGroupId, 'setlists', st.id), { songIds: cleanedIds }).catch(() => {});
      });
    };

    // 1. Sync Songs from /groups/{groupId}/songs
    const unsubSongs = onSnapshot(query(collection(db, 'groups', targetGroupId, 'songs'), limit(SYNC_SOFT_CAPS.songs)), (snapshot) => {
      const deletedIds = isGuest ? new Set<string>() : getDeletedSongIds();
      const loadedSongs: Song[] = [];
      snapshot.forEach((d) => {
        const raw = { ...d.data(), id: d.id, groupId: targetGroupId } as Song;
        if (deletedIds.has(raw.id)) return;
        const resolvedLanguage = (raw.language && raw.language.trim())
          ? raw.language
          : detectSongLanguage(raw.title, raw.contentChordPro || raw.content);
        loadedSongs.push({ ...raw, language: resolvedLanguage });
      });

      // Do not overwrite hydrated local songs with an empty fromCache snapshot before server responds.
      if (
        snapshot.metadata.fromCache &&
        loadedSongs.length === 0 &&
        songsRef.current.some(s => s.groupId === targetGroupId)
      ) {
        return;
      }

      songsRef.current = loadedSongs;
      setSongs(loadedSongs);

      const pendingSongLink = pendingDeepLinkRef.current;
      const inviteMatchesForSong = !pendingSongLink?.inviteCode || currentGroup?.inviteCode?.toUpperCase() === pendingSongLink.inviteCode.toUpperCase();
      let handledDeepLinkSong = false;
      if (pendingSongLink && !pendingSongLink.setlistId && pendingSongLink.songId && inviteMatchesForSong) {
        const deepLinkedSong = loadedSongs.find(s => s.id === pendingSongLink.songId);
        if (deepLinkedSong) {
          pendingDeepLinkRef.current = null;
          setSelectedSong(deepLinkedSong);
          setActiveTabState('stage');
          handledDeepLinkSong = true;
        } else if (!snapshot.metadata.fromCache) {
          pendingDeepLinkRef.current = null;
        }
      }

      if (!handledDeepLinkSong) {
        setSelectedSong(prev => {
          if (prev && loadedSongs.some(s => s.id === prev.id)) {
            return loadedSongs.find(s => s.id === prev.id) || prev;
          }
          return loadedSongs[0] || null;
        });
      }

      if (!snapshot.metadata.fromCache) {
        setLibrarySyncError(null);
        songsServerReadyGroupRef.current = targetGroupId;
        reconcileOrphanedSetlistSongs();
      }
    }, (error) => {
      if (error?.code !== 'unavailable') {
        logFirestoreError(error, OperationType.LIST, `groups/${targetGroupId}/songs`);
        const msg = getFirestoreReadErrorMessage(error);
        if (msg) {
          setLibrarySyncError(msg);
          showNotification({
            title: 'Erreur de chargement des chants',
            message: msg,
            type: 'error',
            duration: 8000
          });
        }
      }
    });

    // 2. Sync Setlists from /groups/{groupId}/setlists
    hasSetlistsBaselineGroupRef.current = null;
    const unsubSetlists = onSnapshot(query(collection(db, 'groups', targetGroupId, 'setlists'), limit(SYNC_SOFT_CAPS.setlists)), (snapshot) => {
      const deletedSetlistIds = isGuest ? new Set<string>() : getDeletedSetlistIds();
      const loadedSetlists: Setlist[] = [];
      snapshot.forEach((d) => {
        if (!deletedSetlistIds.has(d.id)) {
          loadedSetlists.push({ ...d.data(), id: d.id, groupId: targetGroupId } as Setlist);
        }
      });

      if (
        snapshot.metadata.fromCache &&
        loadedSetlists.length === 0 &&
        setlistsRef.current.some(st => st.groupId === targetGroupId)
      ) {
        return;
      }

      const activeUid = !isGuest ? (currentUser?.uid || auth.currentUser?.uid || null) : null;
      const hasBaseline = hasSetlistsBaselineGroupRef.current === targetGroupId;
      const { changesToReset, nextSeenKeyVersions } = detectSetlistKeyChanges({
        prevSetlists: setlistsRef.current,
        nextSetlists: loadedSetlists,
        songs: songsRef.current,
        personalCapos: personalCaposRef.current,
        personalKeys: personalKeysRef.current,
        seenKeyVersions: seenKeyVersionsRef.current,
        currentUid: activeUid,
        hasBaseline
      });
      hasSetlistsBaselineGroupRef.current = targetGroupId;
      persistSeenKeyVersions(nextSeenKeyVersions, activeUid);

      setlistsRef.current = loadedSetlists;
      setSetlists(loadedSetlists);

      if (changesToReset.length > 0) {
        void resetPersonalModulationsForKeys(changesToReset.map(c => c.storageKey));
        changesToReset.slice(0, 3).forEach(change => {
          const byLabel = change.updatedByName ? ` par ${change.updatedByName}` : '';
          const keyLabel = change.newKey ? ` en ${change.newKey}` : '';
          showNotification({
            title: 'Tonalité modifiée en setlist',
            message: `« ${change.songTitle} » passé${keyLabel}${byLabel} — capodastre et transposition personnelle réinitialisés.`,
            type: 'info',
            duration: 5500
          });
        });
      }

      const pendingSetlistLink = pendingDeepLinkRef.current;
      const inviteMatchesForSetlist = !pendingSetlistLink?.inviteCode || currentGroup?.inviteCode?.toUpperCase() === pendingSetlistLink.inviteCode.toUpperCase();
      if (pendingSetlistLink && pendingSetlistLink.setlistId && inviteMatchesForSetlist) {
        const deepLinkedSetlist = loadedSetlists.find(st => st.id === pendingSetlistLink.setlistId);
        if (deepLinkedSetlist) {
          pendingDeepLinkRef.current = null;
          setSelectedSetlist(deepLinkedSetlist);
          setSelectedPlanningTargetId(deepLinkedSetlist.id);
          setActiveTabState('setlists');
        } else if (!snapshot.metadata.fromCache) {
          pendingDeepLinkRef.current = null;
        }
      } else {
        setSelectedSetlist(prev => prev ? (loadedSetlists.find(st => st.id === prev.id) || null) : null);
      }

      if (!snapshot.metadata.fromCache) {
        setlistsServerReadyGroupRef.current = targetGroupId;
        reconcileOrphanedSetlistSongs();
      }
    }, (error) => {
      if (error?.code !== 'unavailable') {
        logFirestoreError(error, OperationType.LIST, `groups/${targetGroupId}/setlists`);
        const msg = getFirestoreReadErrorMessage(error);
        if (msg) {
          setLibrarySyncError(msg);
          showNotification({
            title: 'Erreur de chargement des setlists',
            message: msg,
            type: 'error',
            duration: 8000
          });
        }
      }
    });

    // 3. Sync Setlist History from /groups/{groupId}/setlist_history (members only, bounded to 120 most recent)
    let unsubHistory: (() => void) | null = null;
    if (!isGuest) {
      unsubHistory = onSnapshot(
        query(collection(db, 'groups', targetGroupId, 'setlist_history'), orderBy('date', 'desc'), limit(120)),
        (snapshot) => {
          const deletedHistoryIds = getDeletedHistoryIds();
          const loadedHistory: SetlistHistoryRecord[] = [];
          snapshot.forEach((d) => {
            if (!deletedHistoryIds.has(d.id)) {
              loadedHistory.push({ ...d.data(), id: d.id, groupId: targetGroupId } as SetlistHistoryRecord);
            }
          });
          setSetlistHistory(loadedHistory.sort((a, b) => (b.date || '').localeCompare(a.date || '')));
        },
        (error) => {
          if (error?.code !== 'unavailable') {
            console.warn('Firestore library setlist history snapshot notice:', error.message);
          }
        }
      );
    } else {
      setSetlistHistory([]);
    }

    // 4. Sync Custom Audio Pads from /groups/{groupId}/custom_pads
    const unsubPads = onSnapshot(query(collection(db, 'groups', targetGroupId, 'custom_pads'), limit(SYNC_SOFT_CAPS.customPads)), (snapshot) => {
      const loadedPads: CustomPad[] = [];
      snapshot.forEach((d) => {
        const pad = { ...d.data(), id: d.id, groupId: targetGroupId } as CustomPad;
        loadedPads.push(pad);
        if (!isGuest) {
          saveCustomPadToIndexedDB(pad).catch(() => {});
        }
      });
      setCustomPads(loadedPads);
    }, (error) => {
      if (error?.code !== 'unavailable') {
        console.warn('Firestore custom pads snapshot notice:', error.message);
      }
      if (!isGuest) {
        getAllCustomPadsFromIndexedDB(targetGroupId).then(cached => {
          if (cached && cached.length > 0) {
            setCustomPads(cached);
          }
        }).catch(() => {});
      }
    });

    // 5. Sync Planning & Member Groups collections (members only)
    let unsubPlanningTeams: (() => void) | null = null;
    let unsubPlanningLocations: (() => void) | null = null;
    let unsubPlanningAvail: (() => void) | null = null;
    let unsubPlanningAssign: (() => void) | null = null;
    let unsubAvailabilityReqs: (() => void) | null = null;
    let cancelledMemberGroups = false;

    if (!isGuest && currentUser?.uid) {
      unsubPlanningTeams = onSnapshot(collection(db, 'groups', targetGroupId, 'planning_teams'), (snapshot) => {
        const list: PlanningTeam[] = [];
        snapshot.forEach((d) => {
          list.push({ ...d.data(), id: d.id, groupId: targetGroupId } as PlanningTeam);
        });
        setPlanningTeams(list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fr')));
        if (!snapshot.metadata.fromCache) {
          setPlanningTeamsSyncedGroupId(targetGroupId);
        }
      }, (error) => {
        if (error?.code !== 'unavailable') {
          console.warn('Firestore planning teams snapshot notice:', error.message);
        }
      });

      unsubPlanningLocations = onSnapshot(collection(db, 'groups', targetGroupId, 'planning_locations'), (snapshot) => {
        const list: PlanningLocation[] = [];
        snapshot.forEach((d) => {
          list.push({ ...d.data(), id: d.id, groupId: targetGroupId } as PlanningLocation);
        });
        setPlanningLocations(list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fr')));
      }, (error) => {
        if (error?.code !== 'unavailable') {
          console.warn('Firestore planning locations snapshot notice:', error.message);
        }
      });

      // Rolling 90-day lookback window keeps active planning + recent history synced without unbounded reads
      const windowStart = new Date();
      windowStart.setDate(windowStart.getDate() - 90);
      const planningWindowStart = `${windowStart.getFullYear()}-${String(windowStart.getMonth() + 1).padStart(2, '0')}-${String(windowStart.getDate()).padStart(2, '0')}`;

      unsubPlanningAvail = onSnapshot(
        query(collection(db, 'groups', targetGroupId, 'planning_availabilities'), where('date', '>=', planningWindowStart), limit(500)),
        (snapshot) => {
          const list: PlanningAvailability[] = [];
          snapshot.forEach((d) => {
            list.push({ ...d.data(), id: d.id, groupId: targetGroupId } as PlanningAvailability);
          });
          setPlanningAvailabilities(list);
        },
        (error) => {
          if (error?.code !== 'unavailable') {
            console.warn('Firestore planning availabilities snapshot notice:', error.message);
          }
        }
      );

      unsubPlanningAssign = onSnapshot(
        query(collection(db, 'groups', targetGroupId, 'planning_assignments'), where('date', '>=', planningWindowStart), limit(300)),
        (snapshot) => {
          const list: PlanningAssignment[] = [];
          snapshot.forEach((d) => {
            list.push(applySlotResponses({ ...d.data(), id: d.id, groupId: targetGroupId } as PlanningAssignment));
          });
          setPlanningAssignments(list.sort((a, b) => (a.date || '').localeCompare(b.date || '')));
        },
        (error) => {
          if (error?.code !== 'unavailable') {
            console.warn('Firestore planning assignments snapshot notice:', error.message);
          }
        }
      );

      unsubAvailabilityReqs = onSnapshot(
        query(collection(db, 'groups', targetGroupId, 'availability_requests'), limit(50)),
        (snapshot) => {
          const list: AvailabilityRequest[] = [];
          snapshot.forEach((d) => {
            list.push({ ...d.data(), id: d.id, groupId: targetGroupId } as AvailabilityRequest);
          });
          setAvailabilityRequests(
            list.sort((a, b) => (b.dates?.[0] || '').localeCompare(a.dates?.[0] || ''))
          );
        },
        (error) => {
          if (error?.code !== 'unavailable') {
            console.warn('Firestore availability requests snapshot notice:', error.message);
          }
        }
      );

      getDocs(collection(db, 'groups', targetGroupId, 'member_groups'))
        .then((snapshot) => {
          if (cancelledMemberGroups) return;
          const list: MemberGroup[] = [];
          snapshot.forEach((d) => {
            list.push({ ...d.data(), id: d.id, groupId: targetGroupId } as MemberGroup);
          });
          setMemberGroups(list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fr')));
          setMemberGroupsSyncedGroupId(targetGroupId);
        })
        .catch((error) => {
          if (error?.code !== 'unavailable') {
            console.warn('Firestore member groups fetch notice:', error.message);
          }
        });
    } else {
      setPlanningTeams([]);
      setPlanningLocations([]);
      setPlanningAvailabilities([]);
      setPlanningAssignments([]);
      setAvailabilityRequests([]);
      setMemberGroups([]);
      setPlanningTeamsSyncedGroupId(null);
      setMemberGroupsSyncedGroupId(null);
    }

    return () => {
      unsubSongs();
      unsubSetlists();
      if (unsubHistory) unsubHistory();
      unsubPads();
      if (unsubPlanningTeams) unsubPlanningTeams();
      if (unsubPlanningLocations) unsubPlanningLocations();
      if (unsubPlanningAvail) unsubPlanningAvail();
      if (unsubPlanningAssign) unsubPlanningAssign();
      if (unsubAvailabilityReqs) unsubAvailabilityReqs();
      cancelledMemberGroups = true;
    };
  }, [currentGroup?.id, currentUser?.uid, isGuest]);

  // Sync user notification read state, preferences & latest changelog entries
  useEffect(() => {
    if (isGuest || !currentUser?.uid) {
      setReadNotificationIds([]);
      setHasNotificationStateDoc(false);
      setDashboardChangelogEntries([]);
      setRecentRoadmapItems([]);
      setAssignmentChanges([]);
      setNotificationPreferences(DEFAULT_NOTIFICATION_PREFERENCES);
      deliveredNativeIdsRef.current = [];
      hasSeededNativeIdsRef.current = false;
      return;
    }
    const uid = currentUser.uid;
    setNativeNotificationPermission(getNativeNotificationPermission());
    setNotificationPreferences(loadLocalNotificationPrefs(uid));
    deliveredNativeIdsRef.current = loadDeliveredNativeIds(uid);
    hasSeededNativeIdsRef.current = deliveredNativeIdsRef.current.length > 0;

    if (typeof window !== 'undefined') {
      try {
        const cached = safeStorageGet(`melobook_read_notifs_${uid}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed)) {
            setReadNotificationIds(parsed.filter((x): x is string => typeof x === 'string').slice(0, 200));
          }
        }
      } catch {}
    }

    const stateRef = doc(db, 'users', uid, 'notification_state', 'inbox');
    const unsubNotifState = onSnapshot(
      stateRef,
      (snap) => {
        if (snap.exists()) {
          setHasNotificationStateDoc(true);
          const data = snap.data() as { readIds?: unknown; preferences?: unknown };
          const ids = Array.isArray(data?.readIds)
            ? data.readIds.filter((x): x is string => typeof x === 'string').slice(0, 200)
            : [];
          setReadNotificationIds(ids);
          if (typeof window !== 'undefined') {
            try {
              safeStorageSet(`melobook_read_notifs_${uid}`, JSON.stringify(ids));
            } catch {}
          }
          if (data?.preferences) {
            const cleanPrefs = sanitizeNotificationPreferences(data.preferences);
            setNotificationPreferences(cleanPrefs);
            saveLocalNotificationPrefs(uid, cleanPrefs);
          }
        } else {
          setHasNotificationStateDoc(false);
        }
      },
      (error) => {
        if (error?.code !== 'unavailable' && error?.code !== 'permission-denied') {
          console.warn('Firestore notification state snapshot notice:', error.message);
        }
      }
    );

    const unsubChangelog = subscribeChangelogEntries((entries) => {
      setDashboardChangelogEntries(entries);
    });

    const loadRecentRoadmapIfStale = () => {
      const now = Date.now();
      if (now - lastRoadmapFetchAtRef.current < 10 * 60 * 1000) return;
      lastRoadmapFetchAtRef.current = now;
      fetchRecentRoadmapItems(25).then((items) => {
        if (items.length > 0) setRecentRoadmapItems(items);
      });
    };
    loadRecentRoadmapIfStale();

    const tickInterval = window.setInterval(() => {
      if (!document.hidden) {
        setNotificationNowMs(Date.now());
      }
    }, 5 * 60 * 1000);

    const onVisibility = () => {
      if (!document.hidden) {
        setNotificationNowMs(Date.now());
        setNativeNotificationPermission(getNativeNotificationPermission());
        loadRecentRoadmapIfStale();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      unsubNotifState();
      unsubChangelog();
      window.clearInterval(tickInterval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [currentUser?.uid, isGuest]);

  // Detect schedule/location/setlist changes on upcoming assigned events
  useEffect(() => {
    const uid = currentUser?.uid;
    const groupId = currentGroup?.id;
    if (isGuest || !uid || !groupId) {
      setAssignmentChanges([]);
      return;
    }
    const existingChanges = loadAssignmentChanges(uid, groupId);
    if (planningAssignments.length === 0) {
      setAssignmentChanges(existingChanges);
      return;
    }
    const prevSnaps = loadAssignmentSnapshots(uid, groupId);
    const { nextSnapshots, changes } = diffUpcomingAssignmentChanges({
      assignments: planningAssignments,
      uid,
      todayIso: getTodayIsoDate(),
      prevSnapshots: prevSnaps,
    });
    saveAssignmentSnapshots(uid, groupId, nextSnapshots);
    if (changes.length > 0) {
      const existingIds = new Set(existingChanges.map((c) => c.id));
      const merged = [...changes.filter((c) => !existingIds.has(c.id)), ...existingChanges].slice(0, 30);
      saveAssignmentChanges(uid, groupId, merged);
      setAssignmentChanges(merged);
    } else {
      setAssignmentChanges(existingChanges);
    }
  }, [currentUser?.uid, currentGroup?.id, isGuest, planningAssignments]);

  // Synchronisation en temps réel des bibliothèques (toutes pour l'Admin Suprême, sinon celles dont l'utilisateur est membre)
  useEffect(() => {
    if (!currentUser?.uid || !auth.currentUser || isGuest) {
      return;
    }

    const qGroups = isSuperAdmin
      ? query(collection(db, 'groups'))
      : query(collection(db, 'groups'), where('members', 'array-contains', currentUser.uid));

    const unsubGroups = onSnapshot(qGroups, (snapshot) => {
      const loadedGroups: Group[] = [];
      snapshot.forEach((d) => {
        loadedGroups.push({ ...d.data(), id: d.id } as Group);
      });
      setAllGroups(loadedGroups);

      setCurrentGroup(prev => {
        const targetId = prev?.id || (typeof window !== 'undefined' ? safeStorageGet('songbook_current_group_id') : null);
        const match = targetId ? loadedGroups.find(g => g.id === targetId) : undefined;
        if (match) {
          return match;
        }
        return loadedGroups[0] || null;
      });
    }, (err) => {
      if (err?.code !== 'unavailable') {
        console.warn('Groups sync error:', err.message);
      }
    });

    return () => unsubGroups();
  }, [currentUser?.uid, isGuest, isSuperAdmin]);

  const {
    appBranding,
    saveAppBranding,
    resetAppBranding,
    openGraphConfig,
    saveOpenGraphConfig,
    resetOpenGraphConfig,
    memberSkillsConfig,
    saveMemberSkillsConfig,
    saveGroupRegieRolesConfig,
    resetMemberSkillsConfig,
    planningEventTypesConfig,
    savePlanningEventTypesConfig,
    resetPlanningEventTypesConfig,
    navigationMenuConfig,
    saveNavigationMenuConfig,
    resetNavigationMenuConfig,
    songCategoriesConfig,
    saveSongCategoriesConfig,
    resetSongCategoriesConfig,
  } = useAppConfigs({
    currentUser,
    currentGroup,
    isSuperAdmin,
    blockIfGuest,
    setAllGroups,
    setAllUsers,
    setCurrentGroup,
    showNotification,
  });

  const {
    libraryCustomCategories,
    libraryHiddenCategories,
    createLibraryCategory,
    renameLibraryCategory,
    deleteLibraryCategory,
    restoreDefaultLibraryCategories,
    cleanExcludedTagsFromSongs,
  } = useLibraryCategories({
    blockIfGuest,
    currentGroup,
    permissionsRef,
    setAllGroups,
    setCurrentGroup,
    setSelectedSong,
    setSongs,
    showNotification,
    songCategoriesConfig,
    songs,
  });

  const {
    createSong,
    importSong,
    updateSong,
    autoDetectSongLanguages,
    deleteSong,
    linkSongs,
    unlinkSongs,
    pendingLinkedBpmConflict,
    resolveLinkedBpmConflict,
    cancelLinkedBpmConflict,
    createLanguageVersion,
    createSetlist,
    updateSetlist,
    deleteSetlist,
    updateSetlistSongOverride,
    removeSetlistSongOverride,
    recordSetlistHistory,
    updateSetlistHistory,
    deleteSetlistHistory,
  } = useSongAndSetlistActions({
    blockIfGuest,
    currentGroup,
    currentUser,
    permissionsRef,
    planningAssignments,
    recordSeenKeyVersion,
    resetPersonalModulationsForKeys,
    selectedSetlist,
    selectedSong,
    setPlanningAssignments,
    setSelectedSetlist,
    setSelectedSong,
    setSetlistHistory,
    setSetlists,
    setSongs,
    setlistHistory,
    setlists,
    setlistsRef,
    showNotification,
    songCategoriesConfig,
    songs,
    songsRef,
  });

  // Gestion de planning Actions (scopées dans /groups/{groupId}/planning_*)
  const {
    createPlanningTeam,
    updatePlanningTeam,
    deletePlanningTeam,
    createPlanningLocation,
    updatePlanningLocation,
    deletePlanningLocation,
    setPlanningAvailability,
    deletePlanningAvailability,
    savePlanningAssignment,
    deletePlanningAssignment,
    linkSetlistToAssignment,
    unlinkSetlistFromAssignment,
    openPlanningForSetlist,
    createAvailabilityRequest,
    deleteAvailabilityRequest,
    respondToPlanningSlot,
  } = usePlanningActions({
    allUsers,
    availabilityRequests,
    blockIfGuest,
    currentGroup,
    currentUser,
    planningAssignments,
    planningAvailabilities,
    planningLocations,
    planningTeams,
    setActiveTab,
    setAvailabilityRequests,
    setPlanningAssignments,
    setPlanningAvailabilities,
    setPlanningLocations,
    setPlanningTeams,
    setSelectedPlanningTargetId,
    setlists,
    setlistsRef,
    showNotification,
    updateSetlist,
  });

  const memberNotifications = useMemo(() => {
    if (isGuest || !currentUser?.uid) return [];
    return buildMemberNotifications({
      uid: currentUser.uid,
      nowMs: notificationNowMs,
      assignments: planningAssignments,
      availabilities: planningAvailabilities,
      availabilityRequests,
      teams: planningTeams,
      setlists,
      songs,
      changelogEntries: dashboardChangelogEntries,
      readIds: readNotificationIds,
      preferences: notificationPreferences,
      assignmentChanges,
      roadmapItems: recentRoadmapItems
    });
  }, [
    isGuest,
    currentUser?.uid,
    notificationNowMs,
    planningAssignments,
    planningAvailabilities,
    availabilityRequests,
    planningTeams,
    setlists,
    songs,
    dashboardChangelogEntries,
    readNotificationIds,
    notificationPreferences,
    assignmentChanges,
    recentRoadmapItems
  ]);

  const unreadNotificationsCount = useMemo(
    () => memberNotifications.filter(n => n.unread).length,
    [memberNotifications]
  );

  // Dispatch native Service Worker notifications for new unread items without backlog spam
  useEffect(() => {
    const uid = currentUser?.uid;
    if (isGuest || !uid || memberNotifications.length === 0) return;
    if (!hasSeededNativeIdsRef.current) {
      hasSeededNativeIdsRef.current = true;
      const seedIds = memberNotifications.map((n) => n.id).slice(0, 200);
      deliveredNativeIdsRef.current = seedIds;
      saveDeliveredNativeIds(uid, seedIds);
      return;
    }
    if (nativeNotificationPermission !== 'granted' || !notificationPreferences.nativeEnabled) {
      return;
    }
    const toDispatch = pickNativeNotificationsToDispatch({
      items: memberNotifications,
      deliveredIds: deliveredNativeIdsRef.current,
      preferences: notificationPreferences,
      maxBatch: 3,
    });
    if (toDispatch.length === 0) return;

    const nextDelivered = [...toDispatch.map((n) => n.id), ...deliveredNativeIdsRef.current].slice(0, 200);
    deliveredNativeIdsRef.current = nextDelivered;
    saveDeliveredNativeIds(uid, nextDelivered);

    for (const item of toDispatch) {
      void showNativeNotification({
        id: item.id,
        title: item.title,
        body: item.description,
        targetTab: item.targetTab,
        targetSetlistId: item.targetSetlistId,
        targetSongId: item.targetSongId,
        targetPlanningId: item.targetPlanningId,
        targetRoadmapItemId: item.targetRoadmapItemId,
      });
    }
  }, [currentUser?.uid, isGuest, memberNotifications, nativeNotificationPermission, notificationPreferences]);

  const persistNotificationInboxState = useCallback(async (params: {
    readIds?: string[];
    preferences?: MemberNotificationPreferences;
  }) => {
    const uid = currentUser?.uid;
    if (!uid || isGuest) return;
    const nextReadIds = Array.from(new Set((params.readIds ?? readNotificationIds).filter(Boolean))).slice(0, 200);
    const nextPrefs = sanitizeNotificationPreferences(params.preferences ?? notificationPreferences);

    if (params.readIds) {
      setReadNotificationIds(nextReadIds);
      if (typeof window !== 'undefined') {
        try {
          safeStorageSet(`melobook_read_notifs_${uid}`, JSON.stringify(nextReadIds));
        } catch {}
      }
    }
    if (params.preferences) {
      setNotificationPreferences(nextPrefs);
      saveLocalNotificationPrefs(uid, nextPrefs);
    }

    const stateRef = doc(db, 'users', uid, 'notification_state', 'inbox');
    const payloadUpdate = {
      readIds: nextReadIds,
      preferences: nextPrefs,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    try {
      if (hasNotificationStateDoc) {
        await updateDoc(stateRef, payloadUpdate);
      } else {
        await setDoc(stateRef, {
          uid,
          ...payloadUpdate
        });
        setHasNotificationStateDoc(true);
      }
    } catch (e: any) {
      if (e?.code === 'not-found') {
        try {
          await setDoc(stateRef, {
            uid,
            ...payloadUpdate
          });
          setHasNotificationStateDoc(true);
        } catch (err: any) {
          if (err?.code === 'permission-denied') {
            logFirestoreError(err, OperationType.WRITE, `users/${uid}/notification_state/inbox`);
          }
        }
      } else if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.WRITE, `users/${uid}/notification_state/inbox`);
      } else {
        console.warn('Notification state sync notice:', e);
      }
    }
  }, [currentUser?.uid, isGuest, hasNotificationStateDoc, readNotificationIds, notificationPreferences]);

  const markNotificationRead = useCallback(async (notificationId: string) => {
    if (!notificationId || readNotificationIds.includes(notificationId)) return;
    await persistNotificationInboxState({ readIds: [notificationId, ...readNotificationIds] });
  }, [readNotificationIds, persistNotificationInboxState]);

  const markAllNotificationsRead = useCallback(async () => {
    const unreadIds = memberNotifications.filter(n => n.unread).map(n => n.id);
    if (unreadIds.length === 0) return;
    await persistNotificationInboxState({ readIds: [...unreadIds, ...readNotificationIds] });
  }, [memberNotifications, readNotificationIds, persistNotificationInboxState]);

  const updateNotificationPreferences = useCallback(async (patch: Partial<MemberNotificationPreferences>) => {
    const merged = sanitizeNotificationPreferences({
      ...notificationPreferences,
      ...patch,
      categories: {
        ...notificationPreferences.categories,
        ...(patch.categories || {}),
      },
    });
    await persistNotificationInboxState({ preferences: merged });
  }, [notificationPreferences, persistNotificationInboxState]);

  const enableNativeNotifications = useCallback(async () => {
    const perm = await requestNativeNotificationPermission();
    setNativeNotificationPermission(perm);
    if (perm === 'granted') {
      await updateNotificationPreferences({ nativeEnabled: true });
      showNotification('Notifications activées sur cet appareil', 'success');
    } else if (perm === 'denied') {
      showNotification('Notifications bloquées par le navigateur', 'warning');
    } else if (perm === 'unsupported') {
      showNotification('Notifications natives non prises en charge sur ce navigateur', 'info');
    }
    return perm;
  }, [updateNotificationPreferences, showNotification]);

  const sendTestNotification = useCallback(async () => {
    const title = 'Notification de test · Melobook';
    const body = 'Vos rappels et alertes sont bien configurés sur cet appareil.';
    showNotification({ title, message: body, type: 'success' });

    const perm = getNativeNotificationPermission();
    setNativeNotificationPermission(perm);
    if (perm === 'granted') {
      const ok = await showNativeNotification({
        id: `test-${Date.now()}`,
        title,
        body,
        targetTab: 'settings',
      });
      if (!ok) {
        showNotification('Notification in-app affichée (envoi système indisponible)', 'info');
      }
    } else if (perm === 'default') {
      showNotification('Activez les notifications du navigateur pour recevoir les alertes système', 'info');
    } else if (perm === 'denied') {
      showNotification('Autorisez les notifications dans les réglages du navigateur pour le test système', 'warning');
    }
  }, [showNotification]);

  const clearRequestedSettingsSection = useCallback(() => {
    setRequestedSettingsSection(null);
  }, []);

  const openNotificationSettings = useCallback(() => {
    setRequestedSettingsSection('notifications');
    setActiveTab('settings');
  }, [setActiveTab]);

  const openDashboardRehearsal = useCallback((setlistId: string, songIndex = 0) => {
    const target = setlists.find(s => s.id === setlistId);
    if (!target) {
      showNotification('Setlist introuvable dans cet espace', 'warning');
      return;
    }
    setSelectedSetlist(target);
    setActiveSetlistIndex(Math.max(0, Math.min(songIndex, Math.max(0, target.songIds.length - 1))));
    setActiveTab('planning');
    setIsLiveSetlistOpen(true);
  }, [setlists, setActiveTab, showNotification]);

  const openDashboardSongInStage = useCallback((songId: string, setlistId?: string | null) => {
    const targetSong = songs.find(s => s.id === songId);
    if (!targetSong) {
      showNotification('Chant introuvable dans cet espace', 'warning');
      return;
    }
    if (setlistId) {
      const targetSetlist = setlists.find(s => s.id === setlistId) || null;
      setSelectedSetlist(targetSetlist);
      if (targetSetlist) {
        const idx = targetSetlist.songIds.indexOf(songId);
        setActiveSetlistIndex(idx >= 0 ? idx : 0);
      }
    } else {
      setSelectedSetlist(null);
    }
    setSelectedSong(targetSong);
    setActiveTab('stage');
  }, [songs, setlists, setActiveTab, showNotification]);

  const handleMemberNotificationAction = useCallback(async (item: MemberNotificationItem) => {
    await markNotificationRead(item.id);
    if (item.targetSongId) {
      const targetSong = songs.find((s) => s.id === item.targetSongId);
      if (targetSong && (item.targetTab === 'stage' || item.targetSetlistId)) {
        openDashboardSongInStage(item.targetSongId, item.targetSetlistId || null);
        return;
      }
      if (targetSong && item.targetTab === 'repertoire') {
        setSelectedSong(targetSong);
        setActiveTab('stage');
        return;
      }
    }
    if (item.targetSetlistId && item.targetTab === 'stage') {
      openDashboardRehearsal(item.targetSetlistId, 0);
      return;
    }
    if (item.targetPlanningId && item.targetTab === 'planning') {
      setSelectedPlanningTargetId(item.targetPlanningId);
      setActiveTab('planning');
      return;
    }
    if (item.targetTab === 'settings') {
      openNotificationSettings();
      return;
    }
    if (item.targetTab) {
      setActiveTab(item.targetTab);
    }
  }, [markNotificationRead, songs, openDashboardSongInStage, openDashboardRehearsal, openNotificationSettings, setActiveTab]);

  // Handle clicks from native Service Worker notifications (both URL params & postMessage)
  useEffect(() => {
    if (typeof window === 'undefined' || isGuest || !currentUser?.uid) return;
    const handlePayload = (data: Record<string, any>) => {
      if (!data) return;
      if (typeof data.notificationId === 'string' && data.notificationId) {
        void markNotificationRead(data.notificationId);
      }
      const tab = data.targetTab as MemberNotificationItem['targetTab'] | undefined;
      if (data.targetSongId && (tab === 'stage' || tab === 'repertoire')) {
        openDashboardSongInStage(String(data.targetSongId), data.targetSetlistId ? String(data.targetSetlistId) : null);
        return;
      }
      if (data.targetSetlistId && tab === 'stage') {
        openDashboardRehearsal(String(data.targetSetlistId), 0);
        return;
      }
      if (data.targetPlanningId && tab === 'planning') {
        setSelectedPlanningTargetId(String(data.targetPlanningId));
        setActiveTab('planning');
        return;
      }
      if (tab === 'settings') {
        openNotificationSettings();
        return;
      }
      if (tab && ['dashboard', 'planning', 'repertoire', 'roadmap', 'changelog'].includes(tab)) {
        setActiveTab(tab);
      }
    };

    const params = new URLSearchParams(window.location.search);
    if (params.has('notifTab') || params.has('notifId')) {
      handlePayload({
        notificationId: params.get('notifId'),
        targetTab: params.get('notifTab'),
        targetSetlistId: params.get('notifSetlist'),
        targetSongId: params.get('notifSong'),
        targetPlanningId: params.get('notifPlanning'),
        targetRoadmapItemId: params.get('notifRoadmap'),
      });
      ['notifId', 'notifTab', 'notifSetlist', 'notifSong', 'notifPlanning', 'notifRoadmap'].forEach((k) =>
        params.delete(k)
      );
      const nextSearch = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`);
    }

    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'NOTIFICATION_CLICK') {
        handlePayload(event.data.data || {});
      }
    };
    navigator.serviceWorker?.addEventListener('message', onSwMessage);
    return () => {
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
    };
  }, [currentUser?.uid, isGuest, markNotificationRead, openDashboardSongInStage, openDashboardRehearsal, openNotificationSettings, setActiveTab]);

  // Helper permission check pour la bibliothèque ciblée
  const isLibraryAdminForGroup = useCallback((group?: Group | null): boolean => {
    if (!group || !currentUser?.uid) return false;
    if (isSuperAdmin) return true;
    return group.ownerId === currentUser.uid || resolveMemberAccesses(group, currentUser.uid).includes('admin');
  }, [currentUser?.uid, isSuperAdmin]);

  // Group / Library Actions (chaque bibliothèque possède sa propre base isolée)
  const {
    createGroup,
    updateGroup,
    deleteGroup,
    assignMembersToGroup,
    joinGroup,
    toggleLibraryGuestMode,
    switchGroup,
    fetchLibraryMembersForSuperAdmin,
    updateGroupMemberAccessesForSuperAdmin,
    updateUserAccesses,
    bulkUpdateUserAccesses,
    updateUserRole,
    bulkUpdateUserRole,
    bulkRemoveMembersFromGroup,
    bulkDeleteUserAccounts,
    updateMemberDirectoryInfo,
    setAdminByEmail,
    removeMemberFromGroup,
    setGroupMembers,
  } = useGroupAndMemberActions({
    allGroups,
    allUsers,
    blockIfGuest,
    currentGroup,
    currentUser,
    isLibraryAdminForGroup,
    isMemberOfLibrary,
    isSuperAdmin,
    libraryMemberDocsRef,
    memberGroups,
    planningTeams,
    reconcileLibraryMembers,
    setAllGroups,
    setAllUsers,
    setCurrentGroup,
    setCurrentUser,
    setCustomPads,
    setMemberGroups,
    setNeedsLibraryOnboarding,
    setPendingJoinGroup,
    setPlanningAssignments,
    setPlanningAvailabilities,
    setPlanningTeams,
    setSelectedPlanningTargetId,
    setSelectedSetlist,
    setSelectedSong,
    setSetlistHistory,
    setSetlists,
    setSongs,
    showNotification,
  });

  const handleSignOut = useCallback(async () => {
    try {
      await signOut(auth);
    } catch (e) {}
    setCurrentUser(null);
    setFirebaseUser(null);
    setNeedsLibraryOnboarding(false);
    setAllGroups([]);
    setCurrentGroup(null);
    setSongs([]);
    setSetlists([]);
    setSetlistHistory([]);
    setCustomPads([]);
    setMemberGroups([]);
    setAllUsers([]);
    setSelectedSong(null);
    setSelectedSetlist(null);
    setAvailabilityRequests([]);
    setReadNotificationIds([]);
    setHasNotificationStateDoc(false);
    setActiveTabState('repertoire');
    clearCachedSessionGroups();
    if (typeof window !== 'undefined') {
      safeStorageRemove('songbook_user');
      safeStorageRemove('songbook_current_group_id');
      safeStorageRemove('songbook_active_tab');
    }
    showNotification('Vous êtes déconnecté', 'info');
  }, [showNotification]);

  // Custom Audio Pad Actions (scopées dans /groups/{groupId}/custom_pads)
  const uploadPadAudio = useCallback(async (file: File): Promise<string> => {
    if (blockIfGuest()) return '';
    const padId = 'pad_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);
    let audioUrl = '';

    try {
      const ext = file.name.split('.').pop() || 'mp3';
      const filename = `${padId}.${ext}`;
      const fileRef = storageRef(storage, `pads/${currentGroup?.id || 'shared'}/${filename}`);
      const snapshot = await uploadBytes(fileRef, file, {
        contentType: file.type || 'audio/mpeg',
        customMetadata: {
          originalName: file.name,
          uploadedAt: new Date().toISOString()
        }
      });
      audioUrl = await getDownloadURL(snapshot.ref);
    } catch (storageErr) {
      console.warn('Firebase Storage upload notice, falling back to data URL:', storageErr);
      audioUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(file);
      });
    }

    return audioUrl;
  }, [currentGroup?.id]);

  const createCustomPad = useCallback(async (padData: Omit<CustomPad, 'id' | 'groupId' | 'createdAt'>): Promise<string> => {
    if (blockIfGuest()) return '';
    const groupId = currentGroup?.id;
    if (!groupId) return '';
    const newId = 'pad_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);

    const newPad: CustomPad = {
      ...padData,
      id: newId,
      groupId,
      createdAt: new Date().toISOString(),
      createdBy: currentUser?.uid || 'anonymous',
      createdByName: currentUser?.displayName || 'Musicien'
    };

    setCustomPads(prev => {
      const updated = [newPad, ...prev.filter(p => p.id !== newId)];
      try {
        safeStorageSet(`songbook_cached_custom_pads_${groupId}`, JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    try {
      await saveCustomPadToIndexedDB(newPad);
    } catch (e) {
      console.warn('IndexedDB pad save notice:', e);
    }

    padAudio.preloadCustomPad(newPad);

    try {
      const docRef = doc(db, 'groups', groupId, 'custom_pads', newId);
      const firestorePayload = { ...newPad };
      if (firestorePayload.audioUrl && firestorePayload.audioUrl.length > 700000) {
        firestorePayload.audioUrl = '';
      }
      await setDoc(docRef, stripUndefined({
        ...firestorePayload,
        createdAt: serverTimestamp()
      }));
    } catch (e) {
      console.warn('Saved custom pad locally (Firestore offline/error):', e);
    }

    return newId;
  }, [currentGroup?.id, currentUser?.uid, currentUser?.displayName]);

  const deleteCustomPad = useCallback(async (id: string): Promise<void> => {
    if (blockIfGuest()) return;
    const groupId = customPads.find(p => p.id === id)?.groupId || currentGroup?.id;
    setCustomPads(prev => prev.filter(p => p.id !== id));
    deleteCustomPadFromIndexedDB(id).catch(() => {});

    if (groupId) {
      try {
        const docRef = doc(db, 'groups', groupId, 'custom_pads', id);
        await deleteDoc(docRef);
      } catch (e) {
        console.warn('Deleted custom pad locally:', e);
      }
    }
  }, [customPads, currentGroup?.id]);

  // Accès cumulables effectifs dans la bibliothèque active
  const effectiveAccesses: AccessPermission[] = useMemo(() => {
    if (isGuest || !currentUser) return ['regie'];
    if (isSuperAdmin) return [...ALL_ACCESSES];
    return resolveMemberAccesses(
      currentGroup,
      currentUser.uid,
      currentUser.role,
      currentUser.accesses
    );
  }, [isGuest, isSuperAdmin, currentUser, currentGroup]);

  const effectiveRole: UserRole = useMemo(() => {
    if (isGuest || !currentUser) return 'viewer';
    return accessesToLegacyRole(effectiveAccesses);
  }, [isGuest, currentUser, effectiveAccesses]);

  const effectiveUser = useMemo<UserProfile | null>(() => {
    if (isGuest || !currentUser) return null;
    return {
      ...currentUser,
      role: effectiveRole,
      accesses: effectiveAccesses,
      currentGroupId: currentGroup?.id || currentUser.currentGroupId
    };
  }, [isGuest, currentUser, effectiveRole, effectiveAccesses, currentGroup?.id]);

  const hasAccess = useCallback((access: AccessPermission): boolean => {
    if (isGuest) return access === 'regie';
    return effectiveAccesses.includes('admin') || effectiveAccesses.includes(access);
  }, [isGuest, effectiveAccesses]);

  const isAdmin = !isGuest && effectiveAccesses.includes('admin');
  const isMember = !isGuest && !isAdmin && effectiveAccesses.includes('membre');
  const isLeader = isMember;
  const isEditor = isMember;
  const isRegieOnly = !isGuest && Boolean(currentUser) && isRegieOnlyAccesses(effectiveAccesses);
  const isViewer = isGuest || isRegieOnly;

  const canAccessRepertoire = isGuest || effectiveAccesses.some(a => a === 'admin' || a === 'membre');
  const canAccessSetlistsView = canAccessRepertoire;
  const canAccessStage = isGuest || effectiveAccesses.some(a => a === 'admin' || a === 'membre');
  const canAccessProjection = isGuest || effectiveAccesses.some(a => a === 'admin' || a === 'membre' || a === 'regie');
  const canAccessTools = !isRegieOnly && (isGuest || canAccessRepertoire);
  const canAccessGroupsView = !isGuest && !isRegieOnly;

  const canManageSongs = !isGuest && (effectiveAccesses.includes('admin') || effectiveAccesses.includes('membre'));
  const canManageSetlists = !isGuest && (effectiveAccesses.includes('admin') || effectiveAccesses.includes('membre'));
  const canAccessPlanning = isGuest || Boolean(currentUser);
  const canAccessMembers = !isGuest && Boolean(currentUser);
  const canManagePlanning = canManageSetlists;
  const canManageGroups = !isGuest && effectiveAccesses.includes('admin');
  const canAccessSettings = !isGuest && !isRegieOnly && canAccessRepertoire;

  permissionsRef.current = {
    isSuperAdmin,
    isRegieOnly,
    canAccessRepertoire,
    canAccessPlanning,
    canAccessMembers,
    canAccessStage,
    canAccessProjection,
    canAccessGroupsView,
    canManageSongs,
    canManageSetlists,
    canAccessSettings
  };

  useEffect(() => {
    if (isGuest || !currentUser) return;
    const fallback = isSuperAdmin
      ? 'dashboard'
      : isRegieOnly
        ? 'presentation'
        : (canAccessRepertoire ? 'repertoire' : (canAccessPlanning ? 'planning' : 'presentation'));

    if (activeTab === 'superadmin') {
      if (!isSuperAdmin) {
        setActiveTabState(fallback);
        if (typeof window !== 'undefined') {
          safeStorageSet('songbook_active_tab', fallback);
        }
      }
      return;
    }
    if (isRegieOnly) {
      if (
        activeTab !== 'dashboard' &&
        activeTab !== 'presentation' &&
        activeTab !== 'planning' &&
        activeTab !== 'members' &&
        activeTab !== 'roadmap' &&
        activeTab !== 'changelog'
      ) {
        setActiveTabState(fallback);
        if (typeof window !== 'undefined') {
          safeStorageSet('songbook_active_tab', fallback);
        }
      }
      setIsPianoOpen(false);
      setIsMetronomeOpen(false);
      setIsTunerOpen(false);
      return;
    }

    if (
      (activeTab === 'repertoire' && !canAccessRepertoire) ||
      (activeTab === 'setlists' && !canAccessSetlistsView) ||
      (activeTab === 'planning' && !canAccessPlanning) ||
      (activeTab === 'members' && !canAccessMembers) ||
      (activeTab === 'stage' && !canAccessStage) ||
      (activeTab === 'editor' && !canManageSongs) ||
      (activeTab === 'groups' && !canAccessGroupsView) ||
      (activeTab === 'settings' && !canAccessSettings) ||
      (activeTab === 'presentation' && !canAccessProjection)
    ) {
      setActiveTabState(fallback);
      if (typeof window !== 'undefined') {
        safeStorageSet('songbook_active_tab', fallback);
      }
    }
  }, [
    isGuest,
    currentUser,
    isSuperAdmin,
    isRegieOnly,
    activeTab,
    canAccessRepertoire,
    canAccessPlanning,
    canAccessMembers,
    canAccessStage,
    canManageSongs,
    canAccessGroupsView,
    canAccessSettings,
    canAccessProjection
  ]);

  const setPlanningTeamAssignmentsForMember = useCallback(async (
    memberUid: string,
    selectedTeamIds: string[]
  ): Promise<void> => {
    if (blockIfGuest() || !currentGroup?.id || !canManageSetlists) return;
    const member = allUsers.find(u => u.uid === memberUid);
    if (!member) return;

    const updates = computePlanningTeamMembershipUpdates({
      planningTeams,
      member,
      targetTeamIds: selectedTeamIds,
      currentGroup
    });
    if (updates.length === 0) return;

    const groupId = currentGroup.id;
    const updateMap = new Map(updates.map(u => [u.teamId, sanitizePlanningTeamMembers(u.members)]));
    setPlanningTeams(prev =>
      prev.map(t => (updateMap.has(t.id) ? { ...t, members: updateMap.get(t.id)! } : t))
    );

    try {
      await Promise.all(
        updates.map(u =>
          updateDoc(doc(db, 'groups', groupId, 'planning_teams', u.teamId), {
            members: updateMap.get(u.teamId)!,
            updatedAt: serverTimestamp()
          })
        )
      );
    } catch (e: any) {
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/planning_teams`);
      }
      console.warn('Sync planning team memberships note:', e);
    }
  }, [blockIfGuest, currentGroup, canManageSetlists, allUsers, planningTeams]);

  // Automatic one-time migration of legacy member_groups into unified planning_teams
  useEffect(() => {
    if (
      isGuest ||
      !currentGroup?.id ||
      !currentUser?.uid ||
      !canManageSetlists ||
      planningTeamsSyncedGroupId !== currentGroup.id ||
      memberGroupsSyncedGroupId !== currentGroup.id ||
      memberGroups.length === 0 ||
      allUsers.length === 0
    ) {
      return;
    }

    const groupId = currentGroup.id;
    const pendingLegacyGroups = memberGroups.filter(
      mg => !migratingMemberGroupsRef.current.has(`${groupId}:${mg.id}`)
    );
    if (pendingLegacyGroups.length === 0) return;

    for (const mg of pendingLegacyGroups) {
      migratingMemberGroupsRef.current.add(`${groupId}:${mg.id}`);
    }

    const { teamsToCreate, teamsToUpdate, migratedGroupIds } = computeLegacyGroupToTeamMigrations({
      memberGroups: pendingLegacyGroups,
      planningTeams,
      allUsers,
      currentGroup
    });

    const runMigration = async () => {
      try {
        const createdTeams: PlanningTeam[] = [];
        for (const t of teamsToCreate) {
          const cleanMembers = sanitizePlanningTeamMembers(t.members);
          const teamDoc: PlanningTeam = stripUndefined({
            id: t.id,
            groupId,
            name: t.name,
            description: t.description,
            color: t.color,
            members: cleanMembers,
            createdBy: currentUser.uid,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
          await setDoc(doc(db, 'groups', groupId, 'planning_teams', t.id), stripUndefined({
            ...teamDoc,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }));
          createdTeams.push(teamDoc);
        }

        const updatedMembersById = new Map<string, PlanningTeamMember[]>();
        for (const u of teamsToUpdate) {
          const cleanMembers = sanitizePlanningTeamMembers(u.members);
          await updateDoc(doc(db, 'groups', groupId, 'planning_teams', u.teamId), {
            members: cleanMembers,
            updatedAt: serverTimestamp()
          });
          updatedMembersById.set(u.teamId, cleanMembers);
        }

        for (const mgId of migratedGroupIds) {
          await deleteDoc(doc(db, 'groups', groupId, 'member_groups', mgId)).catch(() => {});
        }

        if (createdTeams.length > 0 || updatedMembersById.size > 0) {
          setPlanningTeams(prev => {
            const existingIds = new Set(prev.map(t => t.id));
            const merged = prev.map(t =>
              updatedMembersById.has(t.id) ? { ...t, members: updatedMembersById.get(t.id)! } : t
            );
            for (const ct of createdTeams) {
              if (!existingIds.has(ct.id)) merged.push(ct);
            }
            return merged.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fr'));
          });
        }

        const migratedSet = new Set(migratedGroupIds);
        setMemberGroups(prev => prev.filter(mg => !migratedSet.has(mg.id)));

        if (createdTeams.length > 0 || updatedMembersById.size > 0) {
          showNotification('Groupes convertis en équipes types.', 'info');
        }
      } catch (e: any) {
        for (const mg of pendingLegacyGroups) {
          migratingMemberGroupsRef.current.delete(`${groupId}:${mg.id}`);
        }
        if (e?.code === 'permission-denied') {
          logFirestoreError(e, OperationType.WRITE, `groups/${groupId}/planning_teams`);
        } else {
          console.warn('Legacy member_groups migration note:', e);
        }
      }
    };

    void runMigration();
  }, [
    isGuest,
    currentGroup,
    currentUser?.uid,
    canManageSetlists,
    planningTeamsSyncedGroupId,
    memberGroupsSyncedGroupId,
    memberGroups,
    planningTeams,
    allUsers,
    showNotification
  ]);

  const effectiveIsInstallable = isInstallable && !pwaEnv.isInstalled;
  const effectiveCanInstallPWA = !pwaEnv.isInstalled && (isInstallable || pwaEnv.isIOS);

  const canGoBackTab = useMemo(() => {
    return Boolean(
      resolvePreviousTab(
        tabHistory,
        activeTab,
        (candidate) => resolveAccessibleTab(candidate) === candidate
      )
    );
  }, [
    tabHistory,
    activeTab,
    resolveAccessibleTab,
    isSuperAdmin,
    isRegieOnly,
    canAccessRepertoire,
    canAccessPlanning,
    canAccessMembers,
    canAccessStage,
    canAccessProjection,
    canAccessGroupsView,
    canManageSongs,
    canAccessSettings
  ]);

  const contextValue = useMemo<AppContextType>(() => ({
      currentUser: effectiveUser,
      firebaseUser,
      authLoading,
      isGuest,
      enterGuestMode,
      exitGuestMode,
      toggleLibraryGuestMode,
      needsLibraryOnboarding,
      setNeedsLibraryOnboarding,
      needsMemberProfileOnboarding,
      setNeedsMemberProfileOnboarding,
      setSignupInProgress,
      completeSignupCreateLibrary,
      completeSignupJoinLibrary,
      pendingJoinGroup,
      dismissPendingJoinGroup,
      hasPendingDeepLink: Boolean(pendingDeepLinkRef.current?.setlistId || pendingDeepLinkRef.current?.songId || pendingDeepLinkRef.current?.inviteCode),
      pendingDeepLinkInfo: pendingDeepLinkRef.current,
      isSuperAdmin,
      effectiveAccesses,
      hasAccess,
      isRegieOnly,
      isAdmin,
      isLeader,
      isEditor,
      isMember,
      isViewer,
      canAccessRepertoire,
      canAccessSetlistsView,
      canAccessStage,
      canAccessProjection,
      canAccessTools,
      canAccessGroupsView,
      canManageSongs,
      canManageSetlists,
      canAccessPlanning,
      canAccessMembers,
      canManagePlanning,
      canManageGroups,
      canAccessSettings,
      appBranding,
      saveAppBranding,
      resetAppBranding,
      openGraphConfig,
      saveOpenGraphConfig,
      resetOpenGraphConfig,
      memberSkillsConfig,
      saveMemberSkillsConfig,
      saveGroupRegieRolesConfig,
      resetMemberSkillsConfig,
      planningEventTypesConfig,
      savePlanningEventTypesConfig,
      resetPlanningEventTypesConfig,
      navigationMenuConfig,
      saveNavigationMenuConfig,
      resetNavigationMenuConfig,
      songCategoriesConfig,
      saveSongCategoriesConfig,
      resetSongCategoriesConfig,
      libraryCustomCategories,
      libraryHiddenCategories,
      createLibraryCategory,
      renameLibraryCategory,
      deleteLibraryCategory,
      restoreDefaultLibraryCategories,
      cleanExcludedTagsFromSongs,
      fetchLibraryMembersForSuperAdmin,
      updateGroupMemberAccessesForSuperAdmin,
      allUsers,
      updateUserAccesses,
      bulkUpdateUserAccesses,
      updateUserRole,
      bulkUpdateUserRole,
      bulkRemoveMembersFromGroup,
      bulkDeleteUserAccounts,
      setAdminByEmail,
      groups,
      currentGroup,
      songs,
      setlists,
      librarySyncError,
      activeTab,
      setActiveTab,
      canGoBackTab,
      goBackTab,
      editorSubTab,
      setEditorSubTab,
      selectedSong,
      setSelectedSong,
      selectedSetlist,
      setSelectedSetlist,
      activeSetlistIndex,
      setActiveSetlistIndex,
      isLiveSetlistOpen,
      setIsLiveSetlistOpen,
      isLiveAddSongModalOpen,
      setIsLiveAddSongModalOpen,
      liveSetlistOriginTab,
      editorReturnTarget,
      setEditorReturnTarget,
      stageSettings,
      updateStageSettings,
      displaySettings,
      updateDisplaySettings,
      resetDisplaySettings,
      songCardMetadata,
      updateSongCardMetadata,
      isOffline: !isOnline,
      isOnline,
      syncStatus,
      lastSyncedAt,
      syncNow,
      isAuthModalOpen,
      setIsAuthModalOpen,
      isPianoOpen,
      setIsPianoOpen,
      isMetronomeOpen,
      setIsMetronomeOpen,
      isTunerOpen,
      setIsTunerOpen,
      isInstallable: effectiveIsInstallable,
      isIOS: pwaEnv.isIOS,
      isPWAInstalled: pwaEnv.isInstalled,
      canInstallPWA: effectiveCanInstallPWA,
      isIOSInstallGuideOpen,
      setIsIOSInstallGuideOpen,
      promptInstall,
      isUpdateAvailable,
      isUpdateDismissed,
      isApplyingUpdate,
      isCheckingUpdate,
      appBuildInfo,
      checkForManualUpdate,
      applyAppUpdate,
      dismissUpdateBanner,
      offlineStats,
      refreshOfflineStats,
      cacheAllSongsOffline,
      clearOfflineStorage,
      // shortcut: live toasts live in NotificationContext so toast updates never re-render AppContext consumers
      notifications: EMPTY_NOTIFICATIONS,
      showNotification,
      dismissNotification,
      createSong,
      importSong,
      updateSong,
      deleteSong,
      linkSongs,
      unlinkSongs,
      pendingLinkedBpmConflict,
      resolveLinkedBpmConflict,
      cancelLinkedBpmConflict,
      createLanguageVersion,
      autoDetectSongLanguages,
      createSetlist,
      updateSetlist,
      deleteSetlist,
      updateSetlistSongOverride,
      removeSetlistSongOverride,
      setlistHistory,
      recordSetlistHistory,
      updateSetlistHistory,
      deleteSetlistHistory,
      createGroup,
      updateGroup,
      deleteGroup,
      joinGroup,
      switchGroup,
      assignMembersToGroup,
      removeMemberFromGroup,
      setGroupMembers,
      // Aliases Bibliothèque
      libraries: groups,
      currentLibrary: currentGroup,
      createLibrary: createGroup,
      updateLibrary: updateGroup,
      deleteLibrary: deleteGroup,
      joinLibrary: joinGroup,
      switchLibrary: switchGroup,
      assignMembersToLibrary: assignMembersToGroup,
      removeMemberFromLibrary: removeMemberFromGroup,
      setLibraryMembers: setGroupMembers,
      handleSignOut,
      updateMemberDirectoryInfo,
      customPads,
      createCustomPad,
      deleteCustomPad,
      uploadPadAudio,
      personalCapos,
      setPersonalCapo,
      personalKeys,
      setPersonalKey,
      pianoNoteDisplay,
      setPianoNoteDisplay,
      planningTeams,
      planningLocations,
      planningAvailabilities,
      planningAssignments,
      selectedPlanningTargetId,
      setSelectedPlanningTargetId,
      openPlanningForSetlist,
      createPlanningTeam,
      updatePlanningTeam,
      deletePlanningTeam,
      createPlanningLocation,
      updatePlanningLocation,
      deletePlanningLocation,
      setPlanningTeamAssignmentsForMember,
      setPlanningAvailability,
      deletePlanningAvailability,
      savePlanningAssignment,
      deletePlanningAssignment,
      linkSetlistToAssignment,
      unlinkSetlistFromAssignment,
      availabilityRequests,
      createAvailabilityRequest,
      deleteAvailabilityRequest,
      respondToPlanningSlot,
      memberNotifications,
      unreadNotificationsCount,
      notificationPreferences,
      updateNotificationPreferences,
      nativeNotificationPermission,
      enableNativeNotifications,
      sendTestNotification,
      handleMemberNotificationAction,
      requestedSettingsSection,
      clearRequestedSettingsSection,
      openNotificationSettings,
      markNotificationRead,
      markAllNotificationsRead,
      openDashboardRehearsal,
      openDashboardSongInStage
  }), [
      effectiveUser,
      firebaseUser,
      authLoading,
      isGuest,
      enterGuestMode,
      exitGuestMode,
      toggleLibraryGuestMode,
      needsLibraryOnboarding,
      needsMemberProfileOnboarding,
      setSignupInProgress,
      completeSignupCreateLibrary,
      completeSignupJoinLibrary,
      pendingJoinGroup,
      dismissPendingJoinGroup,
      isSuperAdmin,
      effectiveAccesses,
      hasAccess,
      isRegieOnly,
      isAdmin,
      isLeader,
      isEditor,
      isMember,
      isViewer,
      canAccessRepertoire,
      canAccessSetlistsView,
      canAccessStage,
      canAccessProjection,
      canAccessTools,
      canAccessGroupsView,
      canManageSongs,
      canManageSetlists,
      canAccessPlanning,
      canAccessMembers,
      canManagePlanning,
      canManageGroups,
      canAccessSettings,
      appBranding,
      saveAppBranding,
      resetAppBranding,
      openGraphConfig,
      saveOpenGraphConfig,
      resetOpenGraphConfig,
      memberSkillsConfig,
      saveMemberSkillsConfig,
      saveGroupRegieRolesConfig,
      resetMemberSkillsConfig,
      planningEventTypesConfig,
      savePlanningEventTypesConfig,
      resetPlanningEventTypesConfig,
      navigationMenuConfig,
      saveNavigationMenuConfig,
      resetNavigationMenuConfig,
      songCategoriesConfig,
      saveSongCategoriesConfig,
      resetSongCategoriesConfig,
      libraryCustomCategories,
      libraryHiddenCategories,
      createLibraryCategory,
      renameLibraryCategory,
      deleteLibraryCategory,
      restoreDefaultLibraryCategories,
      cleanExcludedTagsFromSongs,
      fetchLibraryMembersForSuperAdmin,
      updateGroupMemberAccessesForSuperAdmin,
      allUsers,
      updateUserAccesses,
      bulkUpdateUserAccesses,
      updateUserRole,
      bulkUpdateUserRole,
      bulkRemoveMembersFromGroup,
      bulkDeleteUserAccounts,
      setAdminByEmail,
      groups,
      currentGroup,
      songs,
      setlists,
      librarySyncError,
      activeTab,
      setActiveTab,
      canGoBackTab,
      goBackTab,
      editorSubTab,
      selectedSong,
      selectedSetlist,
      activeSetlistIndex,
      isLiveSetlistOpen,
      isLiveAddSongModalOpen,
      liveSetlistOriginTab,
      editorReturnTarget,
      stageSettings,
      updateStageSettings,
      displaySettings,
      updateDisplaySettings,
      resetDisplaySettings,
      songCardMetadata,
      updateSongCardMetadata,
      isOnline,
      syncStatus,
      lastSyncedAt,
      syncNow,
      isAuthModalOpen,
      isPianoOpen,
      isMetronomeOpen,
      isTunerOpen,
      effectiveIsInstallable,
      pwaEnv.isIOS,
      pwaEnv.isInstalled,
      effectiveCanInstallPWA,
      isIOSInstallGuideOpen,
      promptInstall,
      isUpdateAvailable,
      isUpdateDismissed,
      isApplyingUpdate,
      isCheckingUpdate,
      appBuildInfo,
      checkForManualUpdate,
      applyAppUpdate,
      dismissUpdateBanner,
      offlineStats,
      refreshOfflineStats,
      cacheAllSongsOffline,
      clearOfflineStorage,
      showNotification,
      dismissNotification,
      createSong,
      importSong,
      updateSong,
      deleteSong,
      linkSongs,
      unlinkSongs,
      pendingLinkedBpmConflict,
      resolveLinkedBpmConflict,
      cancelLinkedBpmConflict,
      createLanguageVersion,
      autoDetectSongLanguages,
      createSetlist,
      updateSetlist,
      deleteSetlist,
      updateSetlistSongOverride,
      removeSetlistSongOverride,
      setlistHistory,
      recordSetlistHistory,
      updateSetlistHistory,
      deleteSetlistHistory,
      createGroup,
      updateGroup,
      deleteGroup,
      joinGroup,
      switchGroup,
      assignMembersToGroup,
      removeMemberFromGroup,
      setGroupMembers,
      handleSignOut,
      updateMemberDirectoryInfo,
      customPads,
      createCustomPad,
      deleteCustomPad,
      uploadPadAudio,
      personalCapos,
      setPersonalCapo,
      personalKeys,
      setPersonalKey,
      pianoNoteDisplay,
      setPianoNoteDisplay,
      planningTeams,
      planningLocations,
      planningAvailabilities,
      planningAssignments,
      selectedPlanningTargetId,
      openPlanningForSetlist,
      createPlanningTeam,
      updatePlanningTeam,
      deletePlanningTeam,
      createPlanningLocation,
      updatePlanningLocation,
      deletePlanningLocation,
      setPlanningTeamAssignmentsForMember,
      setPlanningAvailability,
      deletePlanningAvailability,
      savePlanningAssignment,
      deletePlanningAssignment,
      linkSetlistToAssignment,
      unlinkSetlistFromAssignment,
      availabilityRequests,
      createAvailabilityRequest,
      deleteAvailabilityRequest,
      respondToPlanningSlot,
      memberNotifications,
      unreadNotificationsCount,
      notificationPreferences,
      updateNotificationPreferences,
      nativeNotificationPermission,
      enableNativeNotifications,
      sendTestNotification,
      handleMemberNotificationAction,
      requestedSettingsSection,
      clearRequestedSettingsSection,
      openNotificationSettings,
      markNotificationRead,
      markAllNotificationsRead,
      openDashboardRehearsal,
      openDashboardSongInStage
  ]);

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <NotificationProvider>
    <AppProviderInner>{children}</AppProviderInner>
  </NotificationProvider>
);

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
