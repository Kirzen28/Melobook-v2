import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { 
  UserProfile, 
  Group, 
  Song, 
  Setlist, 
  SetlistSongOverride,
  SetlistHistoryRecord,
  SetlistEventType,
  StageSettings, 
  DisplaySettings, 
  SongTypographySettings, 
  SectionColors, 
  SectionBorders,
  SongCardMetadataSettings,
  SongMetadataVisibility,
  UserRole,
  AccessPermission,
  SyncStatus,
  NotificationType,
  AppNotification,
  CustomPad,
  PlanningTeam,
  PlanningTeamMember,
  PlanningLocation,
  PlanningAvailability,
  PlanningAssignment,
  PlanningAvailabilityStatus,
  PlanningPole,
  PlanningEventTypesConfig,
  AppBrandingConfig,
  MemberSkillsConfig,
  MemberSkillsMutation,
  MemberGroup,
  VocalProfile,
  AvailabilityRequest,
  AvailabilityRequestScope,
  ChangelogEntry,
  MemberNotificationItem,
  PlanningSlotStatus,
  PianoNoteDisplayMode,
  OpenGraphConfig,
  NavigationMenuConfig,
  SongCategoriesConfig
} from '../types';
import { subscribeChangelogEntries } from '../services/changelogService';
import { buildMemberNotifications } from '../utils/dashboardUtils';
import { sanitizeVocalProfile, splitLegacyVocalRolesAndTessitura } from '../utils/vocalRangeUtils';
import { isMainAppAdmin } from '../utils/roadmapUtils';
import { sanitizePhoneInput, validatePhoneInput } from '../utils/memberPhoneUtils';
import {
  DEFAULT_APP_BRANDING,
  applyAppBrandingToDocument,
  readCachedBrandingConfig,
  sanitizeBrandingConfig
} from '../utils/brandingUtils';
import {
  DEFAULT_OPEN_GRAPH_CONFIG,
  applyOpenGraphToDocument,
  sanitizeOpenGraphConfig
} from '../utils/openGraphUtils';
import {
  DEFAULT_NAVIGATION_MENU_CONFIG,
  readCachedNavigationMenuConfig,
  sanitizeNavigationMenuConfig,
  writeCachedNavigationMenuConfig
} from '../utils/navigationMenuUtils';
import {
  DEFAULT_CATEGORY_SUGGESTIONS,
  DEFAULT_SONG_CATEGORIES_CONFIG,
  MAX_CUSTOM_CATEGORIES,
  MAX_HIDDEN_CATEGORIES,
  collectExcludedTagUsage,
  filterExcludedCategoryTags,
  loadCachedSongCategoriesConfig,
  normalizeCategoryKey,
  renameTagInList,
  sanitizeCategoryList,
  sanitizeSongCategoriesConfig,
  saveCachedSongCategoriesConfig
} from '../utils/categoryUtils';
import {
  DEFAULT_MEMBER_SKILLS_CONFIG,
  MAX_DEFAULT_REGIE_ROLES,
  MAX_MEMBER_REGIE_ROLES,
  applySkillMutationsToList,
  applySkillsMutationToProfile,
  readCachedMemberSkillsConfig,
  sanitizeMemberSkillsConfig,
  sanitizeSkillList,
  writeCachedMemberSkillsConfig
} from '../utils/memberSkillsUtils';
import {
  DEFAULT_PLANNING_EVENT_TYPES_CONFIG,
  appendSetlistToDerouleMoments,
  buildLinkedRehearsalSyncPatch,
  findLinkedRehearsalAssignments,
  getTodayIsoDate,
  isValidIsoDate,
  makeAvailabilityDocId,
  normalizePlanningEventType,
  readCachedPlanningEventTypesConfig,
  removeSetlistFromDerouleMoments,
  resolveAssignmentTeamIds,
  resolvePrimarySetlistFromDeroule,
  sanitizeDerouleSetlistMoments,
  sanitizePlanningEventTypesConfig,
  sanitizePlanningSlots,
  sanitizePlanningTeamIds,
  sanitizePlanningTeamMembers,
  sanitizePlanningTeamNames,
  writeCachedPlanningEventTypesConfig
} from '../utils/planningUtils';
import {
  detectSetlistKeyChanges,
  getPersonalKeysCacheKey,
  getPersonalSongStorageKey,
  getPianoNoteDisplayCacheKey,
  getSeenSetlistKeyVersionsCacheKey,
  normalizePersonalKeyValue,
  sanitizePersonalKeys,
  sanitizePianoNoteDisplay,
  sanitizeSeenSetlistKeyVersions
} from '../utils/personalMusicSettings';
import {
  computeLegacyGroupToTeamMigrations,
  computePlanningTeamMembershipUpdates,
  normalizeMemberGroupColor
} from '../utils/memberGroupsUtils';
import {
  formatFirstLastDisplayName,
  formatMemberDisplayName,
  splitMemberNameParts
} from '../utils/memberNameUtils';
import {
  ALL_ACCESSES,
  accessesToLegacyRole,
  formatAccessSummary,
  isRegieOnlyAccesses,
  legacyRoleToAccesses,
  normalizeAccessList,
  resolveMemberAccesses
} from '../utils/accessUtils';
import { DEFAULT_DISPLAY_SETTINGS, DEFAULT_SONG_METADATA_VISIBILITY } from '../utils/displayDefaults';
import { 
  auth, 
  db, 
  storage,
  storageRef,
  uploadBytes,
  getDownloadURL,
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  limit,
  setDoc, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  onSnapshot, 
  signOut,
  serverTimestamp,
  arrayUnion,
  writeBatch,
  deleteField,
  OperationType,
  handleFirestoreError
} from '../firebase';
import { onAuthStateChanged, updateProfile, User as FirebaseUser } from 'firebase/auth';
import { fetchYouTubeDuration, getYouTubeVideoId } from '../utils/chordUtils';
import { detectSongLanguage } from '../utils/languageUtils';
import { 
  registerServiceWorker, 
  checkForAppUpdateDetailed,
  refreshAppCachePreservingOfflineData,
  formatBuildInfo,
  canAutoReloadForBuild,
  markAutoReloadForBuild,
  isDevEnvironmentHost,
  detectPWAEnvironment,
  AppBuildInfo,
  cacheSongInWorker, 
  cacheSetlistInWorker, 
  cacheAllDataInWorker,
  getAllCachedSongs,
  getAllCachedSetlists,
  clearAllLocalCaches,
  getOfflineStorageStats 
} from '../utils/pwaCache';
import { 
  deleteSongFromIndexedDB, 
  deleteSetlistFromIndexedDB,
  saveCustomPadToIndexedDB,
  getAllCustomPadsFromIndexedDB,
  deleteCustomPadFromIndexedDB
} from '../utils/indexedDB';
import { padAudio } from '../utils/padAudio';
import { NotificationProvider, useNotificationActions } from './NotificationContext';

const EMPTY_NOTIFICATIONS: AppNotification[] = [];

const stripUndefined = <T extends Record<string, any>>(obj: T): T => {
  const result: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      result[k] = v;
    }
  }
  return result as T;
};

const sanitizePersonalCapos = (raw: unknown): Record<string, number> => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const fret = typeof v === 'number' ? Math.trunc(v) : Number(v);
    if (typeof k === 'string' && k.length > 0 && k.length <= 260 && Number.isFinite(fret) && fret >= 1 && fret <= 7) {
      result[k] = fret;
    }
  }
  return result;
};

const getPersonalCaposCacheKey = (uid?: string | null, guest = false, groupId?: string | null): string => {
  if (guest || !uid) {
    return `melobook_personal_capos_guest_${groupId || 'default'}`;
  }
  return `melobook_personal_capos_${uid}`;
};

const generateInviteCode = (): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};

const DEFAULT_GROUP: Group = {
  id: 'default-group',
  name: 'Bibliothèque Principale',
  ownerId: 'admin-kriveravelasquez',
  members: [],
  inviteCode: 'LOUAN7',
  description: 'Bibliothèque de louange et chants partagés.'
};

const DEFAULT_STAGE_SETTINGS: StageSettings = {
  fontSize: 18,
  showChords: true,
  transposeOffset: 0,
  notation: 'standard',
  autoScrollSpeed: 3,
  isAutoScrolling: false,
  columns: 1,
  theme: 'dark',
  capo: 0,
  showMetronome: false,
  soundMetronome: false,
  reduceMotion: false,
  keepScreenAwake: true
};

interface AppContextType {
  currentUser: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  authLoading: boolean;
  isGuest: boolean;
  enterGuestMode: (libraryCode: string, target?: { setlistId?: string; songId?: string }) => Promise<Group>;
  exitGuestMode: () => void;
  toggleLibraryGuestMode: (groupId: string, enabled: boolean) => Promise<boolean>;
  needsLibraryOnboarding: boolean;
  setNeedsLibraryOnboarding: (needs: boolean) => void;
  setSignupInProgress: (inProgress: boolean) => void;
  completeSignupCreateLibrary: (
    libraryName: string,
    libraryDescription?: string,
    displayNameOverride?: string | { displayName?: string; firstName?: string; lastName?: string }
  ) => Promise<Group>;
  completeSignupJoinLibrary: (
    libraryIdentifier: string,
    displayNameOverride?: string | { displayName?: string; firstName?: string; lastName?: string }
  ) => Promise<Group>;
  groups: Group[];
  currentGroup: Group | null;
  // Aliases Bibliothèque
  libraries: Group[];
  currentLibrary: Group | null;
  songs: Song[];
  setlists: Setlist[];
  activeTab: 'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin';
  setActiveTab: (tab: 'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin') => void;
  editorSubTab: 'data' | 'chords';
  setEditorSubTab: (tab: 'data' | 'chords') => void;
  selectedSong: Song | null;
  setSelectedSong: (song: Song | null) => void;
  selectedSetlist: Setlist | null;
  setSelectedSetlist: (setlist: Setlist | null) => void;
  activeSetlistIndex: number;
  setActiveSetlistIndex: (index: number) => void;
  isLiveSetlistOpen: boolean;
  setIsLiveSetlistOpen: (open: boolean) => void;
  isLiveAddSongModalOpen: boolean;
  setIsLiveAddSongModalOpen: (open: boolean) => void;
  liveSetlistOriginTab: 'planning' | 'setlists';
  editorReturnTarget: 'stage' | 'setlistLive' | 'repertoire' | null;
  setEditorReturnTarget: (target: 'stage' | 'setlistLive' | 'repertoire' | null) => void;
  stageSettings: StageSettings;
  updateStageSettings: (settings: Partial<StageSettings>) => void;
  displaySettings: DisplaySettings;
  updateDisplaySettings: (settings: { 
    typography?: Partial<SongTypographySettings>; 
    sectionColors?: Partial<SectionColors>;
    sectionBorders?: Partial<SectionBorders>;
    chordColor?: string;
    metadataVisibility?: Partial<SongMetadataVisibility>;
  }, silent?: boolean) => void;
  resetDisplaySettings: () => void;
  songCardMetadata: SongCardMetadataSettings;
  updateSongCardMetadata: (settings: Partial<SongCardMetadataSettings>) => void;
  isOffline: boolean;
  isOnline: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: Date | null;
  syncNow: () => Promise<void>;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  isPianoOpen: boolean;
  setIsPianoOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  isMetronomeOpen: boolean;
  setIsMetronomeOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  isTunerOpen: boolean;
  setIsTunerOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  isInstallable: boolean;
  isIOS: boolean;
  isPWAInstalled: boolean;
  canInstallPWA: boolean;
  isIOSInstallGuideOpen: boolean;
  setIsIOSInstallGuideOpen: (open: boolean) => void;
  promptInstall: () => void;
  isUpdateAvailable: boolean;
  isUpdateDismissed: boolean;
  isApplyingUpdate: boolean;
  isCheckingUpdate: boolean;
  appBuildInfo: AppBuildInfo;
  checkForManualUpdate: () => Promise<void>;
  applyAppUpdate: () => Promise<void>;
  dismissUpdateBanner: () => void;
  
  // Offline & IndexedDB Storage
  offlineStats: {
    songCount: number;
    setlistCount: number;
    lastCachedAt: string | null;
    usageBytes: number;
    quotaBytes: number;
    isSupported: boolean;
  };
  refreshOfflineStats: () => Promise<void>;
  cacheAllSongsOffline: () => Promise<void>;
  clearOfflineStorage: () => Promise<void>;
  
  // Snackbar Notifications
  notifications: AppNotification[];
  showNotification: (
    messageOrOptions: string | { title?: string; message: string; type?: NotificationType; duration?: number },
    type?: NotificationType,
    duration?: number
  ) => void;
  dismissNotification: (id: string) => void;
  
  // Actions
  createSong: (songData: Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  importSong: (songData: Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateSong: (id: string, songData: Partial<Song>) => Promise<void>;
  deleteSong: (id: string) => Promise<void>;
  linkSongs: (songId1: string, songId2: string) => Promise<void>;
  unlinkSongs: (songId1: string, songId2: string) => Promise<void>;
  createLanguageVersion: (sourceSongId: string, targetLanguage: string, customTitle?: string, customArtist?: string) => Promise<string>;
  autoDetectSongLanguages: (songIds?: string[]) => Promise<number>;
  
  createSetlist: (setlistData: Omit<Setlist, 'id' | 'groupId' | 'createdAt'>) => Promise<string>;
  updateSetlist: (id: string, setlistData: Partial<Setlist>, options?: { silent?: boolean }) => Promise<void>;
  deleteSetlist: (id: string) => Promise<void>;
  updateSetlistSongOverride: (setlistId: string, songId: string, override: Partial<SetlistSongOverride>) => Promise<void>;
  removeSetlistSongOverride: (setlistId: string, songId: string) => Promise<void>;
  
  // Setlist History
  setlistHistory: SetlistHistoryRecord[];
  recordSetlistHistory: (recordData: Omit<SetlistHistoryRecord, 'id' | 'groupId' | 'createdAt'>) => Promise<string>;
  updateSetlistHistory: (id: string, recordData: Partial<SetlistHistoryRecord>) => Promise<void>;
  deleteSetlistHistory: (id: string) => Promise<void>;
  
  createGroup: (name: string, description?: string) => Promise<string>;
  updateGroup: (groupId: string, data: Partial<Pick<Group, 'name' | 'description' | 'inviteCode' | 'googleDriveFolderId' | 'googleDriveFolderUrl' | 'googleDriveFolderName'>>) => Promise<boolean>;
  deleteGroup: (groupId: string, options?: { deleteAssociatedData?: boolean }) => Promise<boolean>;
  joinGroup: (inviteCode: string) => Promise<boolean>;
  switchGroup: (groupId: string) => void;
  assignMembersToGroup: (groupId: string, memberUids: string[]) => Promise<boolean>;
  removeMemberFromGroup: (groupId: string, memberUid: string) => Promise<boolean>;
  setGroupMembers: (groupId: string, memberUids: string[]) => Promise<boolean>;
  // Aliases Bibliothèque
  createLibrary: (name: string, description?: string) => Promise<string>;
  updateLibrary: (libraryId: string, data: Partial<Pick<Group, 'name' | 'description' | 'inviteCode' | 'googleDriveFolderId' | 'googleDriveFolderUrl' | 'googleDriveFolderName'>>) => Promise<boolean>;
  deleteLibrary: (libraryId: string, options?: { deleteAssociatedData?: boolean }) => Promise<boolean>;
  joinLibrary: (inviteCode: string) => Promise<boolean>;
  switchLibrary: (libraryId: string) => void;
  assignMembersToLibrary: (libraryId: string, memberUids: string[]) => Promise<boolean>;
  removeMemberFromLibrary: (libraryId: string, memberUid: string) => Promise<boolean>;
  setLibraryMembers: (libraryId: string, memberUids: string[]) => Promise<boolean>;
  
  // Permissions & Accès cumulables
  isSuperAdmin: boolean;
  effectiveAccesses: AccessPermission[];
  hasAccess: (access: AccessPermission) => boolean;
  isRegieOnly: boolean;
  isAdmin: boolean;
  isLeader: boolean;
  isEditor: boolean;
  isMember: boolean;
  isViewer: boolean;
  canAccessRepertoire: boolean;
  canAccessSetlistsView: boolean;
  canAccessStage: boolean;
  canAccessProjection: boolean;
  canAccessTools: boolean;
  canAccessGroupsView: boolean;
  canManageSongs: boolean;
  canManageSetlists: boolean;
  canAccessPlanning: boolean;
  canAccessMembers: boolean;
  canManagePlanning: boolean;
  canManageGroups: boolean;
  canAccessSettings: boolean;

  // Global App Branding (Supreme Admin only writes, all users read)
  appBranding: AppBrandingConfig;
  saveAppBranding: (nextConfig: AppBrandingConfig) => Promise<void>;
  resetAppBranding: () => Promise<void>;
  // Global Open Graph Config (Supreme Admin only writes, all users & server read)
  openGraphConfig: OpenGraphConfig;
  saveOpenGraphConfig: (nextConfig: OpenGraphConfig) => Promise<void>;
  resetOpenGraphConfig: () => Promise<void>;
  // Global Default Instruments & Vocal Roles (Supreme Admin only writes, all users read)
  memberSkillsConfig: MemberSkillsConfig;
  saveMemberSkillsConfig: (nextConfig: MemberSkillsConfig, mutation?: MemberSkillsMutation) => Promise<number>;
  saveGroupRegieRolesConfig: (regieRoles: string[] | null, mutation?: MemberSkillsMutation) => Promise<number>;
  resetMemberSkillsConfig: () => Promise<void>;
  // Global Planning Event Types (Supreme Admin only writes, all users read)
  planningEventTypesConfig: PlanningEventTypesConfig;
  savePlanningEventTypesConfig: (nextEventTypes: string[]) => Promise<void>;
  resetPlanningEventTypesConfig: () => Promise<void>;
  // Global Navigation Menu Layout (Supreme Admin only writes, all users read)
  navigationMenuConfig: NavigationMenuConfig;
  saveNavigationMenuConfig: (nextConfig: NavigationMenuConfig) => Promise<void>;
  resetNavigationMenuConfig: () => Promise<void>;
  // Global Song Category Exclusions (Supreme Admin only writes, all users read)
  songCategoriesConfig: SongCategoriesConfig;
  saveSongCategoriesConfig: (nextExcludedTags: string[]) => Promise<void>;
  resetSongCategoriesConfig: () => Promise<void>;
  // Per-Library Shared Song Categories (members with chants or admin access write)
  libraryCustomCategories: string[];
  libraryHiddenCategories: string[];
  createLibraryCategory: (name: string) => Promise<boolean>;
  renameLibraryCategory: (oldName: string, newName: string) => Promise<{ updatedSongs: number; ok: boolean }>;
  deleteLibraryCategory: (name: string, removeFromSongs: boolean) => Promise<{ updatedSongs: number; ok: boolean }>;
  restoreDefaultLibraryCategories: () => Promise<void>;
  cleanExcludedTagsFromSongs: () => Promise<{ cleanedSongs: number; removedOccurrences: number }>;
  fetchLibraryMembersForSuperAdmin: (groupId: string) => Promise<UserProfile[]>;
  updateGroupMemberAccessesForSuperAdmin: (groupId: string, userId: string, newAccesses: AccessPermission[]) => Promise<void>;
  
  allUsers: UserProfile[];
  updateUserAccesses: (userId: string, newAccesses: AccessPermission[]) => Promise<void>;
  bulkUpdateUserAccesses: (userIds: string[], newAccesses: AccessPermission[]) => Promise<boolean>;
  updateUserRole: (userId: string, newRole: UserRole) => Promise<void>;
  bulkUpdateUserRole: (userIds: string[], newRole: UserRole) => Promise<boolean>;
  bulkRemoveMembersFromGroup: (groupId: string, memberUids: string[]) => Promise<boolean>;
  bulkDeleteUserAccounts: (userIds: string[]) => Promise<boolean>;
  setAdminByEmail: (targetEmail: string, roleOrAccesses?: UserRole | AccessPermission[]) => Promise<void>;
  handleSignOut: () => Promise<void>;

  updateMemberDirectoryInfo: (
    memberUid: string,
    data: {
      instruments: string[];
      vocalRoles: string[];
      regieRoles?: string[];
      vocalProfile?: VocalProfile | null;
      firstName?: string;
      lastName?: string;
      phone?: string;
    }
  ) => Promise<void>;

  // Custom Pads management
  customPads: CustomPad[];
  createCustomPad: (padData: Omit<CustomPad, 'id' | 'groupId' | 'createdAt'>) => Promise<string>;
  deleteCustomPad: (id: string) => Promise<void>;
  uploadPadAudio: (file: File) => Promise<string>;

  // Per-account personal capo (defaults to 0) & personal key overrides
  personalCapos: Record<string, number>;
  setPersonalCapo: (capoKey: string, fret: number) => Promise<void>;
  personalKeys: Record<string, string>;
  setPersonalKey: (storageKey: string, keyValue: string | null) => Promise<void>;
  pianoNoteDisplay: PianoNoteDisplayMode;
  setPianoNoteDisplay: (mode: PianoNoteDisplayMode) => Promise<void>;

  // Gestion de planning & Équipes unifiées
  planningTeams: PlanningTeam[];
  planningLocations: PlanningLocation[];
  planningAvailabilities: PlanningAvailability[];
  planningAssignments: PlanningAssignment[];
  selectedPlanningTargetId: string | null;
  setSelectedPlanningTargetId: (id: string | null) => void;
  openPlanningForSetlist: (setlistId: string) => void;
  createPlanningTeam: (data: Omit<PlanningTeam, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updatePlanningTeam: (
    id: string,
    data: Partial<Pick<PlanningTeam, 'name' | 'description' | 'color' | 'defaultLocation' | 'defaultLocationAddress' | 'members'>>
  ) => Promise<void>;
  deletePlanningTeam: (id: string) => Promise<void>;
  createPlanningLocation: (data: Omit<PlanningLocation, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updatePlanningLocation: (
    id: string,
    data: Partial<
      Pick<
        PlanningLocation,
        | 'name'
        | 'address'
        | 'notes'
        | 'defaultCallTime'
        | 'defaultServiceTime'
        | 'defaultRehearsalLocation'
        | 'defaultRehearsalLocationAddress'
        | 'defaultRehearsalTime'
      >
    >
  ) => Promise<void>;
  deletePlanningLocation: (id: string) => Promise<void>;
  setPlanningTeamAssignmentsForMember: (memberUid: string, selectedTeamIds: string[]) => Promise<void>;
  setPlanningAvailability: (data: {
    date: string;
    status: PlanningAvailabilityStatus;
    preferredPoles?: PlanningPole[];
    note?: string | null;
    targetUid?: string;
    targetDisplayName?: string;
  }) => Promise<void>;
  deletePlanningAvailability: (id: string) => Promise<void>;
  savePlanningAssignment: (
    data: Omit<PlanningAssignment, 'groupId' | 'createdAt' | 'updatedAt'> & { id?: string },
    options?: { silent?: boolean }
  ) => Promise<string>;
  deletePlanningAssignment: (id: string) => Promise<void>;
  linkSetlistToAssignment: (setlistId: string, assignmentId: string) => Promise<boolean>;
  unlinkSetlistFromAssignment: (setlistId: string, assignmentId: string) => Promise<boolean>;

  // Member Dashboard: targeted availability requests, slot confirmation, notifications & direct launchers
  availabilityRequests: AvailabilityRequest[];
  createAvailabilityRequest: (data: {
    title: string;
    message?: string;
    dates: string[];
    targetScope: AvailabilityRequestScope;
    targetTeamIds?: string[];
    targetUids?: string[];
    dueDate?: string | null;
  }) => Promise<string>;
  deleteAvailabilityRequest: (id: string) => Promise<void>;
  respondToPlanningSlot: (assignmentId: string, slotId: string, status: PlanningSlotStatus) => Promise<void>;
  memberNotifications: MemberNotificationItem[];
  unreadNotificationsCount: number;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  openDashboardRehearsal: (setlistId: string, songIndex?: number) => void;
  openDashboardSongInStage: (songId: string, setlistId?: string | null) => void;
}

const AppContext = createContext<AppContextType | null>(null);

const AppProviderInner: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Navigation & Selection
  const [activeTab, setActiveTabState] = useState<'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('songbook_active_tab');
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

  const setActiveTab = useCallback((tab: 'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin') => {
    const p = permissionsRef.current;
    const defaultHome = p.isSuperAdmin
      ? 'dashboard'
      : p.isRegieOnly
        ? 'presentation'
        : (p.canAccessRepertoire ? 'repertoire' : (p.canAccessPlanning ? 'planning' : 'presentation'));

    let resolvedTab = tab;
    if (tab === 'superadmin') {
      resolvedTab = p.isSuperAdmin ? 'superadmin' : defaultHome;
    } else if (tab === 'dashboard') {
      resolvedTab = !isGuest ? 'dashboard' : defaultHome;
    } else if (tab === 'roadmap') {
      resolvedTab = 'roadmap';
    } else if (tab === 'changelog') {
      resolvedTab = 'changelog';
    } else if (isGuest) {
      if (tab === 'editor' || tab === 'groups' || tab === 'settings' || tab === 'members') {
        resolvedTab = 'repertoire';
      }
    } else if (p.isRegieOnly) {
      resolvedTab =
        tab === 'planning'
          ? 'planning'
          : tab === 'members'
            ? 'members'
            : 'presentation';
    } else {
      const fallback = defaultHome;
      if (tab === 'repertoire' && !p.canAccessRepertoire) resolvedTab = fallback;
      else if (tab === 'setlists' && !p.canAccessRepertoire) resolvedTab = fallback;
      else if (tab === 'planning' && !p.canAccessPlanning) resolvedTab = fallback;
      else if (tab === 'members' && !p.canAccessMembers) resolvedTab = fallback;
      else if (tab === 'stage' && !p.canAccessStage) resolvedTab = fallback;
      else if (tab === 'editor' && !p.canManageSongs) resolvedTab = fallback;
      else if (tab === 'groups' && !p.canAccessGroupsView) resolvedTab = fallback;
      else if (tab === 'settings' && !p.canAccessSettings) resolvedTab = fallback;
      else if (tab === 'presentation' && !p.canAccessProjection) resolvedTab = fallback;
    }

    if (resolvedTab !== 'planning' && resolvedTab !== 'setlists' && resolvedTab !== 'editor') {
      setIsLiveSetlistOpen(false);
      setIsLiveAddSongModalOpen(false);
      setEditorReturnTarget(null);
    }
    setActiveTabState(resolvedTab);
    if (!isGuest && typeof window !== 'undefined') {
      localStorage.setItem('songbook_active_tab', resolvedTab);
    }
  }, [isGuest]);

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
      const raw = localStorage.getItem('songbook_deleted_song_ids');
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  };

  const getDeletedSetlistIds = (): Set<string> => {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = localStorage.getItem('songbook_deleted_setlist_ids');
      return new Set(raw ? JSON.parse(raw) : []);
    } catch {
      return new Set();
    }
  };

  const getDeletedHistoryIds = (): Set<string> => {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = localStorage.getItem('songbook_deleted_history_ids');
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
          localStorage.setItem('songbook_current_group_id', fallbackGroup.id);
        }
      }
    }
  }, [isGuest, groups, currentGroup?.id, currentUser?.currentGroupId]);

  const [songs, setSongs] = useState<Song[]>([]);
  const [setlists, setSetlists] = useState<Setlist[]>([]);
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
    if (typeof window !== 'undefined' && currentGroup?.id && !isGuest) {
      try {
        localStorage.setItem(`songbook_cached_custom_pads_${currentGroup.id}`, JSON.stringify(customPads));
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
    const saved = localStorage.getItem('songbook_stage_settings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_STAGE_SETTINGS,
          ...parsed,
          theme: parsed.theme === 'light' ? 'light' : 'dark',
          reduceMotion: parsed.reduceMotion === true,
          keepScreenAwake: parsed.keepScreenAwake !== false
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

  const seenKeyVersionsRef = useRef<Record<string, number>>({});

  const persistSeenKeyVersions = useCallback((nextSeen: Record<string, number>, uidOverride?: string | null) => {
    seenKeyVersionsRef.current = nextSeen;
    if (typeof window !== 'undefined') {
      try {
        const uid = !isGuest ? (uidOverride ?? currentUser?.uid ?? auth.currentUser?.uid) : null;
        const seenCacheKey = getSeenSetlistKeyVersionsCacheKey(uid, isGuest, currentGroup?.id);
        localStorage.setItem(seenCacheKey, JSON.stringify(nextSeen));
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
        const cachedRaw = localStorage.getItem(cacheKey);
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
        const cachedKeysRaw = localStorage.getItem(keysCacheKey);
        const legacyKeysRaw = !cachedKeysRaw ? localStorage.getItem('melobook_personal_keys') : null;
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
        const cachedSeenRaw = localStorage.getItem(seenCacheKey);
        seenKeyVersionsRef.current = cachedSeenRaw
          ? sanitizeSeenSetlistKeyVersions(JSON.parse(cachedSeenRaw))
          : {};
      } catch {
        seenKeyVersionsRef.current = {};
      }

      try {
        const cachedPianoDisplay = localStorage.getItem(pianoDisplayCacheKey);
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
            localStorage.setItem(cacheKey, JSON.stringify(remoteCapos));
          } catch {}
        }

        if (data && 'personalKeys' in data) {
          const remoteKeys = sanitizePersonalKeys(data.personalKeys);
          personalKeysRef.current = remoteKeys;
          setPersonalKeys(remoteKeys);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem(keysCacheKey, JSON.stringify(remoteKeys));
            } catch {}
          }
        }

        if (data && 'pianoNoteDisplay' in data) {
          const remotePianoDisplay = sanitizePianoNoteDisplay(data.pianoNoteDisplay);
          pianoNoteDisplayRef.current = remotePianoDisplay;
          setPianoNoteDisplayState(remotePianoDisplay);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem(pianoDisplayCacheKey, remotePianoDisplay);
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
        localStorage.setItem(cacheKey, JSON.stringify(nextMap));
      } catch {}
    }

    if (!uid || isGuest) return;

    setCurrentUser(prev => prev && prev.uid === uid ? { ...prev, personalCapos: nextMap } : prev);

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
          if (setErr?.code === 'permission-denied') {
            handleFirestoreError(setErr, OperationType.WRITE, `users/${uid}`);
          }
          console.warn('Personal capo fallback save note:', setErr);
        }
      } else if (err?.code === 'permission-denied') {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      } else {
        console.warn('Personal capo sync note:', err);
      }
    }
  }, [isGuest, currentUser?.uid, currentUser?.email, currentUser?.displayName, currentUser?.currentGroupId, currentUser?.role, currentGroup?.id, recordSeenKeyVersion]);

  const setPersonalKey = useCallback(async (storageKey: string, keyValue: string | null): Promise<void> => {
    if (!storageKey || storageKey.length > 260) return;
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
        localStorage.setItem(cacheKey, JSON.stringify(nextMap));
      } catch {}
    }

    if (!uid || isGuest) return;

    setCurrentUser(prev => prev && prev.uid === uid ? { ...prev, personalKeys: nextMap } : prev);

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
          if (setErr?.code === 'permission-denied') {
            handleFirestoreError(setErr, OperationType.WRITE, `users/${uid}`);
          }
          console.warn('Personal key fallback save note:', setErr);
        }
      } else if (err?.code === 'permission-denied') {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      } else {
        console.warn('Personal key sync note:', err);
      }
    }
  }, [isGuest, currentUser?.uid, currentUser?.email, currentUser?.displayName, currentUser?.currentGroupId, currentUser?.role, currentGroup?.id, recordSeenKeyVersion]);

  const setPianoNoteDisplay = useCallback(async (mode: PianoNoteDisplayMode): Promise<void> => {
    const normalized = sanitizePianoNoteDisplay(mode);
    pianoNoteDisplayRef.current = normalized;
    setPianoNoteDisplayState(normalized);

    const uid = !isGuest ? (currentUser?.uid || auth.currentUser?.uid) : null;
    const cacheKey = getPianoNoteDisplayCacheKey(uid, isGuest, currentGroup?.id);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(cacheKey, normalized);
      } catch {}
    }

    if (!uid || isGuest) return;

    setCurrentUser(prev => prev && prev.uid === uid ? { ...prev, pianoNoteDisplay: normalized } : prev);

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
          if (setErr?.code === 'permission-denied') {
            handleFirestoreError(setErr, OperationType.WRITE, `users/${uid}`);
          }
          console.warn('Piano note display fallback save note:', setErr);
        }
      } else if (err?.code === 'permission-denied') {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      } else {
        console.warn('Piano note display sync note:', err);
      }
    }
  }, [isGuest, currentUser?.uid, currentUser?.email, currentUser?.displayName, currentUser?.currentGroupId, currentUser?.role, currentGroup?.id]);

  const resetPersonalModulationsForKeys = useCallback(async (storageKeys: string[]): Promise<void> => {
    if (!storageKeys || storageKeys.length === 0) return;
    const nextCapos = { ...personalCaposRef.current };
    const nextKeys = { ...personalKeysRef.current };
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
          localStorage.setItem(getPersonalCaposCacheKey(uid, isGuest, currentGroup?.id), JSON.stringify(nextCapos));
        } catch {}
      }
    }
    if (keysChanged) {
      personalKeysRef.current = nextKeys;
      setPersonalKeys(nextKeys);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(getPersonalKeysCacheKey(uid, isGuest, currentGroup?.id), JSON.stringify(nextKeys));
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
      if (err?.code === 'permission-denied') {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      } else {
        console.warn('Reset personal modulations sync note:', err);
      }
    }
  }, [isGuest, currentUser?.uid, currentGroup?.id]);

  // Display Typography, Section Colors & Section Borders (synced with localStorage)
  const [displaySettings, setDisplaySettings] = useState<DisplaySettings>(() => {
    const saved = localStorage.getItem('songbook_display_settings');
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
      localStorage.setItem('songbook_display_settings', JSON.stringify(updated));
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
    const saved = localStorage.getItem('songbook_song_card_metadata');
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
      localStorage.setItem('songbook_song_card_metadata', JSON.stringify(updated));
      return updated;
    });
    showNotification('Enregistré');
  }, [showNotification]);

  const resetDisplaySettings = useCallback(() => {
    setDisplaySettings(DEFAULT_DISPLAY_SETTINGS);
    localStorage.setItem('songbook_display_settings', JSON.stringify(DEFAULT_DISPLAY_SETTINGS));
    setSongCardMetadata(DEFAULT_SONG_CARD_METADATA);
    localStorage.setItem('songbook_song_card_metadata', JSON.stringify(DEFAULT_SONG_CARD_METADATA));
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
      await refreshOfflineStats();
      showNotification({
        title: 'Stockage local réinitialisé',
        message: 'Le cache hors-ligne IndexedDB a été vidé avec succès.',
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
          localStorage.setItem('songbook_current_group_id', found.id);
        }
      } else if (targetCode) {
        const foundByCode = allGroups.find(g => g.inviteCode?.toUpperCase() === targetCode.toUpperCase());
        if (foundByCode && currentGroup?.id !== foundByCode.id) {
          recordGuestJoinedGroup(foundByCode.id);
          setCurrentGroup(foundByCode);
          localStorage.setItem('songbook_current_group_id', foundByCode.id);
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
      localStorage.setItem('songbook_stage_settings', JSON.stringify(updated));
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

  // Save cache to localStorage scoped strictly per library ID
  useEffect(() => {
    if (currentGroup?.id && !isGuest) {
      localStorage.setItem(`songbook_cached_songs_${currentGroup.id}`, JSON.stringify(songs));
    }
  }, [songs, currentGroup?.id, isGuest]);

  useEffect(() => {
    if (currentGroup?.id && !isGuest) {
      localStorage.setItem(`songbook_cached_setlists_${currentGroup.id}`, JSON.stringify(setlists));
    }
  }, [setlists, currentGroup?.id, isGuest]);

  useEffect(() => {
    if (currentGroup?.id && !isGuest) {
      localStorage.setItem(`songbook_cached_setlist_history_${currentGroup.id}`, JSON.stringify(setlistHistory));
    }
  }, [setlistHistory, currentGroup?.id, isGuest]);

  useEffect(() => {
    if (currentGroup?.id && !isGuest) {
      try {
        localStorage.setItem(`songbook_cached_planning_teams_${currentGroup.id}`, JSON.stringify(planningTeams));
        localStorage.setItem(`songbook_cached_planning_locations_${currentGroup.id}`, JSON.stringify(planningLocations));
        localStorage.setItem(`songbook_cached_planning_avail_${currentGroup.id}`, JSON.stringify(planningAvailabilities));
        localStorage.setItem(`songbook_cached_planning_assign_${currentGroup.id}`, JSON.stringify(planningAssignments));
      } catch {}
    }
  }, [planningTeams, planningLocations, planningAvailabilities, planningAssignments, currentGroup?.id, isGuest]);

  useEffect(() => {
    if (currentUser && !isGuest) {
      localStorage.setItem('songbook_user', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('songbook_user');
    }
  }, [currentUser, isGuest]);

  // Ref vers completeSignupCreateLibrary pour utilisation sûre dans onAuthStateChanged
  const completeSignupCreateLibraryRef = useRef<((
    libraryName: string,
    libraryDescription?: string,
    displayNameOverride?: string | { displayName?: string; firstName?: string; lastName?: string }
  ) => Promise<Group>) | null>(null);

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
          const [snap, memberGroupsSnap, ownerGroupsSnap, allGroupsSnap] = await Promise.all([
            getDoc(userRef).catch(() => null),
            getDocs(query(collection(db, 'groups'), where('members', 'array-contains', user.uid))).catch(() => null),
            getDocs(query(collection(db, 'groups'), where('ownerId', '==', user.uid))).catch(() => null),
            isBootstrappedMaster ? getDocs(collection(db, 'groups')).catch(() => null) : Promise.resolve(null)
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

          if (userGroups.length > 0) {
            const preferredId = (typeof window !== 'undefined' ? localStorage.getItem('songbook_current_group_id') : null) || data.currentGroupId;
            const preferredGroup = (preferredId && userGroups.find(g => g.id === preferredId)) || userGroups[0];
            const accessesInGroup = resolveMemberAccesses(
              preferredGroup,
              user.uid,
              data.role as UserRole,
              data.accesses as AccessPermission[] | undefined
            );
            const roleInGroup: UserRole = accessesToLegacyRole(accessesInGroup);
            const rawFirst = typeof data.firstName === 'string' ? data.firstName.trim().slice(0, 80) : undefined;
            const rawLast = typeof data.lastName === 'string' ? data.lastName.trim().slice(0, 80) : undefined;
            const rawPhone = typeof data.phone === 'string' ? sanitizePhoneInput(data.phone) : undefined;
            const resolvedDisplayName = formatMemberDisplayName({
              firstName: rawFirst,
              lastName: rawLast,
              displayName: data.displayName || user.displayName,
              email: data.email || user.email
            }, 'Musicien');
            const mergedUser: UserProfile = stripUndefined({
              uid: user.uid,
              email: data.email || user.email || '',
              displayName: resolvedDisplayName,
              firstName: rawFirst || undefined,
              lastName: rawLast || undefined,
              phone: rawPhone || undefined,
              currentGroupId: preferredGroup.id,
              role: roleInGroup,
              accesses: accessesInGroup,
              personalCapos: sanitizePersonalCapos(data.personalCapos),
              personalKeys: sanitizePersonalKeys(data.personalKeys),
              pianoNoteDisplay: data.pianoNoteDisplay ? sanitizePianoNoteDisplay(data.pianoNoteDisplay) : undefined
            });
            if (!snap || !snap.exists()) {
              setDoc(userRef, {
                ...mergedUser,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
              }, { merge: true }).catch(() => {});
            } else if ((data as Record<string, unknown>).photoURL !== undefined) {
              updateDoc(userRef, { photoURL: deleteField() }).catch(() => {});
            }
            setAllGroups(userGroups);
            setCurrentGroup(preferredGroup);
            if (typeof window !== 'undefined') {
              localStorage.setItem('songbook_current_group_id', preferredGroup.id);
            }
            setCurrentUser(mergedUser);
            setNeedsLibraryOnboarding(false);
            const defaultTabForUser = isMainAppAdmin(mergedUser.email || user.email) ? 'dashboard' : 'repertoire';
            if (wasSignedOutRef.current) {
              wasSignedOutRef.current = false;
              setActiveTabState(defaultTabForUser);
              if (typeof window !== 'undefined') {
                localStorage.setItem('songbook_active_tab', defaultTabForUser);
              }
            } else if (typeof window !== 'undefined' && !localStorage.getItem('songbook_active_tab')) {
              setActiveTabState(defaultTabForUser);
            }
          } else if (completeSignupCreateLibraryRef.current) {
            // Compte déjà créé sans bibliothèque (ex. compte existant antérieur) : créer sa bibliothèque personnelle et entrer directement
            await completeSignupCreateLibraryRef.current('Ma bibliothèque', 'Bibliothèque personnelle');
          } else {
            setAllGroups([]);
            setCurrentGroup(null);
            setCurrentUser(null);
            setNeedsLibraryOnboarding(true);
          }
        } catch (e) {
          console.warn('Firestore user/library fetch note:', e);
          let restored = false;
          if (typeof window !== 'undefined') {
            try {
              const cachedUserRaw = localStorage.getItem('songbook_user');
              const cachedGroupId = localStorage.getItem('songbook_current_group_id');
              if (cachedUserRaw) {
                const parsedUser = JSON.parse(cachedUserRaw) as UserProfile;
                if (parsedUser?.uid === user.uid) {
                  const fallbackGroupId = parsedUser.currentGroupId || cachedGroupId || `lib_${user.uid.slice(0, 8)}`;
                  const fallbackAccesses = normalizeAccessList(parsedUser.accesses, parsedUser.role || 'admin');
                  const fallbackGroup: Group = {
                    id: fallbackGroupId,
                    name: 'Ma bibliothèque',
                    ownerId: user.uid,
                    members: [user.uid],
                    memberRoles: { [user.uid]: parsedUser.role || 'admin' },
                    memberAccesses: { [user.uid]: fallbackAccesses },
                    inviteCode: generateInviteCode()
                  };
                  setAllGroups([fallbackGroup]);
                  setCurrentGroup(fallbackGroup);
                  setCurrentUser(parsedUser);
                  setNeedsLibraryOnboarding(false);
                  restored = true;
                }
              }
            } catch {}
          }
          if (!restored) {
            setNeedsLibraryOnboarding(true);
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
        if (typeof window !== 'undefined') {
          localStorage.removeItem('songbook_user');
          localStorage.removeItem('songbook_current_group_id');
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
    displayNameOverride?: string | { displayName?: string; firstName?: string; lastName?: string }
  ): Promise<Group> => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Vous devez être connecté pour créer une bibliothèque.');
    }

    const cleanName = libraryName.trim();
    if (!cleanName) {
      throw new Error('Veuillez saisir un nom pour votre bibliothèque.');
    }

    const uid = user.uid;
    const cleanEmail = (user.email || '').toLowerCase().trim();
    const overrideObj = typeof displayNameOverride === 'object' && displayNameOverride !== null
      ? displayNameOverride
      : { displayName: typeof displayNameOverride === 'string' ? displayNameOverride : undefined };
    const cleanFirst = overrideObj.firstName?.trim().slice(0, 80) || undefined;
    const cleanLast = overrideObj.lastName?.trim().slice(0, 80) || undefined;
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
      currentGroupId: newId,
      role: 'admin',
      accesses: [...ALL_ACCESSES]
    });

    const memberEntry = stripUndefined({
      uid,
      displayName: finalDisplayName,
      firstName: storedFirst,
      lastName: storedLast,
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
      handleFirestoreError(error, OperationType.CREATE, `groups/${newId}`);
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
      localStorage.setItem('songbook_current_group_id', newId);
    }
    setCurrentUser(userProfile);
    setNeedsLibraryOnboarding(false);
    setActiveTab(permissionsRef.current.isSuperAdmin ? 'dashboard' : 'repertoire');

    showNotification({
      title: 'Bibliothèque créée',
      message: `Identifiant à partager : ${inviteCode}`,
      type: 'success',
      duration: 4500
    });

    return newGroup;
  }, [setActiveTab, showNotification]);

  useEffect(() => {
    completeSignupCreateLibraryRef.current = completeSignupCreateLibrary;
  }, [completeSignupCreateLibrary]);

  // Compléter l'inscription en rejoignant une bibliothèque existante via son identifiant
  const completeSignupJoinLibrary = useCallback(async (
    libraryIdentifier: string,
    displayNameOverride?: string | { displayName?: string; firstName?: string; lastName?: string }
  ): Promise<Group> => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Vous devez être connecté pour rejoindre une bibliothèque.');
    }

    const rawInput = libraryIdentifier.trim();
    const upperCode = rawInput.toUpperCase();
    if (!rawInput) {
      throw new Error("Veuillez saisir l'identifiant de la bibliothèque.");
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
      throw new Error(`Aucune bibliothèque trouvée avec l'identifiant « ${rawInput} ». Vérifiez l'identifiant ou créez votre propre bibliothèque.`);
    }

    const uid = user.uid;
    const cleanEmail = (user.email || '').toLowerCase().trim();
    const overrideObj = typeof displayNameOverride === 'object' && displayNameOverride !== null
      ? displayNameOverride
      : { displayName: typeof displayNameOverride === 'string' ? displayNameOverride : undefined };
    const cleanFirst = overrideObj.firstName?.trim().slice(0, 80) || undefined;
    const cleanLast = overrideObj.lastName?.trim().slice(0, 80) || undefined;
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
    const accessesInLibrary = resolveMemberAccesses(matchedGroup, uid, 'member', ['pupitre']);
    const roleInLibrary: UserRole = accessesToLegacyRole(accessesInLibrary);

    try {
      if (!matchedGroup.members?.includes(uid)) {
        await updateDoc(doc(db, 'groups', matchedGroup.id), {
          members: arrayUnion(uid)
        });
        matchedGroup = {
          ...matchedGroup,
          members: [...(matchedGroup.members || []), uid]
        };
      }

      const memberEntry = stripUndefined({
        uid,
        displayName: finalDisplayName,
        firstName: storedFirst,
        lastName: storedLast,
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
        localStorage.setItem('songbook_current_group_id', matchedGroup.id);
      }
      setCurrentUser(userProfile);
      setNeedsLibraryOnboarding(false);
      setActiveTab(permissionsRef.current.isSuperAdmin ? 'dashboard' : 'repertoire');

      showNotification({
        title: `Bibliothèque « ${matchedGroup.name} » rejointe`,
        message: 'Vous êtes maintenant connecté à la base de données de cette bibliothèque.',
        type: 'success'
      });

      return matchedGroup;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `groups/${matchedGroup.id}`);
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
      throw new Error("Code de bibliothèque invalide.");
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
        throw new Error("Accès visiteur désactivé pour ce code ou code invalide. Créez un compte pour rejoindre cette bibliothèque.");
      }
      throw new Error(e?.message || "Impossible de vérifier le code de la bibliothèque.");
    }

    if (!matchedGroup) {
      throw new Error("Code de bibliothèque invalide ou accès visiteur désactivé par le propriétaire.");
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

  const guestLinkCheckedRef = useRef(false);
  useEffect(() => {
    if (authLoading || guestLinkCheckedRef.current || typeof window === 'undefined') return;
    if (auth.currentUser || isGuest) return;
    guestLinkCheckedRef.current = true;

    try {
      const params = new URLSearchParams(window.location.search);
      const hashParams = window.location.hash ? new URLSearchParams(window.location.hash.replace(/^#/, '')) : null;
      const libraryCodeParam =
        params.get('inviteCode') ||
        params.get('joinCode') ||
        params.get('invite') ||
        params.get('code') ||
        hashParams?.get('inviteCode') ||
        hashParams?.get('joinCode') ||
        hashParams?.get('invite') ||
        hashParams?.get('code');
      if (libraryCodeParam && libraryCodeParam.trim()) {
        const targetSetlistId = (params.get('setlistId') || hashParams?.get('setlistId') || '').trim();
        const targetSongId = (params.get('songId') || params.get('song') || hashParams?.get('songId') || hashParams?.get('song') || '').trim();
        enterGuestMode(libraryCodeParam, {
          ...(targetSetlistId ? { setlistId: targetSetlistId } : {}),
          ...(targetSongId ? { songId: targetSongId } : {}),
        }).catch((err) => {
          showNotification(
            err?.message || "L'accès visiteur est désactivé pour cette bibliothèque. Créez un compte pour la rejoindre.",
            'warning',
            4500
          );
        });
      }
    } catch (e) {
      console.warn('Visitor deep-link note:', e);
    }
  }, [authLoading, isGuest, enterGuestMode, showNotification]);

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
    const unsubMembers = onSnapshot(collection(db, 'groups', targetGroupId, 'members'), (snap) => {
      const mList: UserProfile[] = [];
      const curAccesses = resolveMemberAccesses(currentGroup, currentUser.uid, currentUser.role, currentUser.accesses);
      const canEditOtherMembers =
        isSuperAdmin ||
        currentGroup.ownerId === currentUser.uid ||
        curAccesses.includes('admin') ||
        curAccesses.includes('setlists');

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
      const loadLibraryLocalCache = <T extends { id?: string }>(key: string): T[] => {
        try {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return [];
            const seen = new Set<string>();
            return parsed.filter((item): item is T => {
              if (!item || typeof item !== 'object') return false;
              const itemId = typeof item.id === 'string' ? item.id : '';
              if (!itemId || seen.has(itemId)) return false;
              seen.add(itemId);
              return true;
            });
          }
        } catch {}
        return [];
      };

      const cachedSongs = loadLibraryLocalCache<Song>(`songbook_cached_songs_${targetGroupId}`);
      const cachedSetlists = loadLibraryLocalCache<Setlist>(`songbook_cached_setlists_${targetGroupId}`);
      const cachedHistory = loadLibraryLocalCache<SetlistHistoryRecord>(`songbook_cached_setlist_history_${targetGroupId}`);
      const cachedPads = loadLibraryLocalCache<CustomPad>(`songbook_cached_custom_pads_${targetGroupId}`);
      const cachedPlanningTeams = loadLibraryLocalCache<PlanningTeam>(`songbook_cached_planning_teams_${targetGroupId}`);
      const cachedPlanningLocations = loadLibraryLocalCache<PlanningLocation>(`songbook_cached_planning_locations_${targetGroupId}`);
      const cachedPlanningAvail = loadLibraryLocalCache<PlanningAvailability>(`songbook_cached_planning_avail_${targetGroupId}`);
      const cachedPlanningAssign = loadLibraryLocalCache<PlanningAssignment>(`songbook_cached_planning_assign_${targetGroupId}`);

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
    const unsubSongs = onSnapshot(collection(db, 'groups', targetGroupId, 'songs'), (snapshot) => {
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
        songsServerReadyGroupRef.current = targetGroupId;
        reconcileOrphanedSetlistSongs();
      }
    }, (error) => {
      if (error?.code !== 'unavailable') {
        console.warn('Firestore library songs snapshot notice:', error.message);
      }
    });

    // 2. Sync Setlists from /groups/{groupId}/setlists
    hasSetlistsBaselineGroupRef.current = null;
    const unsubSetlists = onSnapshot(collection(db, 'groups', targetGroupId, 'setlists'), (snapshot) => {
      const deletedSetlistIds = isGuest ? new Set<string>() : getDeletedSetlistIds();
      const loadedSetlists: Setlist[] = [];
      snapshot.forEach((d) => {
        if (!deletedSetlistIds.has(d.id)) {
          loadedSetlists.push({ ...d.data(), id: d.id, groupId: targetGroupId } as Setlist);
        }
      });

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
        console.warn('Firestore library setlists snapshot notice:', error.message);
      }
    });

    // 3. Sync Setlist History from /groups/{groupId}/setlist_history (members only)
    let unsubHistory: (() => void) | null = null;
    if (!isGuest) {
      unsubHistory = onSnapshot(collection(db, 'groups', targetGroupId, 'setlist_history'), (snapshot) => {
        const deletedHistoryIds = getDeletedHistoryIds();
        const loadedHistory: SetlistHistoryRecord[] = [];
        snapshot.forEach((d) => {
          if (!deletedHistoryIds.has(d.id)) {
            loadedHistory.push({ ...d.data(), id: d.id, groupId: targetGroupId } as SetlistHistoryRecord);
          }
        });
        setSetlistHistory(loadedHistory.sort((a, b) => b.date.localeCompare(a.date)));
      }, (error) => {
        if (error?.code !== 'unavailable') {
          console.warn('Firestore library setlist history snapshot notice:', error.message);
        }
      });
    } else {
      setSetlistHistory([]);
    }

    // 4. Sync Custom Audio Pads from /groups/{groupId}/custom_pads
    const unsubPads = onSnapshot(collection(db, 'groups', targetGroupId, 'custom_pads'), (snapshot) => {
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
    let unsubMemberGroups: (() => void) | null = null;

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

      unsubPlanningAvail = onSnapshot(collection(db, 'groups', targetGroupId, 'planning_availabilities'), (snapshot) => {
        const list: PlanningAvailability[] = [];
        snapshot.forEach((d) => {
          list.push({ ...d.data(), id: d.id, groupId: targetGroupId } as PlanningAvailability);
        });
        setPlanningAvailabilities(list);
      }, (error) => {
        if (error?.code !== 'unavailable') {
          console.warn('Firestore planning availabilities snapshot notice:', error.message);
        }
      });

      unsubPlanningAssign = onSnapshot(collection(db, 'groups', targetGroupId, 'planning_assignments'), (snapshot) => {
        const list: PlanningAssignment[] = [];
        snapshot.forEach((d) => {
          list.push({ ...d.data(), id: d.id, groupId: targetGroupId } as PlanningAssignment);
        });
        setPlanningAssignments(list.sort((a, b) => (a.date || '').localeCompare(b.date || '')));
      }, (error) => {
        if (error?.code !== 'unavailable') {
          console.warn('Firestore planning assignments snapshot notice:', error.message);
        }
      });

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

      unsubMemberGroups = onSnapshot(collection(db, 'groups', targetGroupId, 'member_groups'), (snapshot) => {
        const list: MemberGroup[] = [];
        snapshot.forEach((d) => {
          list.push({ ...d.data(), id: d.id, groupId: targetGroupId } as MemberGroup);
        });
        setMemberGroups(list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fr')));
        if (!snapshot.metadata.fromCache) {
          setMemberGroupsSyncedGroupId(targetGroupId);
        }
      }, (error) => {
        if (error?.code !== 'unavailable') {
          console.warn('Firestore member groups snapshot notice:', error.message);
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
      if (unsubMemberGroups) unsubMemberGroups();
    };
  }, [currentGroup?.id, currentUser?.uid, isGuest]);

  // Sync user notification read state & latest changelog entries for Member Dashboard
  useEffect(() => {
    if (isGuest || !currentUser?.uid) {
      setReadNotificationIds([]);
      setHasNotificationStateDoc(false);
      setDashboardChangelogEntries([]);
      return;
    }
    const uid = currentUser.uid;
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem(`melobook_read_notifs_${uid}`);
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
          const data = snap.data() as { readIds?: unknown };
          const ids = Array.isArray(data?.readIds)
            ? data.readIds.filter((x): x is string => typeof x === 'string').slice(0, 200)
            : [];
          setReadNotificationIds(ids);
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem(`melobook_read_notifs_${uid}`, JSON.stringify(ids));
            } catch {}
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

    return () => {
      unsubNotifState();
      unsubChangelog();
    };
  }, [currentUser?.uid, isGuest]);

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
        const targetId = prev?.id || (typeof window !== 'undefined' ? localStorage.getItem('songbook_current_group_id') : null);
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

  // Configuration globale de l'app (Logo, couleurs, police) - lecture universelle, écriture Admin Suprême
  const [appBranding, setAppBranding] = useState<AppBrandingConfig>(() => readCachedBrandingConfig());

  useEffect(() => {
    applyAppBrandingToDocument(appBranding);
  }, [appBranding]);

  useEffect(() => {
    const brandingRef = doc(db, 'app_config', 'branding');
    const unsubBranding = onSnapshot(brandingRef, (snap) => {
      if (snap.exists()) {
        setAppBranding(sanitizeBrandingConfig({ id: 'branding', ...snap.data() }));
      } else {
        setAppBranding(DEFAULT_APP_BRANDING);
      }
    }, (err) => {
      if (err?.code !== 'unavailable' && err?.code !== 'permission-denied') {
        console.warn('App branding sync note:', err.message);
      }
    });
    return () => unsubBranding();
  }, []);

  const saveAppBranding = useCallback(async (nextConfig: AppBrandingConfig): Promise<void> => {
    const authUid = auth.currentUser?.uid;
    if (!isSuperAdmin || !authUid) {
      showNotification("Seul l'Admin Suprême peut modifier la configuration globale de l'application", 'error');
      throw new Error('Unauthorized');
    }
    const clean = sanitizeBrandingConfig(nextConfig);
    setAppBranding(clean);
    applyAppBrandingToDocument(clean);

    try {
      await setDoc(doc(db, 'app_config', 'branding'), {
        id: 'branding',
        logoMode: clean.logoMode,
        customLogoDataUrl: clean.customLogoDataUrl ?? null,
        accentColor: clean.accentColor,
        lightBgColor: clean.lightBgColor,
        lightSurfaceColor: clean.lightSurfaceColor,
        darkBgColor: clean.darkBgColor,
        darkSurfaceColor: clean.darkSurfaceColor,
        fontFamily: clean.fontFamily,
        updatedBy: authUid,
        updatedAt: serverTimestamp()
      });
      showNotification({
        title: 'Identité globale mise à jour',
        message: "Le logo, les couleurs et la police ont été appliqués à toute l'application.",
        type: 'success'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'app_config/branding');
    }
  }, [isSuperAdmin, showNotification]);

  const resetAppBranding = useCallback(async (): Promise<void> => {
    await saveAppBranding(DEFAULT_APP_BRANDING);
  }, [saveAppBranding]);

  // Configuration globale Open Graph (métadonnées & image de partage) - lecture universelle, écriture Admin Suprême
  const [openGraphConfig, setOpenGraphConfig] = useState<OpenGraphConfig>(DEFAULT_OPEN_GRAPH_CONFIG);

  useEffect(() => {
    applyOpenGraphToDocument(openGraphConfig);
  }, [openGraphConfig]);

  useEffect(() => {
    const ogRef = doc(db, 'app_config', 'open_graph');
    const unsubOg = onSnapshot(ogRef, (snap) => {
      if (snap.exists()) {
        setOpenGraphConfig(sanitizeOpenGraphConfig({ id: 'open_graph', ...snap.data() }));
      } else {
        setOpenGraphConfig(DEFAULT_OPEN_GRAPH_CONFIG);
      }
    }, (err) => {
      if (err?.code !== 'unavailable' && err?.code !== 'permission-denied') {
        console.warn('Open Graph sync note:', err.message);
      }
    });
    return () => unsubOg();
  }, []);

  const saveOpenGraphConfig = useCallback(async (nextConfig: OpenGraphConfig): Promise<void> => {
    const authUid = auth.currentUser?.uid;
    if (!isSuperAdmin || !authUid) {
      showNotification("Seul l'Admin Suprême peut modifier la configuration Open Graph", 'error');
      throw new Error('Unauthorized');
    }
    const clean = sanitizeOpenGraphConfig(nextConfig);
    setOpenGraphConfig(clean);
    applyOpenGraphToDocument(clean);

    try {
      await setDoc(doc(db, 'app_config', 'open_graph'), {
        id: 'open_graph',
        siteName: clean.siteName,
        title: clean.title,
        description: clean.description,
        twitterCard: clean.twitterCard,
        imageMode: clean.imageMode,
        imageAspectRatio: clean.imageAspectRatio,
        customImageDataUrl: clean.customImageDataUrl ?? null,
        imageVersion: clean.imageVersion,
        updatedBy: authUid,
        updatedAt: serverTimestamp()
      });
      fetch('/api/open-graph/refresh', { method: 'POST' }).catch(() => {});
      showNotification({
        title: 'Protocole Open Graph mis à jour',
        message: 'Les métadonnées et la vignette de partage social ont été enregistrées.',
        type: 'success'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'app_config/open_graph');
    }
  }, [isSuperAdmin, showNotification]);

  const resetOpenGraphConfig = useCallback(async (): Promise<void> => {
    await saveOpenGraphConfig({
      ...DEFAULT_OPEN_GRAPH_CONFIG,
      imageVersion: Date.now()
    });
  }, [saveOpenGraphConfig]);

  // Configuration globale des instruments et voix par défaut (lecture universelle, écriture Admin Suprême)
  const [memberSkillsConfig, setMemberSkillsConfig] = useState<MemberSkillsConfig>(() => readCachedMemberSkillsConfig());

  useEffect(() => {
    const skillsRef = doc(db, 'app_config', 'member_skills');
    const unsubSkills = onSnapshot(skillsRef, (snap) => {
      if (snap.exists()) {
        const clean = sanitizeMemberSkillsConfig({ id: 'member_skills', ...snap.data() });
        setMemberSkillsConfig(clean);
        writeCachedMemberSkillsConfig(clean);
      } else {
        setMemberSkillsConfig(DEFAULT_MEMBER_SKILLS_CONFIG);
      }
    }, (err) => {
      if (err?.code !== 'unavailable' && err?.code !== 'permission-denied') {
        console.warn('Member skills sync note:', err.message);
      }
    });
    return () => unsubSkills();
  }, []);

  const saveMemberSkillsConfig = useCallback(async (
    nextConfig: MemberSkillsConfig,
    mutation?: MemberSkillsMutation
  ): Promise<number> => {
    const authUid = auth.currentUser?.uid;
    if (!isSuperAdmin || !authUid) {
      showNotification("Seul l'Admin Suprême peut modifier les instruments et voix par défaut", 'error');
      throw new Error('Unauthorized');
    }
    const clean = sanitizeMemberSkillsConfig(nextConfig);
    setMemberSkillsConfig(clean);
    writeCachedMemberSkillsConfig(clean);

    try {
      await setDoc(doc(db, 'app_config', 'member_skills'), {
        id: 'member_skills',
        instruments: clean.instruments,
        vocalRoles: clean.vocalRoles,
        voiceTypes: clean.voiceTypes,
        regieRoles: clean.regieRoles,
        updatedBy: authUid,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'app_config/member_skills');
    }

    const hasMutations = Boolean(
      mutation &&
      ((mutation.instrumentRenames?.length || 0) > 0 ||
        (mutation.instrumentDeletions?.length || 0) > 0 ||
        (mutation.vocalRoleRenames?.length || 0) > 0 ||
        (mutation.vocalRoleDeletions?.length || 0) > 0 ||
        (mutation.voiceTypeRenames?.length || 0) > 0 ||
        (mutation.voiceTypeDeletions?.length || 0) > 0 ||
        (mutation.regieRoleRenames?.length || 0) > 0 ||
        (mutation.regieRoleDeletions?.length || 0) > 0)
    );

    let updatedProfilesCount = 0;
    if (hasMutations && mutation) {
      try {
        const groupsSnap = await getDocs(collection(db, 'groups'));
        let batch = writeBatch(db);
        let batchOps = 0;

        for (const groupDoc of groupsSnap.docs) {
          const groupHasCustomRegie = Array.isArray((groupDoc.data() as Partial<Group>)?.regieRoles);
          const groupMutation: MemberSkillsMutation = groupHasCustomRegie
            ? { ...mutation, regieRoleRenames: undefined, regieRoleDeletions: undefined }
            : mutation;
          const membersSnap = await getDocs(collection(db, 'groups', groupDoc.id, 'members'));
          for (const memberDoc of membersSnap.docs) {
            const mData = memberDoc.data() as Record<string, unknown>;
            const rawInst = Array.isArray(mData.instruments)
              ? mData.instruments.filter((x): x is string => typeof x === 'string')
              : [];
            const rawVoc = Array.isArray(mData.vocalRoles)
              ? mData.vocalRoles.filter((x): x is string => typeof x === 'string')
              : [];
            const rawRegie = Array.isArray(mData.regieRoles)
              ? mData.regieRoles.filter((x): x is string => typeof x === 'string')
              : [];
            const rawVocalProfile = sanitizeVocalProfile(mData.vocalProfile);
            const migrated = applySkillsMutationToProfile(rawInst, rawVoc, groupMutation, rawVocalProfile, rawRegie);
            if (!migrated.changed) continue;

            const patch: Record<string, unknown> = {
              instruments: migrated.instruments,
              vocalRoles: migrated.vocalRoles,
              ...(Array.isArray(mData.regieRoles) ? { regieRoles: migrated.regieRoles } : {}),
              updatedAt: serverTimestamp()
            };
            if (migrated.vocalProfileChanged) {
              patch.vocalProfile = migrated.vocalProfile;
            }
            if ('photoURL' in mData) patch.photoURL = deleteField();
            if ('bio' in mData) patch.bio = deleteField();

            batch.update(memberDoc.ref, patch);
            batchOps += 1;
            updatedProfilesCount += 1;
            if (batchOps >= 400) {
              await batch.commit();
              batch = writeBatch(db);
              batchOps = 0;
            }
          }
        }
        if (batchOps > 0) {
          await batch.commit();
        }
      } catch (err) {
        console.warn('Member skills propagation note:', err);
      }

      const activeGroupHasCustomRegie = Array.isArray(currentGroup?.regieRoles);
      const localMutation: MemberSkillsMutation = activeGroupHasCustomRegie
        ? { ...mutation, regieRoleRenames: undefined, regieRoleDeletions: undefined }
        : mutation;

      setAllUsers(prev => prev.map(u => {
        const migrated = applySkillsMutationToProfile(u.instruments, u.vocalRoles, localMutation, u.vocalProfile, u.regieRoles);
        return migrated.changed
          ? {
              ...u,
              instruments: migrated.instruments,
              vocalRoles: migrated.vocalRoles,
              ...(Array.isArray(u.regieRoles) ? { regieRoles: migrated.regieRoles } : {}),
              ...(migrated.vocalProfileChanged ? { vocalProfile: migrated.vocalProfile } : {})
            }
          : u;
      }));
    }

    showNotification({
      title: 'Référentiel instruments, voix & régie enregistré',
      message: updatedProfilesCount > 0
        ? `Catalogue mis à jour et ${updatedProfilesCount} fiche${updatedProfilesCount > 1 ? 's' : ''} membre${updatedProfilesCount > 1 ? 's' : ''} actualisée${updatedProfilesCount > 1 ? 's' : ''}.`
        : "Les choix par défaut ont été appliqués à toute l'application.",
      type: 'success'
    });

    return updatedProfilesCount;
  }, [isSuperAdmin, currentGroup?.regieRoles, showNotification]);

  const saveGroupRegieRolesConfig = useCallback(async (
    regieRoles: string[] | null,
    mutation?: MemberSkillsMutation
  ): Promise<number> => {
    if (blockIfGuest() || !currentGroup?.id || !currentUser?.uid) {
      throw new Error('Unauthorized');
    }
    const curAccesses = resolveMemberAccesses(currentGroup, currentUser.uid, currentUser.role, currentUser.accesses);
    const canEdit =
      isSuperAdmin ||
      currentGroup.ownerId === currentUser.uid ||
      curAccesses.includes('admin');
    if (!canEdit) {
      showNotification('Seuls les administrateurs de cette bibliothèque peuvent modifier les rôles Régie.', 'error');
      throw new Error('Unauthorized');
    }

    const nextRegieRoles = regieRoles === null
      ? null
      : sanitizeSkillList(regieRoles, [], MAX_DEFAULT_REGIE_ROLES);

    try {
      await updateDoc(doc(db, 'groups', currentGroup.id), {
        regieRoles: nextRegieRoles,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `groups/${currentGroup.id}`);
    }

    setAllGroups(prev => prev.map(g => (g.id === currentGroup.id ? { ...g, regieRoles: nextRegieRoles } : g)));
    setCurrentGroup(prev => (prev && prev.id === currentGroup.id ? { ...prev, regieRoles: nextRegieRoles } : prev));

    let updatedProfilesCount = 0;
    const hasRegieMutations = Boolean(
      mutation && ((mutation.regieRoleRenames?.length || 0) > 0 || (mutation.regieRoleDeletions?.length || 0) > 0)
    );

    if (hasRegieMutations && mutation) {
      try {
        const membersSnap = await getDocs(collection(db, 'groups', currentGroup.id, 'members'));
        let batch = writeBatch(db);
        let batchOps = 0;

        for (const memberDoc of membersSnap.docs) {
          const mData = memberDoc.data() as Record<string, unknown>;
          if (!Array.isArray(mData.regieRoles)) continue;
          const rawRegie = mData.regieRoles.filter((x): x is string => typeof x === 'string');
          const res = applySkillMutationsToList(
            rawRegie,
            mutation.regieRoleRenames,
            mutation.regieRoleDeletions,
            MAX_MEMBER_REGIE_ROLES
          );
          if (!res.changed) continue;
          batch.update(memberDoc.ref, {
            regieRoles: res.next,
            updatedAt: serverTimestamp()
          });
          batchOps += 1;
          updatedProfilesCount += 1;
          if (batchOps >= 400) {
            await batch.commit();
            batch = writeBatch(db);
            batchOps = 0;
          }
        }
        if (batchOps > 0) {
          await batch.commit();
        }
      } catch (err) {
        console.warn('Group regie roles propagation note:', err);
      }

      setAllUsers(prev => prev.map(u => {
        if (!Array.isArray(u.regieRoles)) return u;
        const res = applySkillMutationsToList(
          u.regieRoles,
          mutation.regieRoleRenames,
          mutation.regieRoleDeletions,
          MAX_MEMBER_REGIE_ROLES
        );
        return res.changed ? { ...u, regieRoles: res.next } : u;
      }));
    }

    showNotification({
      title: nextRegieRoles === null ? 'Rôles Régie réinitialisés' : 'Rôles Régie enregistrés',
      message: nextRegieRoles === null
        ? 'Cette bibliothèque utilise désormais le référentiel standard.'
        : updatedProfilesCount > 0
          ? `Liste mise à jour et ${updatedProfilesCount} fiche${updatedProfilesCount > 1 ? 's' : ''} actualisée${updatedProfilesCount > 1 ? 's' : ''}.`
          : `Rôles Régie mis à jour pour « ${currentGroup.name} ».`,
      type: 'success'
    });

    return updatedProfilesCount;
  }, [blockIfGuest, currentGroup, currentUser, isSuperAdmin, showNotification]);

  const resetMemberSkillsConfig = useCallback(async (): Promise<void> => {
    await saveMemberSkillsConfig(DEFAULT_MEMBER_SKILLS_CONFIG);
  }, [saveMemberSkillsConfig]);

  // Configuration globale des types d'événements du Planning (lecture universelle, écriture Admin Suprême)
  const [planningEventTypesConfig, setPlanningEventTypesConfig] = useState<PlanningEventTypesConfig>(
    () => readCachedPlanningEventTypesConfig()
  );

  useEffect(() => {
    const eventTypesRef = doc(db, 'app_config', 'event_types');
    const unsubEventTypes = onSnapshot(eventTypesRef, (snap) => {
      if (snap.exists()) {
        const clean = sanitizePlanningEventTypesConfig({ id: 'event_types', ...snap.data() });
        setPlanningEventTypesConfig(clean);
        writeCachedPlanningEventTypesConfig(clean);
      } else {
        setPlanningEventTypesConfig(DEFAULT_PLANNING_EVENT_TYPES_CONFIG);
      }
    }, (err) => {
      if (err?.code !== 'unavailable' && err?.code !== 'permission-denied') {
        console.warn('Planning event types sync note:', err.message);
      }
    });
    return () => unsubEventTypes();
  }, []);

  const savePlanningEventTypesConfig = useCallback(async (nextEventTypes: string[]): Promise<void> => {
    const authUid = auth.currentUser?.uid;
    if (!isSuperAdmin || !authUid) {
      showNotification("Seul l'Admin Suprême peut modifier les types d'événements", 'error');
      throw new Error('Unauthorized');
    }
    const clean = sanitizePlanningEventTypesConfig({ id: 'event_types', eventTypes: nextEventTypes });
    setPlanningEventTypesConfig(clean);
    writeCachedPlanningEventTypesConfig(clean);

    try {
      await setDoc(doc(db, 'app_config', 'event_types'), {
        id: 'event_types',
        eventTypes: clean.eventTypes,
        updatedBy: authUid,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'app_config/event_types');
    }

    showNotification({
      title: 'Types d’événements enregistrés',
      message: 'La liste globale des types d’événements a été mise à jour.',
      type: 'success'
    });
  }, [isSuperAdmin, showNotification]);

  const resetPlanningEventTypesConfig = useCallback(async (): Promise<void> => {
    await savePlanningEventTypesConfig(DEFAULT_PLANNING_EVENT_TYPES_CONFIG.eventTypes);
  }, [savePlanningEventTypesConfig]);

  // Configuration globale de l'ordre des menus (lecture universelle, écriture Admin Suprême)
  const [navigationMenuConfig, setNavigationMenuConfig] = useState<NavigationMenuConfig>(
    () => readCachedNavigationMenuConfig()
  );

  useEffect(() => {
    const navRef = doc(db, 'app_config', 'navigation_menu');
    const unsubNav = onSnapshot(navRef, (snap) => {
      if (snap.exists()) {
        const clean = sanitizeNavigationMenuConfig({ id: 'navigation_menu', ...snap.data() });
        setNavigationMenuConfig(clean);
        writeCachedNavigationMenuConfig(clean);
      } else {
        setNavigationMenuConfig(DEFAULT_NAVIGATION_MENU_CONFIG);
      }
    }, (err) => {
      if (err?.code !== 'unavailable' && err?.code !== 'permission-denied') {
        console.warn('Navigation menu sync note:', err.message);
      }
    });
    return () => unsubNav();
  }, []);

  const saveNavigationMenuConfig = useCallback(async (nextConfig: NavigationMenuConfig): Promise<void> => {
    const authUid = auth.currentUser?.uid;
    if (!isSuperAdmin || !authUid) {
      showNotification("Seul l'Admin Suprême peut modifier l'organisation globale des menus", 'error');
      throw new Error('Unauthorized');
    }
    const clean = sanitizeNavigationMenuConfig(nextConfig);
    setNavigationMenuConfig(clean);
    writeCachedNavigationMenuConfig(clean);

    try {
      await setDoc(doc(db, 'app_config', 'navigation_menu'), {
        id: 'navigation_menu',
        groups: clean.groups.map(g => ({
          id: g.id,
          label: g.label,
          items: g.items
        })),
        desktopNavOrder: clean.desktopNavOrder,
        updatedBy: authUid,
        updatedAt: serverTimestamp()
      });
      showNotification({
        title: 'Menus enregistrés globalement',
        message: "L'ordre des groupes et des menus a été appliqué à toute l'application.",
        type: 'success'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'app_config/navigation_menu');
    }
  }, [isSuperAdmin, showNotification]);

  const resetNavigationMenuConfig = useCallback(async (): Promise<void> => {
    await saveNavigationMenuConfig(DEFAULT_NAVIGATION_MENU_CONFIG);
  }, [saveNavigationMenuConfig]);

  // Configuration globale des catégories de chants exclues (lecture universelle, écriture Admin Suprême)
  const [songCategoriesConfig, setSongCategoriesConfig] = useState<SongCategoriesConfig>(
    () => loadCachedSongCategoriesConfig()
  );

  useEffect(() => {
    const catRef = doc(db, 'app_config', 'song_categories');
    const unsubCat = onSnapshot(catRef, (snap) => {
      if (snap.exists()) {
        const clean = sanitizeSongCategoriesConfig({ id: 'song_categories', ...snap.data() });
        setSongCategoriesConfig(clean);
        saveCachedSongCategoriesConfig(clean);
      } else {
        setSongCategoriesConfig(DEFAULT_SONG_CATEGORIES_CONFIG);
      }
    }, (err) => {
      if (err?.code !== 'unavailable' && err?.code !== 'permission-denied') {
        console.warn('Song categories config sync note:', err.message);
      }
    });
    return () => unsubCat();
  }, []);

  const saveSongCategoriesConfig = useCallback(async (nextExcludedTags: string[]): Promise<void> => {
    const authUid = auth.currentUser?.uid;
    if (!isSuperAdmin || !authUid) {
      showNotification("Seul l'Admin Suprême peut modifier la liste globale d'exclusion", 'error');
      throw new Error('Unauthorized');
    }
    const clean = sanitizeSongCategoriesConfig({ id: 'song_categories', excludedTags: nextExcludedTags });
    setSongCategoriesConfig(clean);
    saveCachedSongCategoriesConfig(clean);

    try {
      await setDoc(doc(db, 'app_config', 'song_categories'), {
        id: 'song_categories',
        excludedTags: clean.excludedTags,
        updatedBy: authUid,
        updatedAt: serverTimestamp()
      });
      showNotification({
        title: 'Exclusions enregistrées',
        message: `${clean.excludedTags.length} catégorie(s) exclue(s) appliquée(s) globalement.`,
        type: 'success'
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'app_config/song_categories');
    }
  }, [isSuperAdmin, showNotification]);

  const resetSongCategoriesConfig = useCallback(async (): Promise<void> => {
    await saveSongCategoriesConfig(DEFAULT_SONG_CATEGORIES_CONFIG.excludedTags);
  }, [saveSongCategoriesConfig]);

  // Catégories de chants partagées par bibliothèque (stockées sur /groups/{groupId})
  const libraryCustomCategories = useMemo(
    () => sanitizeCategoryList(currentGroup?.customCategories, MAX_CUSTOM_CATEGORIES),
    [currentGroup?.customCategories]
  );
  const libraryHiddenCategories = useMemo(
    () => sanitizeCategoryList(currentGroup?.hiddenCategories, MAX_HIDDEN_CATEGORIES),
    [currentGroup?.hiddenCategories]
  );

  const persistGroupCategories = useCallback(async (
    nextCustom: string[],
    nextHidden: string[]
  ): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const groupId = currentGroup?.id;
    if (!groupId) {
      showNotification('Aucune bibliothèque active sélectionnée', 'error');
      return false;
    }
    if (!permissionsRef.current.canManageSongs) {
      showNotification("Vous n'avez pas les droits pour modifier les catégories de cette bibliothèque", 'error');
      return false;
    }
    const cleanCustom = sanitizeCategoryList(nextCustom, MAX_CUSTOM_CATEGORIES);
    const cleanHidden = sanitizeCategoryList(nextHidden, MAX_HIDDEN_CATEGORIES);

    try {
      await updateDoc(doc(db, 'groups', groupId), {
        customCategories: cleanCustom,
        hiddenCategories: cleanHidden,
        updatedAt: serverTimestamp()
      });
      setAllGroups(prev => prev.map(g => (
        g.id === groupId ? { ...g, customCategories: cleanCustom, hiddenCategories: cleanHidden } : g
      )));
      setCurrentGroup(prev => (
        prev && prev.id === groupId ? { ...prev, customCategories: cleanCustom, hiddenCategories: cleanHidden } : prev
      ));
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}`);
      return false;
    }
  }, [blockIfGuest, currentGroup?.id, showNotification]);

  const commitSongTagPatches = useCallback(async (
    patches: Array<{ songId: string; tags: string[] }>
  ): Promise<number> => {
    const groupId = currentGroup?.id;
    if (!groupId || patches.length === 0) return 0;

    const BATCH_LIMIT = 400;
    for (let i = 0; i < patches.length; i += BATCH_LIMIT) {
      const slice = patches.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const patch of slice) {
        batch.update(doc(db, 'groups', groupId, 'songs', patch.songId), {
          tags: patch.tags,
          updatedAt: serverTimestamp()
        });
      }
      await batch.commit();
    }

    const patchMap = new Map(patches.map(p => [p.songId, p.tags]));
    setSongs(prev => prev.map(s => (patchMap.has(s.id) ? { ...s, tags: patchMap.get(s.id)! } : s)));
    setSelectedSong(prev => (prev && patchMap.has(prev.id) ? { ...prev, tags: patchMap.get(prev.id)! } : prev));
    return patches.length;
  }, [currentGroup?.id]);

  const createLibraryCategory = useCallback(async (name: string): Promise<boolean> => {
    const trimmed = name.trim().slice(0, 60);
    if (!trimmed) return false;
    const key = normalizeCategoryKey(trimmed);
    const nextHidden = libraryHiddenCategories.filter(c => normalizeCategoryKey(c) !== key);
    const alreadyCustom = libraryCustomCategories.some(c => normalizeCategoryKey(c) === key);
    const nextCustom = alreadyCustom ? libraryCustomCategories : [...libraryCustomCategories, trimmed];
    if (alreadyCustom && nextHidden.length === libraryHiddenCategories.length) return true;
    return persistGroupCategories(nextCustom, nextHidden);
  }, [libraryCustomCategories, libraryHiddenCategories, persistGroupCategories]);

  const renameLibraryCategory = useCallback(async (
    oldName: string,
    newName: string
  ): Promise<{ updatedSongs: number; ok: boolean }> => {
    if (blockIfGuest()) return { updatedSongs: 0, ok: false };
    const groupId = currentGroup?.id;
    const trimmedOld = oldName.trim();
    const trimmedNew = newName.trim().slice(0, 60);
    if (!groupId || !trimmedOld || !trimmedNew || !permissionsRef.current.canManageSongs) {
      return { updatedSongs: 0, ok: false };
    }
    const oldKey = normalizeCategoryKey(trimmedOld);
    const newKey = normalizeCategoryKey(trimmedNew);
    if (trimmedOld === trimmedNew) return { updatedSongs: 0, ok: true };

    const isDefaultOld = DEFAULT_CATEGORY_SUGGESTIONS.some(c => normalizeCategoryKey(c) === oldKey);
    const isDefaultNew = DEFAULT_CATEGORY_SUGGESTIONS.some(c => normalizeCategoryKey(c) === newKey);

    let nextCustom = libraryCustomCategories.filter(c => normalizeCategoryKey(c) !== oldKey);
    if (!isDefaultNew && !nextCustom.some(c => normalizeCategoryKey(c) === newKey)) {
      nextCustom = [...nextCustom, trimmedNew];
    }

    let nextHidden = libraryHiddenCategories.filter(c => normalizeCategoryKey(c) !== newKey);
    if (isDefaultOld && oldKey !== newKey) {
      const canonicalOld = DEFAULT_CATEGORY_SUGGESTIONS.find(c => normalizeCategoryKey(c) === oldKey) || trimmedOld;
      if (!nextHidden.some(c => normalizeCategoryKey(c) === oldKey)) {
        nextHidden = [...nextHidden, canonicalOld];
      }
    }

    const ok = await persistGroupCategories(nextCustom, nextHidden);
    if (!ok) return { updatedSongs: 0, ok: false };

    const patches: Array<{ songId: string; tags: string[] }> = [];
    for (const song of songs) {
      const { nextTags, changed } = renameTagInList(song.tags, trimmedOld, trimmedNew);
      if (changed) {
        patches.push({ songId: song.id, tags: nextTags });
      }
    }

    try {
      const updatedSongs = await commitSongTagPatches(patches);
      return { updatedSongs, ok: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/songs`);
      return { updatedSongs: 0, ok: false };
    }
  }, [blockIfGuest, commitSongTagPatches, currentGroup?.id, libraryCustomCategories, libraryHiddenCategories, persistGroupCategories, songs]);

  const deleteLibraryCategory = useCallback(async (
    name: string,
    removeFromSongs: boolean
  ): Promise<{ updatedSongs: number; ok: boolean }> => {
    if (blockIfGuest()) return { updatedSongs: 0, ok: false };
    const groupId = currentGroup?.id;
    const trimmed = name.trim();
    if (!groupId || !trimmed || !permissionsRef.current.canManageSongs) return { updatedSongs: 0, ok: false };
    const key = normalizeCategoryKey(trimmed);

    const nextCustom = libraryCustomCategories.filter(c => normalizeCategoryKey(c) !== key);
    const defaultMatch = DEFAULT_CATEGORY_SUGGESTIONS.find(c => normalizeCategoryKey(c) === key);
    const nextHidden = defaultMatch && !libraryHiddenCategories.some(c => normalizeCategoryKey(c) === key)
      ? [...libraryHiddenCategories, defaultMatch]
      : libraryHiddenCategories;

    const ok = await persistGroupCategories(nextCustom, nextHidden);
    if (!ok) return { updatedSongs: 0, ok: false };

    if (!removeFromSongs) return { updatedSongs: 0, ok: true };

    const patches: Array<{ songId: string; tags: string[] }> = [];
    for (const song of songs) {
      if (!song.tags?.some(t => normalizeCategoryKey(t) === key)) continue;
      const nextTags = song.tags.filter(t => normalizeCategoryKey(t) !== key);
      patches.push({ songId: song.id, tags: nextTags });
    }

    try {
      const updatedSongs = await commitSongTagPatches(patches);
      return { updatedSongs, ok: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/songs`);
      return { updatedSongs: 0, ok: false };
    }
  }, [blockIfGuest, commitSongTagPatches, currentGroup?.id, libraryCustomCategories, libraryHiddenCategories, persistGroupCategories, songs]);

  const restoreDefaultLibraryCategories = useCallback(async (): Promise<void> => {
    await persistGroupCategories(libraryCustomCategories, []);
  }, [libraryCustomCategories, persistGroupCategories]);

  const cleanExcludedTagsFromSongs = useCallback(async (): Promise<{ cleanedSongs: number; removedOccurrences: number }> => {
    if (blockIfGuest() || !permissionsRef.current.canManageSongs || !currentGroup?.id) {
      return { cleanedSongs: 0, removedOccurrences: 0 };
    }
    const usage = collectExcludedTagUsage(songs, songCategoriesConfig.excludedTags);
    if (usage.affectedSongs.length === 0) {
      return { cleanedSongs: 0, removedOccurrences: 0 };
    }
    try {
      const patches = usage.affectedSongs.map(a => ({ songId: a.songId, tags: a.remainingTags }));
      const cleanedSongs = await commitSongTagPatches(patches);
      return { cleanedSongs, removedOccurrences: usage.totalRemovedOccurrences };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `groups/${currentGroup.id}/songs`);
      return { cleanedSongs: 0, removedOccurrences: 0 };
    }
  }, [blockIfGuest, commitSongTagPatches, currentGroup?.id, songCategoriesConfig.excludedTags, songs]);

  // Song Actions (scopées dans /groups/{groupId}/songs)
  const createSong = useCallback(async (songData: Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>) => {
    if (blockIfGuest()) return '';
    const groupId = currentGroup?.id;
    if (!groupId) {
      showNotification('Aucune bibliothèque active sélectionnée', 'error');
      return '';
    }
    const newId = 'song_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const safeTitle = (typeof songData.title === 'string' ? songData.title : '').trim().slice(0, 240) || 'Nouveau Chant';
    const safeChordPro = (typeof songData.contentChordPro === 'string' ? songData.contentChordPro : '').slice(0, 100000);
    const resolvedLanguage = ((typeof songData.language === 'string' && songData.language.trim())
      ? songData.language
      : detectSongLanguage(safeTitle, safeChordPro || (typeof songData.content === 'string' ? songData.content : undefined))).slice(0, 40);

    const toFiniteInt = (val: unknown): number | undefined => {
      if (typeof val === 'number' && Number.isFinite(val)) return Math.round(val);
      if (typeof val === 'string' && val.trim() !== '') {
        const parsed = Number(val);
        if (Number.isFinite(parsed)) return Math.round(parsed);
      }
      return undefined;
    };
    const toSafeStr = (val: unknown, maxLen: number): string | undefined =>
      typeof val === 'string' ? val.slice(0, maxLen) : undefined;
    const toSafeStrList = (val: unknown, maxItems: number): string[] | undefined =>
      Array.isArray(val) ? val.filter((x): x is string => typeof x === 'string').slice(0, maxItems) : undefined;

    const resolvedBpm = toFiniteInt(songData.bpm) ?? toFiniteInt(songData.tempo);
    const resolvedTimeSig = toSafeStr(songData.timeSignature, 20);
    const resolvedYoutubeUrl = toSafeStr(songData.youtubeUrl, 1000);
    const hasValidYoutube = Boolean(resolvedYoutubeUrl && getYouTubeVideoId(resolvedYoutubeUrl));
    const explicitDuration = toSafeStr(songData.duration, 32);
    const cleanExplicitDuration = (explicitDuration && explicitDuration.trim().toLowerCase() !== 'auto')
      ? explicitDuration.trim()
      : undefined;
    const hasExplicitCustomDuration = Boolean(
      cleanExplicitDuration &&
      songData.durationMode !== 'auto'
    );
    const resolvedDurationMode: 'auto' | 'custom' = hasExplicitCustomDuration ? 'custom' : 'auto';
    const resolvedDuration = hasExplicitCustomDuration
      ? cleanExplicitDuration
      : (hasValidYoutube ? cleanExplicitDuration : undefined);

    const newSong: Song = stripUndefined({
      id: newId,
      groupId,
      title: safeTitle,
      artist: toSafeStr(songData.artist, 200),
      album: toSafeStr(songData.album, 200),
      key: toSafeStr(songData.key, 24),
      tempo: toFiniteInt(songData.tempo),
      bpm: toFiniteInt((songData as any).bpm),
      timeSignature: resolvedTimeSig,
      duration: resolvedDuration,
      durationMode: resolvedDurationMode,
      ccli: toSafeStr(songData.ccli, 64),
      copyright: toSafeStr(songData.copyright, 500),
      youtubeUrl: resolvedYoutubeUrl,
      audioUrl: toSafeStr(songData.audioUrl, 1000),
      spotifyUrl: toSafeStr(songData.spotifyUrl, 1000),
      contentChordPro: safeChordPro,
      content: toSafeStr(songData.content, 100000),
      folderId: songData.folderId === null ? null : toSafeStr(songData.folderId, 128),
      capo: toFiniteInt(songData.capo),
      tags: toSafeStrList(songData.tags, 50),
      language: resolvedLanguage,
      linkedSongIds: toSafeStrList(songData.linkedSongIds, 50),
      notes: toSafeStr(songData.notes, 5000),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    songsRef.current = [newSong, ...songsRef.current.filter(s => s.id !== newId)];
    setSongs(prev => {
      const filtered = prev.filter(s => s.id !== newId);
      return [newSong, ...filtered];
    });
    setSelectedSong(newSong);

    showNotification('Enregistré');

    try {
      const docRef = doc(db, 'groups', groupId, 'songs', newId);
      await setDoc(docRef, stripUndefined({ ...newSong, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      if (resolvedDurationMode === 'auto' && resolvedYoutubeUrl && getYouTubeVideoId(resolvedYoutubeUrl)) {
        fetchYouTubeDuration(resolvedYoutubeUrl).then((ytDur) => {
          if (!ytDur?.formatted || ytDur.formatted === resolvedDuration) return;
          const nextUpdatedAt = new Date().toISOString();
          songsRef.current = songsRef.current.map(s => s.id === newId ? { ...s, duration: ytDur.formatted, durationMode: 'auto', updatedAt: nextUpdatedAt } : s);
          setSongs(prev => prev.map(s => s.id === newId ? { ...s, duration: ytDur.formatted, durationMode: 'auto', updatedAt: nextUpdatedAt } : s));
          setSelectedSong(prev => (prev && prev.id === newId) ? { ...prev, duration: ytDur.formatted, durationMode: 'auto', updatedAt: nextUpdatedAt } : prev);
          updateDoc(docRef, { duration: ytDur.formatted, durationMode: 'auto', updatedAt: serverTimestamp() }).catch(() => {});
        }).catch(() => {});
      }
    } catch (e) {
      console.warn('Saved song locally (Firestore offline/error):', e);
    }

    return newId;
  }, [currentGroup?.id, showNotification]);

  const importSong = useCallback(async (songData: Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>) => {
    const cleanedTags = filterExcludedCategoryTags(songData.tags, songCategoriesConfig.excludedTags);
    return await createSong({ ...songData, tags: cleanedTags });
  }, [createSong, songCategoriesConfig.excludedTags]);

  const updateSong = useCallback(async (id: string, songData: Partial<Song>) => {
    if (blockIfGuest()) return;
    const existing = songsRef.current.find(s => s.id === id) || songs.find(s => s.id === id);
    const groupId = existing?.groupId || currentGroup?.id;
    if (!groupId) return;

    const resolvedData: Partial<Song> = { ...songData };
    if ('language' in songData && (!songData.language || !songData.language.trim())) {
      const titleToUse = songData.title || existing?.title;
      const contentToUse = songData.contentChordPro || songData.content || existing?.contentChordPro || existing?.content;
      resolvedData.language = detectSongLanguage(titleToUse, contentToUse) || '';
    }

    const prevSongs = songsRef.current;
    const nextUpdatedAt = new Date().toISOString();
    songsRef.current = prevSongs.map(s => s.id === id ? { ...s, ...resolvedData, updatedAt: nextUpdatedAt } : s);
    setSongs(prev => prev.map(s => s.id === id ? { ...s, ...resolvedData, updatedAt: nextUpdatedAt } : s));
    setSelectedSong(prev => (prev && prev.id === id) ? { ...prev, ...resolvedData, updatedAt: nextUpdatedAt } : prev);

    const docRef = doc(db, 'groups', groupId, 'songs', id);
    const baseRepairFields: Partial<Song> = {
      id,
      groupId,
      ...(existing && !existing.title && !resolvedData.title ? { title: 'Nouveau Chant' } : {}),
      ...(existing && typeof existing.contentChordPro !== 'string' && typeof resolvedData.contentChordPro !== 'string'
        ? { contentChordPro: existing.content || '' }
        : {})
    };

    try {
      await updateDoc(docRef, stripUndefined({ ...resolvedData, ...baseRepairFields, updatedAt: serverTimestamp() }));
      showNotification('Enregistré');
    } catch (e: any) {
      if (e?.code === 'not-found' && existing) {
        try {
          await setDoc(docRef, stripUndefined({
            ...existing,
            ...resolvedData,
            id,
            groupId,
            title: resolvedData.title || existing.title || 'Nouveau Chant',
            contentChordPro: resolvedData.contentChordPro ?? existing.contentChordPro ?? existing.content ?? '',
            updatedAt: serverTimestamp()
          }), { merge: true });
          showNotification('Enregistré');
          return;
        } catch (fallbackErr: any) {
          if (fallbackErr?.code === 'unavailable') {
            showNotification('Enregistré');
            return;
          }
          songsRef.current = prevSongs;
          setSongs(prevSongs);
          if (existing) {
            setSelectedSong(prev => (prev && prev.id === id) ? existing : prev);
          }
          showNotification("Erreur lors de l'enregistrement", 'error');
          handleFirestoreError(fallbackErr, OperationType.UPDATE, `groups/${groupId}/songs/${id}`);
        }
      }
      if (e?.code === 'unavailable') {
        showNotification('Enregistré');
        return;
      }
      songsRef.current = prevSongs;
      setSongs(prevSongs);
      if (existing) {
        setSelectedSong(prev => (prev && prev.id === id) ? existing : prev);
      }
      showNotification("Erreur lors de l'enregistrement", 'error');
      handleFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/songs/${id}`);
    }
  }, [songs, currentGroup?.id, showNotification]);

  const autoDetectSongLanguages = useCallback(async (songIds?: string[]): Promise<number> => {
    if (blockIfGuest()) return 0;
    const targetSongs = songIds && songIds.length > 0
      ? songs.filter(s => songIds.includes(s.id))
      : songs;

    const updates: { id: string; groupId: string; language: string }[] = [];
    for (const s of targetSongs) {
      const gid = s.groupId || currentGroup?.id;
      if (!gid) continue;
      const detected = detectSongLanguage(s.title, s.contentChordPro || s.content);
      if (detected && detected !== s.language) {
        updates.push({ id: s.id, groupId: gid, language: detected });
      }
    }

    if (updates.length === 0) return 0;

    setSongs(prev => prev.map(s => {
      const found = updates.find(u => u.id === s.id);
      return found ? { ...s, language: found.language, updatedAt: new Date().toISOString() } : s;
    }));

    if (selectedSong) {
      const found = updates.find(u => u.id === selectedSong.id);
      if (found) {
        setSelectedSong(prev => prev ? { ...prev, language: found.language } : null);
      }
    }

    showNotification('Enregistré');

    for (const u of updates) {
      try {
        const docRef = doc(db, 'groups', u.groupId, 'songs', u.id);
        await updateDoc(docRef, { language: u.language, updatedAt: serverTimestamp() });
      } catch (e) {
        console.warn('Updated song language locally (Firestore offline/error):', e);
      }
    }

    return updates.length;
  }, [songs, currentGroup?.id, selectedSong, showNotification]);

  const deleteSong = useCallback(async (id: string) => {
    if (blockIfGuest()) return;
    const groupId = songsRef.current.find(s => s.id === id)?.groupId || songs.find(s => s.id === id)?.groupId || currentGroup?.id;

    try {
      const currentDeleted = new Set<string>(JSON.parse(localStorage.getItem('songbook_deleted_song_ids') || '[]'));
      currentDeleted.add(id);
      localStorage.setItem('songbook_deleted_song_ids', JSON.stringify(Array.from(currentDeleted)));
    } catch (e) {}

    songsRef.current = songsRef.current.filter(s => s.id !== id);
    setSongs(prev => prev.filter(s => s.id !== id));
    if (selectedSong?.id === id) {
      setSelectedSong(songsRef.current[0] || null);
    }

    const affectedSetlists = setlistsRef.current.filter(st => st.songIds.includes(id));
    const nextSetlists = setlistsRef.current.map(st =>
      st.songIds.includes(id)
        ? { ...st, songIds: st.songIds.filter(sId => sId !== id) }
        : st
    );
    setlistsRef.current = nextSetlists;
    setSetlists(nextSetlists);
    setSelectedSetlist(prev =>
      prev && prev.songIds.includes(id)
        ? { ...prev, songIds: prev.songIds.filter(sId => sId !== id) }
        : prev
    );

    showNotification({ title: 'Supprimé', type: 'info' });

    deleteSongFromIndexedDB(id).catch(e => console.warn('Suppression chant IndexedDB note:', e));

    if (groupId) {
      try {
        await deleteDoc(doc(db, 'groups', groupId, 'songs', id));
      } catch (e) {
        console.warn('Deleted song locally:', e);
      }

      for (const st of affectedSetlists) {
        const cleanedSongIds = st.songIds.filter(sId => sId !== id);
        try {
          await updateDoc(doc(db, 'groups', st.groupId || groupId, 'setlists', st.id), { songIds: cleanedSongIds });
        } catch (e) {
          console.warn('Cleaned deleted song from setlist locally:', st.id, e);
        }
      }
    }
  }, [selectedSong?.id, songs, currentGroup?.id, showNotification]);

  const linkSongs = useCallback(async (songId1: string, songId2: string) => {
    if (blockIfGuest()) return;
    if (!songId1 || !songId2 || songId1 === songId2) return;

    setSongs(prev => {
      const song1 = prev.find(s => s.id === songId1);
      const song2 = prev.find(s => s.id === songId2);
      if (!song1 || !song2) return prev;

      const group1 = new Set<string>([songId1, ...(song1.linkedSongIds || [])]);
      const group2 = new Set<string>([songId2, ...(song2.linkedSongIds || [])]);
      const allMerged = Array.from(new Set([...group1, ...group2]));

      return prev.map(s => {
        if (allMerged.includes(s.id)) {
          return {
            ...s,
            linkedSongIds: allMerged.filter(id => id !== s.id)
          };
        }
        return s;
      });
    });

    setSelectedSong(prev => {
      if (!prev) return null;
      const song1 = songs.find(s => s.id === songId1);
      const song2 = songs.find(s => s.id === songId2);
      const group1 = new Set<string>([songId1, ...(song1?.linkedSongIds || [])]);
      const group2 = new Set<string>([songId2, ...(song2?.linkedSongIds || [])]);
      const allMerged = Array.from(new Set([...group1, ...group2]));
      if (allMerged.includes(prev.id)) {
        return { ...prev, linkedSongIds: allMerged.filter(id => id !== prev.id) };
      }
      return prev;
    });

    try {
      const song1 = songs.find(s => s.id === songId1);
      const song2 = songs.find(s => s.id === songId2);
      const groupId = song1?.groupId || song2?.groupId || currentGroup?.id;
      if (song1 && song2 && groupId) {
        const group1 = new Set<string>([songId1, ...(song1.linkedSongIds || [])]);
        const group2 = new Set<string>([songId2, ...(song2.linkedSongIds || [])]);
        const allMerged = Array.from(new Set([...group1, ...group2]));

        for (const sId of allMerged) {
          const linksForSong = allMerged.filter(id => id !== sId);
          await updateDoc(doc(db, 'groups', groupId, 'songs', sId), { linkedSongIds: linksForSong, updatedAt: serverTimestamp() });
        }
      }
    } catch (e) {
      console.warn('Updated links locally:', e);
    }

    showNotification('Enregistré');
  }, [songs, currentGroup?.id, showNotification]);

  const unlinkSongs = useCallback(async (songId1: string, songId2: string) => {
    if (blockIfGuest()) return;
    if (!songId1 || !songId2 || songId1 === songId2) return;

    setSongs(prev => {
      const song1 = prev.find(s => s.id === songId1);
      const peersOf1 = new Set<string>([songId1, ...(song1?.linkedSongIds || [])]);

      return prev.map(s => {
        if (peersOf1.has(s.id)) {
          const newLinks = (s.linkedSongIds || []).filter(id => id !== songId2);
          return { ...s, linkedSongIds: newLinks };
        }
        if (s.id === songId2) {
          const newLinks = (s.linkedSongIds || []).filter(id => !peersOf1.has(id));
          return { ...s, linkedSongIds: newLinks };
        }
        return s;
      });
    });

    setSelectedSong(prev => {
      if (!prev) return null;
      const song1 = songs.find(s => s.id === songId1);
      const peersOf1 = new Set<string>([songId1, ...(song1?.linkedSongIds || [])]);
      if (peersOf1.has(prev.id)) {
        return {
          ...prev,
          linkedSongIds: (prev.linkedSongIds || []).filter(id => id !== songId2)
        };
      }
      if (prev.id === songId2) {
        return {
          ...prev,
          linkedSongIds: (prev.linkedSongIds || []).filter(id => !peersOf1.has(id))
        };
      }
      return prev;
    });

    try {
      const song1 = songs.find(s => s.id === songId1);
      const song2 = songs.find(s => s.id === songId2);
      const groupId = song1?.groupId || song2?.groupId || currentGroup?.id;
      if (groupId) {
        const peersOf1 = new Set<string>([songId1, ...(song1?.linkedSongIds || [])]);

        if (song1) {
          const newLinks1 = (song1.linkedSongIds || []).filter(id => id !== songId2);
          await updateDoc(doc(db, 'groups', groupId, 'songs', songId1), { linkedSongIds: newLinks1, updatedAt: serverTimestamp() });
        }

        if (song2) {
          const newLinks2 = (song2.linkedSongIds || []).filter(id => !peersOf1.has(id));
          await updateDoc(doc(db, 'groups', groupId, 'songs', songId2), { linkedSongIds: newLinks2, updatedAt: serverTimestamp() });
        }

        for (const peerId of peersOf1) {
          if (peerId !== songId1 && peerId !== songId2) {
            const peer = songs.find(s => s.id === peerId);
            if (peer && (peer.linkedSongIds || []).includes(songId2)) {
              const peerLinks = (peer.linkedSongIds || []).filter(id => id !== songId2);
              await updateDoc(doc(db, 'groups', groupId, 'songs', peerId), { linkedSongIds: peerLinks, updatedAt: serverTimestamp() });
            }
          }
        }
      }
    } catch (e) {
      console.warn('Unlinked songs locally:', e);
    }

    showNotification({ title: 'Dissocié', type: 'info' });
  }, [songs, currentGroup?.id, showNotification]);

  const createLanguageVersion = useCallback(async (sourceSongId: string, targetLanguage: string, customTitle?: string, customArtist?: string) => {
    if (blockIfGuest()) return '';
    const sourceSong = songs.find(s => s.id === sourceSongId);
    if (!sourceSong) throw new Error('Source song not found');

    const resolvedArtist = customArtist?.trim() || sourceSong.artist;
    const isDifferentArtist = Boolean(customArtist?.trim() && customArtist.trim().toLowerCase() !== (sourceSong.artist || '').toLowerCase());
    const defaultSuffix = isDifferentArtist ? customArtist!.trim() : targetLanguage;
    const newTitle = customTitle?.trim() || (isDifferentArtist ? sourceSong.title : `${sourceSong.title} - ${targetLanguage}`);
    const newSongData: Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'> = {
      title: newTitle,
      artist: resolvedArtist,
      key: sourceSong.key,
      tempo: sourceSong.tempo,
      timeSignature: sourceSong.timeSignature,
      duration: sourceSong.duration,
      durationMode: sourceSong.durationMode,
      capo: sourceSong.capo,
      tags: sourceSong.tags ? [...sourceSong.tags] : [],
      language: targetLanguage,
      linkedSongIds: [sourceSongId, ...(sourceSong.linkedSongIds || []).filter(id => id !== sourceSongId)],
      notes: sourceSong.notes ? `Version ${defaultSuffix}. ${sourceSong.notes}` : `Version ${defaultSuffix}`,
      contentChordPro: sourceSong.contentChordPro
    };

    const newId = await createSong(newSongData);

    await linkSongs(sourceSongId, newId);
    if (sourceSong.linkedSongIds && sourceSong.linkedSongIds.length > 0) {
      for (const linkedId of sourceSong.linkedSongIds) {
        await linkSongs(linkedId, newId);
      }
    }

    showNotification('Enregistré');

    return newId;
  }, [songs, createSong, linkSongs, showNotification]);

  // Setlist Actions (scopées dans /groups/{groupId}/setlists)
  const createSetlist = useCallback(async (setlistData: Omit<Setlist, 'id' | 'groupId' | 'createdAt'>) => {
    if (blockIfGuest()) return '';
    const groupId = currentGroup?.id;
    if (!groupId) {
      showNotification('Aucune bibliothèque active sélectionnée', 'error');
      return '';
    }
    const newId = 'setlist_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const newSetlist: Setlist = {
      ...setlistData,
      id: newId,
      groupId,
      createdAt: new Date().toISOString()
    };

    setlistsRef.current = [newSetlist, ...setlistsRef.current.filter(st => st.id !== newId)];
    setSetlists(prev => [newSetlist, ...prev]);
    setSelectedSetlist(newSetlist);

    showNotification('Enregistré');

    try {
      await setDoc(doc(db, 'groups', groupId, 'setlists', newId), stripUndefined({ ...newSetlist, createdAt: serverTimestamp() }));
    } catch (e) {
      console.warn('Saved setlist locally:', e);
    }

    return newId;
  }, [currentGroup?.id, showNotification]);

  const updateSetlist = useCallback(async (id: string, setlistData: Partial<Setlist>, options?: { silent?: boolean }) => {
    if (blockIfGuest()) return;
    const prevSetlist = setlistsRef.current.find(st => st.id === id) || setlists.find(st => st.id === id);
    const groupId = prevSetlist?.groupId || currentGroup?.id;
    if (!groupId) return;

    const cleanSetlistData: Partial<Setlist> = { ...setlistData };
    if ('directorUid' in cleanSetlistData) {
      cleanSetlistData.directorUid = cleanSetlistData.directorUid
        ? String(cleanSetlistData.directorUid).trim().slice(0, 128)
        : null;
    }
    if ('directorName' in cleanSetlistData) {
      cleanSetlistData.directorName = cleanSetlistData.directorName
        ? String(cleanSetlistData.directorName).trim().slice(0, 120)
        : null;
    }

    const nextSetlists = setlistsRef.current.map(st => st.id === id ? { ...st, ...cleanSetlistData } : st);
    setlistsRef.current = nextSetlists;
    setSetlists(prev => prev.map(st => st.id === id ? { ...st, ...cleanSetlistData } : st));
    setSelectedSetlist(prev => prev?.id === id ? { ...prev, ...cleanSetlistData } : prev);

    // Sync setlist rename / date changes to linked Louange & Répétition planning assignments
    const renamedTitle = typeof setlistData.name === 'string' ? setlistData.name.trim().slice(0, 200) : undefined;
    const linkedLouangeIds = renamedTitle
      ? planningAssignments
          .filter(a => normalizePlanningEventType(a.eventType) !== 'repetition' && (a.setlistId === id || a.id === id))
          .map(a => a.id)
      : [];
    const childRehearsals = renamedTitle
      ? findLinkedRehearsalAssignments(planningAssignments, [id, ...linkedLouangeIds])
      : [];

    if (renamedTitle && (linkedLouangeIds.length > 0 || childRehearsals.length > 0)) {
      const louangeIdSet = new Set(linkedLouangeIds);
      const childIdSet = new Set(childRehearsals.map(c => c.id));
      const updatedBy = currentUser?.uid || null;
      const updatedByName = currentUser?.displayName ? currentUser.displayName.slice(0, 120) : null;

      setPlanningAssignments(prev =>
        prev.map(a => {
          if (louangeIdSet.has(a.id)) {
            const shouldRenameTitle = !prevSetlist?.name || a.title === prevSetlist.name;
            return {
              ...a,
              setlistName: renamedTitle,
              ...(shouldRenameTitle ? { title: renamedTitle } : {})
            };
          }
          if (childIdSet.has(a.id)) {
            const parent = prev.find(p => p.id === a.parentAssignmentId || (louangeIdSet.has(p.id) && p.setlistId === id));
            const nextParentTitle = parent
              ? (!prevSetlist?.name || parent.title === prevSetlist.name ? renamedTitle : parent.title)
              : renamedTitle;
            const patch = buildLinkedRehearsalSyncPatch({
              title: nextParentTitle,
              setlistId: id,
              setlistName: renamedTitle,
              slots: parent?.slots || a.slots
            });
            return { ...a, ...patch };
          }
          return a;
        })
      );

      for (const a of planningAssignments) {
        if (louangeIdSet.has(a.id)) {
          const shouldRenameTitle = !prevSetlist?.name || a.title === prevSetlist.name;
          updateDoc(doc(db, 'groups', groupId, 'planning_assignments', a.id), {
            setlistName: renamedTitle,
            ...(shouldRenameTitle ? { title: renamedTitle } : {}),
            updatedBy,
            updatedByName,
            updatedAt: serverTimestamp()
          }).catch(() => {});
        } else if (childIdSet.has(a.id)) {
          const parent = planningAssignments.find(p => p.id === a.parentAssignmentId || (louangeIdSet.has(p.id) && p.setlistId === id));
          const nextParentTitle = parent
            ? (!prevSetlist?.name || parent.title === prevSetlist.name ? renamedTitle : parent.title)
            : renamedTitle;
          const patch = buildLinkedRehearsalSyncPatch({
            title: nextParentTitle,
            setlistId: id,
            setlistName: renamedTitle,
            slots: parent?.slots || a.slots
          });
          updateDoc(doc(db, 'groups', groupId, 'planning_assignments', a.id), {
            ...patch,
            updatedBy,
            updatedByName,
            updatedAt: serverTimestamp()
          }).catch(() => {});
        }
      }
    }

    if (!options?.silent) {
      showNotification('Enregistré');
    }

    try {
      const docRef = doc(db, 'groups', groupId, 'setlists', id);
      await updateDoc(docRef, stripUndefined(cleanSetlistData));
    } catch (e) {
      console.warn('Updated setlist locally:', e);
    }
  }, [setlists, currentGroup?.id, planningAssignments, currentUser?.uid, currentUser?.displayName, showNotification]);

  const deleteSetlist = useCallback(async (id: string) => {
    if (blockIfGuest()) return;
    const groupId = setlists.find(st => st.id === id)?.groupId || currentGroup?.id;

    try {
      const currentDeleted = new Set<string>(JSON.parse(localStorage.getItem('songbook_deleted_setlist_ids') || '[]'));
      currentDeleted.add(id);
      localStorage.setItem('songbook_deleted_setlist_ids', JSON.stringify(Array.from(currentDeleted)));
    } catch (e) {}

    setlistsRef.current = setlistsRef.current.filter(st => st.id !== id);
    setSetlists(prev => prev.filter(st => st.id !== id));
    if (selectedSetlist?.id === id) {
      setSelectedSetlist(null);
    }

    const referencingAssignments = planningAssignments.filter(
      a => a.setlistId === id || (Array.isArray(a.moments) && a.moments.some(m => m.setlistId === id))
    );
    if (referencingAssignments.length > 0) {
      const refIds = new Set(referencingAssignments.map(a => a.id));
      const updatedBy = currentUser?.uid || null;
      const updatedByName = currentUser?.displayName ? currentUser.displayName.slice(0, 120) : null;
      const computeCleanAssignmentAfterSetlistDelete = (a: PlanningAssignment) => {
        const nextMoments = removeSetlistFromDerouleMoments(a.moments, { setlistId: id });
        const nextPrimary = a.setlistId === id
          ? resolvePrimarySetlistFromDeroule(nextMoments)
          : { setlistId: a.setlistId ?? null, setlistName: a.setlistName ?? null };
        return { nextMoments, nextPrimary };
      };

      setPlanningAssignments(prev =>
        prev.map(a => {
          if (!refIds.has(a.id)) return a;
          const { nextMoments, nextPrimary } = computeCleanAssignmentAfterSetlistDelete(a);
          return {
            ...a,
            setlistId: nextPrimary.setlistId,
            setlistName: nextPrimary.setlistName,
            moments: nextMoments
          };
        })
      );
      if (groupId) {
        for (const a of referencingAssignments) {
          const { nextMoments, nextPrimary } = computeCleanAssignmentAfterSetlistDelete(a);
          updateDoc(doc(db, 'groups', groupId, 'planning_assignments', a.id), {
            setlistId: nextPrimary.setlistId,
            setlistName: nextPrimary.setlistName,
            moments: nextMoments,
            updatedBy,
            updatedByName,
            updatedAt: serverTimestamp()
          }).catch(() => {});
        }
      }
    }

    showNotification({ title: 'Supprimé', type: 'info' });

    deleteSetlistFromIndexedDB(id).catch(e => console.warn('Suppression setlist IndexedDB note:', e));

    if (groupId) {
      try {
        await deleteDoc(doc(db, 'groups', groupId, 'setlists', id));
      } catch (e) {
        console.warn('Deleted setlist locally:', e);
      }
    }
  }, [setlists, currentGroup?.id, selectedSetlist?.id, planningAssignments, currentUser?.uid, currentUser?.displayName, showNotification]);

  const updateSetlistSongOverride = useCallback(async (setlistId: string, songId: string, override: Partial<SetlistSongOverride>) => {
    if (blockIfGuest()) return;
    const prevSetlistsSnapshot = setlistsRef.current;
    const latestSetlist = prevSetlistsSnapshot.find(st => st.id === setlistId) || setlists.find(st => st.id === setlistId);
    const groupId = latestSetlist?.groupId || currentGroup?.id;
    if (!groupId) return;

    const activeUid = currentUser?.uid || auth.currentUser?.uid || null;
    const isSetlistDirector = Boolean(activeUid && latestSetlist?.directorUid && latestSetlist.directorUid === activeUid);
    if (!permissionsRef.current.canManageSetlists && !isSetlistDirector) {
      showNotification({ title: 'Action réservée au responsable ou directeur de la setlist', type: 'error' });
      return;
    }

    const cleanOverride: Partial<SetlistSongOverride> = { ...override };
    if ('leadUid' in cleanOverride) {
      cleanOverride.leadUid = cleanOverride.leadUid ? String(cleanOverride.leadUid).trim().slice(0, 128) : null;
    }
    if ('leadName' in cleanOverride) {
      cleanOverride.leadName = cleanOverride.leadName ? String(cleanOverride.leadName).trim().slice(0, 120) : null;
    }

    const storageKey = getPersonalSongStorageKey(songId, setlistId);
    const isKeyOverrideChange = 'key' in cleanOverride;
    if (isKeyOverrideChange) {
      const normalizedKey = cleanOverride.key ? normalizePersonalKeyValue(cleanOverride.key) : null;
      cleanOverride.key = normalizedKey;
      const nowTs = Date.now();
      cleanOverride.keyUpdatedAt = nowTs;
      cleanOverride.keyUpdatedByUid = activeUid;
      cleanOverride.keyUpdatedByName = currentUser?.displayName || null;
      recordSeenKeyVersion(storageKey, nowTs);
    }

    const buildMergedOverrides = (currentOverrides: Record<string, SetlistSongOverride> = {}) => {
      const nextEntry: SetlistSongOverride = { ...(currentOverrides[songId] || {}), ...cleanOverride };
      if (nextEntry.leadUid === null) delete nextEntry.leadUid;
      if (nextEntry.leadName === null) delete nextEntry.leadName;
      if (nextEntry.key === null || nextEntry.key === '') delete nextEntry.key;
      if (isKeyOverrideChange) delete nextEntry.transposeOffset;
      if ('sectionRepeats' in cleanOverride && (!cleanOverride.sectionRepeats || Object.keys(cleanOverride.sectionRepeats).length === 0)) {
        delete nextEntry.sectionRepeats;
      }
      const newOverrides = { ...currentOverrides };
      if (Object.keys(nextEntry).length === 0) {
        delete newOverrides[songId];
      } else {
        newOverrides[songId] = stripUndefined(nextEntry);
      }
      return newOverrides;
    };

    const updatedOverrides = buildMergedOverrides(latestSetlist?.songOverrides || {});
    setlistsRef.current = prevSetlistsSnapshot.map(st =>
      st.id === setlistId ? { ...st, songOverrides: updatedOverrides } : st
    );
    setSetlists(prev => prev.map(st =>
      st.id === setlistId ? { ...st, songOverrides: buildMergedOverrides(st.songOverrides || {}) } : st
    ));

    if (selectedSetlist?.id === setlistId) {
      setSelectedSetlist(prev => {
        if (!prev) return null;
        return {
          ...prev,
          songOverrides: buildMergedOverrides(prev.songOverrides || {})
        };
      });
    }

    if (isKeyOverrideChange) {
      void resetPersonalModulationsForKeys([storageKey]);
    }

    showNotification('Enregistré');

    try {
      const docRef = doc(db, 'groups', groupId, 'setlists', setlistId);
      await updateDoc(docRef, { songOverrides: stripUndefined(updatedOverrides) });
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        setlistsRef.current = prevSetlistsSnapshot;
        setSetlists(prevSetlistsSnapshot);
        if (selectedSetlist?.id === setlistId && latestSetlist) {
          setSelectedSetlist(latestSetlist);
        }
        handleFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/setlists/${setlistId}`);
        return;
      }
      console.warn('Updated setlist song override locally:', e);
    }
  }, [setlists, currentGroup?.id, selectedSetlist?.id, currentUser?.uid, currentUser?.displayName, showNotification, recordSeenKeyVersion, resetPersonalModulationsForKeys]);

  const removeSetlistSongOverride = useCallback(async (setlistId: string, songId: string) => {
    if (blockIfGuest()) return;
    const prevSetlistsSnapshot = setlistsRef.current;
    const latestSetlist = prevSetlistsSnapshot.find(st => st.id === setlistId) || setlists.find(st => st.id === setlistId);
    const groupId = latestSetlist?.groupId || currentGroup?.id;
    if (!groupId) return;

    const activeUid = currentUser?.uid || auth.currentUser?.uid || null;
    const isSetlistDirector = Boolean(activeUid && latestSetlist?.directorUid && latestSetlist.directorUid === activeUid);
    if (!permissionsRef.current.canManageSetlists && !isSetlistDirector) {
      showNotification({ title: 'Action réservée au responsable ou directeur de la setlist', type: 'error' });
      return;
    }

    const hadKeyOverride = Boolean(latestSetlist?.songOverrides?.[songId]?.key);
    const storageKey = getPersonalSongStorageKey(songId, setlistId);
    if (hadKeyOverride) {
      recordSeenKeyVersion(storageKey, Date.now());
    }

    const updatedOverrides: Record<string, SetlistSongOverride> = { ...(latestSetlist?.songOverrides || {}) };
    delete updatedOverrides[songId];

    setlistsRef.current = prevSetlistsSnapshot.map(st =>
      st.id === setlistId ? { ...st, songOverrides: updatedOverrides } : st
    );

    setSetlists(prev => prev.map(st => {
      if (st.id !== setlistId) return st;
      const currentOverrides = { ...(st.songOverrides || {}) };
      delete currentOverrides[songId];
      return { ...st, songOverrides: currentOverrides };
    }));

    if (selectedSetlist?.id === setlistId) {
      setSelectedSetlist(prev => {
        if (!prev) return null;
        const currentOverrides = { ...(prev.songOverrides || {}) };
        delete currentOverrides[songId];
        return { ...prev, songOverrides: currentOverrides };
      });
    }

    if (hadKeyOverride) {
      void resetPersonalModulationsForKeys([storageKey]);
    }

    showNotification({ title: 'Réinitialisé', type: 'info' });

    try {
      const docRef = doc(db, 'groups', groupId, 'setlists', setlistId);
      await updateDoc(docRef, { songOverrides: stripUndefined(updatedOverrides) });
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        setlistsRef.current = prevSetlistsSnapshot;
        setSetlists(prevSetlistsSnapshot);
        if (selectedSetlist?.id === setlistId && latestSetlist) {
          setSelectedSetlist(latestSetlist);
        }
        handleFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/setlists/${setlistId}`);
        return;
      }
      console.warn('Removed setlist song override locally:', e);
    }
  }, [setlists, currentGroup?.id, selectedSetlist?.id, currentUser?.uid, showNotification, recordSeenKeyVersion, resetPersonalModulationsForKeys]);

  // Setlist History Actions (scopées dans /groups/{groupId}/setlist_history)
  const recordSetlistHistory = useCallback(async (recordData: Omit<SetlistHistoryRecord, 'id' | 'groupId' | 'createdAt'>) => {
    if (blockIfGuest()) return '';
    const groupId = currentGroup?.id;
    if (!groupId) return '';
    const newId = 'history_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const newRecord: SetlistHistoryRecord = {
      ...recordData,
      id: newId,
      groupId,
      createdAt: new Date().toISOString()
    };

    setSetlistHistory(prev => [newRecord, ...prev]);

    try {
      await setDoc(doc(db, 'groups', groupId, 'setlist_history', newId), stripUndefined({ ...newRecord, createdAt: serverTimestamp() }));
    } catch (e) {
      console.warn('Saved setlist history locally:', e);
    }

    return newId;
  }, [currentGroup?.id]);

  const updateSetlistHistory = useCallback(async (id: string, recordData: Partial<SetlistHistoryRecord>) => {
    if (blockIfGuest()) return;
    const groupId = setlistHistory.find(h => h.id === id)?.groupId || currentGroup?.id;
    if (!groupId) return;

    setSetlistHistory(prev => prev.map(item => item.id === id ? { ...item, ...recordData } : item));

    try {
      const docRef = doc(db, 'groups', groupId, 'setlist_history', id);
      await updateDoc(docRef, stripUndefined(recordData));
    } catch (e) {
      console.warn('Updated setlist history locally:', e);
    }
  }, [setlistHistory, currentGroup?.id]);

  const deleteSetlistHistory = useCallback(async (id: string) => {
    if (blockIfGuest()) return;
    const groupId = setlistHistory.find(h => h.id === id)?.groupId || currentGroup?.id;

    try {
      const currentDeleted = new Set<string>(JSON.parse(localStorage.getItem('songbook_deleted_history_ids') || '[]'));
      currentDeleted.add(id);
      localStorage.setItem('songbook_deleted_history_ids', JSON.stringify(Array.from(currentDeleted)));
    } catch (e) {}

    setSetlistHistory(prev => prev.filter(item => item.id !== id));

    if (groupId) {
      try {
        await deleteDoc(doc(db, 'groups', groupId, 'setlist_history', id));
      } catch (e) {
        console.warn('Deleted setlist history locally:', e);
      }
    }
  }, [setlistHistory, currentGroup?.id]);

  // Gestion de planning Actions (scopées dans /groups/{groupId}/planning_*)
  const createPlanningTeam = useCallback(async (
    data: Omit<PlanningTeam, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>
  ): Promise<string> => {
    if (blockIfGuest()) return '';
    const groupId = currentGroup?.id;
    if (!groupId) return '';
    const newId = 'team_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);
    const cleanName = (data.name || '').trim().slice(0, 120) || 'Équipe';
    const cleanDesc = data.description ? data.description.trim().slice(0, 500) : undefined;
    const cleanColor = normalizeMemberGroupColor(data.color);
    const cleanDefaultLocation = data.defaultLocation ? data.defaultLocation.trim().slice(0, 200) : null;
    const cleanDefaultLocationAddress =
      cleanDefaultLocation && data.defaultLocationAddress
        ? data.defaultLocationAddress.trim().slice(0, 300)
        : null;
    const cleanMembers = sanitizePlanningTeamMembers(data.members || []);

    const newTeam: PlanningTeam = stripUndefined({
      id: newId,
      groupId,
      name: cleanName,
      description: cleanDesc,
      color: cleanColor,
      defaultLocation: cleanDefaultLocation,
      defaultLocationAddress: cleanDefaultLocationAddress,
      members: cleanMembers,
      createdBy: currentUser?.uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    setPlanningTeams(prev => [...prev, newTeam].sort((a, b) => a.name.localeCompare(b.name, 'fr')));
    showNotification('Équipe enregistrée');

    try {
      await setDoc(doc(db, 'groups', groupId, 'planning_teams', newId), stripUndefined({
        ...newTeam,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }));
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.CREATE, `groups/${groupId}/planning_teams/${newId}`);
      }
      console.warn('Saved planning team locally:', e);
    }

    return newId;
  }, [blockIfGuest, currentGroup?.id, currentUser?.uid, showNotification]);

  const updatePlanningTeam = useCallback(async (
    id: string,
    data: Partial<Pick<PlanningTeam, 'name' | 'description' | 'color' | 'defaultLocation' | 'defaultLocationAddress' | 'members'>>
  ): Promise<void> => {
    if (blockIfGuest()) return;
    const groupId = planningTeams.find(t => t.id === id)?.groupId || currentGroup?.id;
    if (!groupId) return;

    const nextDefaultLocation =
      data.defaultLocation !== undefined
        ? (data.defaultLocation ? data.defaultLocation.trim().slice(0, 200) : null)
        : undefined;
    const nextDefaultLocationAddress =
      data.defaultLocation !== undefined && !nextDefaultLocation
        ? null
        : data.defaultLocationAddress !== undefined
          ? (data.defaultLocationAddress ? data.defaultLocationAddress.trim().slice(0, 300) : null)
          : undefined;

    const patch: Partial<PlanningTeam> = stripUndefined({
      name: typeof data.name === 'string' ? (data.name.trim().slice(0, 120) || 'Équipe') : undefined,
      description: typeof data.description === 'string' ? data.description.trim().slice(0, 500) : undefined,
      color: data.color !== undefined ? normalizeMemberGroupColor(data.color) : undefined,
      defaultLocation: nextDefaultLocation,
      defaultLocationAddress: nextDefaultLocationAddress,
      members: data.members !== undefined ? sanitizePlanningTeamMembers(data.members) : undefined,
      updatedAt: new Date().toISOString()
    });

    setPlanningTeams(prev =>
      prev.map(t => (t.id === id ? { ...t, ...patch } : t)).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    );
    showNotification('Équipe mise à jour');

    try {
      await updateDoc(doc(db, 'groups', groupId, 'planning_teams', id), stripUndefined({
        ...patch,
        updatedAt: serverTimestamp()
      }));
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/planning_teams/${id}`);
      }
      console.warn('Updated planning team locally:', e);
    }
  }, [blockIfGuest, planningTeams, currentGroup?.id, showNotification]);

  const deletePlanningTeam = useCallback(async (id: string): Promise<void> => {
    if (blockIfGuest()) return;
    const groupId = planningTeams.find(t => t.id === id)?.groupId || currentGroup?.id;
    setPlanningTeams(prev => prev.filter(t => t.id !== id));
    showNotification({ title: 'Équipe supprimée', type: 'info' });
    if (!groupId) return;

    try {
      await deleteDoc(doc(db, 'groups', groupId, 'planning_teams', id));
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.DELETE, `groups/${groupId}/planning_teams/${id}`);
      }
      console.warn('Deleted planning team locally:', e);
    }
  }, [blockIfGuest, planningTeams, currentGroup?.id, showNotification]);

  const createPlanningLocation = useCallback(async (
    data: Omit<PlanningLocation, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>
  ): Promise<string> => {
    if (blockIfGuest()) return '';
    const groupId = currentGroup?.id;
    if (!groupId) return '';

    const cleanName = (data.name || '').trim().slice(0, 120);
    if (!cleanName) return '';
    const cleanAddress = typeof data.address === 'string' && data.address.trim() ? data.address.trim().slice(0, 300) : undefined;
    const cleanNotes = typeof data.notes === 'string' && data.notes.trim() ? data.notes.trim().slice(0, 300) : undefined;
    const cleanCallTime = typeof data.defaultCallTime === 'string' && data.defaultCallTime.trim() ? data.defaultCallTime.trim().slice(0, 20) : undefined;
    const cleanServiceTime = typeof data.defaultServiceTime === 'string' && data.defaultServiceTime.trim() ? data.defaultServiceTime.trim().slice(0, 20) : undefined;
    const cleanRehLoc = typeof data.defaultRehearsalLocation === 'string' && data.defaultRehearsalLocation.trim() ? data.defaultRehearsalLocation.trim().slice(0, 200) : undefined;
    const cleanRehAddr = typeof data.defaultRehearsalLocationAddress === 'string' && data.defaultRehearsalLocationAddress.trim() ? data.defaultRehearsalLocationAddress.trim().slice(0, 300) : undefined;
    const cleanRehTime = typeof data.defaultRehearsalTime === 'string' && data.defaultRehearsalTime.trim() ? data.defaultRehearsalTime.trim().slice(0, 20) : undefined;
    const newId = 'loc_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);

    const newLoc: PlanningLocation = stripUndefined({
      id: newId,
      groupId,
      name: cleanName,
      address: cleanAddress,
      notes: cleanNotes,
      defaultCallTime: cleanCallTime,
      defaultServiceTime: cleanServiceTime,
      defaultRehearsalLocation: cleanRehLoc,
      defaultRehearsalLocationAddress: cleanRehAddr,
      defaultRehearsalTime: cleanRehTime,
      createdBy: currentUser?.uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    setPlanningLocations(prev => [...prev, newLoc].sort((a, b) => a.name.localeCompare(b.name, 'fr')));
    showNotification('Lieu enregistré');

    try {
      await setDoc(doc(db, 'groups', groupId, 'planning_locations', newId), stripUndefined({
        ...newLoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      }));
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.CREATE, `groups/${groupId}/planning_locations/${newId}`);
      }
      console.warn('Saved planning location locally:', e);
    }

    return newId;
  }, [blockIfGuest, currentGroup?.id, currentUser?.uid, showNotification]);

  const updatePlanningLocation = useCallback(async (
    id: string,
    data: Partial<
      Pick<
        PlanningLocation,
        | 'name'
        | 'address'
        | 'notes'
        | 'defaultCallTime'
        | 'defaultServiceTime'
        | 'defaultRehearsalLocation'
        | 'defaultRehearsalLocationAddress'
        | 'defaultRehearsalTime'
      >
    >
  ): Promise<void> => {
    if (blockIfGuest()) return;
    const groupId = planningLocations.find(l => l.id === id)?.groupId || currentGroup?.id;
    if (!groupId) return;

    const cleanTrim = (val: string | null | undefined, max: number) =>
      typeof val === 'string' ? val.trim().slice(0, max) || undefined : undefined;

    const patch: Partial<PlanningLocation> = stripUndefined({
      name: typeof data.name === 'string' ? (data.name.trim().slice(0, 120) || 'Lieu') : undefined,
      address: cleanTrim(data.address, 300),
      notes: cleanTrim(data.notes, 300),
      defaultCallTime: cleanTrim(data.defaultCallTime, 20),
      defaultServiceTime: cleanTrim(data.defaultServiceTime, 20),
      defaultRehearsalLocation: cleanTrim(data.defaultRehearsalLocation, 200),
      defaultRehearsalLocationAddress: cleanTrim(data.defaultRehearsalLocationAddress, 300),
      defaultRehearsalTime: cleanTrim(data.defaultRehearsalTime, 20),
      updatedAt: new Date().toISOString()
    });

    setPlanningLocations(prev =>
      prev.map(l => {
        if (l.id !== id) return l;
        return {
          ...l,
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(data.address !== undefined ? { address: cleanTrim(data.address, 300) } : {}),
          ...(data.notes !== undefined ? { notes: cleanTrim(data.notes, 300) } : {}),
          ...(data.defaultCallTime !== undefined ? { defaultCallTime: cleanTrim(data.defaultCallTime, 20) } : {}),
          ...(data.defaultServiceTime !== undefined ? { defaultServiceTime: cleanTrim(data.defaultServiceTime, 20) } : {}),
          ...(data.defaultRehearsalLocation !== undefined ? { defaultRehearsalLocation: cleanTrim(data.defaultRehearsalLocation, 200) } : {}),
          ...(data.defaultRehearsalLocationAddress !== undefined ? { defaultRehearsalLocationAddress: cleanTrim(data.defaultRehearsalLocationAddress, 300) } : {}),
          ...(data.defaultRehearsalTime !== undefined ? { defaultRehearsalTime: cleanTrim(data.defaultRehearsalTime, 20) } : {}),
          updatedAt: patch.updatedAt
        };
      }).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    );
    showNotification('Lieu mis à jour');

    try {
      await updateDoc(doc(db, 'groups', groupId, 'planning_locations', id), {
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(data.address !== undefined ? { address: cleanTrim(data.address, 300) ?? null } : {}),
        ...(data.notes !== undefined ? { notes: cleanTrim(data.notes, 300) ?? null } : {}),
        ...(data.defaultCallTime !== undefined ? { defaultCallTime: cleanTrim(data.defaultCallTime, 20) ?? null } : {}),
        ...(data.defaultServiceTime !== undefined ? { defaultServiceTime: cleanTrim(data.defaultServiceTime, 20) ?? null } : {}),
        ...(data.defaultRehearsalLocation !== undefined ? { defaultRehearsalLocation: cleanTrim(data.defaultRehearsalLocation, 200) ?? null } : {}),
        ...(data.defaultRehearsalLocationAddress !== undefined ? { defaultRehearsalLocationAddress: cleanTrim(data.defaultRehearsalLocationAddress, 300) ?? null } : {}),
        ...(data.defaultRehearsalTime !== undefined ? { defaultRehearsalTime: cleanTrim(data.defaultRehearsalTime, 20) ?? null } : {}),
        updatedAt: serverTimestamp()
      });
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/planning_locations/${id}`);
      }
      console.warn('Updated planning location locally:', e);
    }
  }, [blockIfGuest, planningLocations, currentGroup?.id, showNotification]);

  const deletePlanningLocation = useCallback(async (id: string): Promise<void> => {
    if (blockIfGuest()) return;
    const groupId = planningLocations.find(l => l.id === id)?.groupId || currentGroup?.id;
    setPlanningLocations(prev => prev.filter(l => l.id !== id));
    showNotification({ title: 'Lieu supprimé', type: 'info' });
    if (!groupId) return;

    try {
      await deleteDoc(doc(db, 'groups', groupId, 'planning_locations', id));
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.DELETE, `groups/${groupId}/planning_locations/${id}`);
      }
      console.warn('Deleted planning location locally:', e);
    }
  }, [blockIfGuest, planningLocations, currentGroup?.id, showNotification]);

  const setPlanningAvailability = useCallback(async (data: {
    date: string;
    status: PlanningAvailabilityStatus;
    preferredPoles?: PlanningPole[];
    note?: string | null;
    targetUid?: string;
    targetDisplayName?: string;
  }): Promise<void> => {
    if (blockIfGuest()) return;
    const groupId = currentGroup?.id;
    const uid = data.targetUid || currentUser?.uid;
    if (!groupId || !uid || !isValidIsoDate(data.date)) return;

    const cleanDate = data.date.trim().slice(0, 10);
    const docId = makeAvailabilityDocId(cleanDate, uid);
    const targetUser = uid === currentUser?.uid ? currentUser : allUsers.find(u => u.uid === uid);
    const displayName = formatMemberDisplayName(
      data.targetDisplayName
        ? data.targetDisplayName
        : (targetUser || 'Musicien'),
      'Musicien'
    );
    const cleanPoles = Array.isArray(data.preferredPoles)
      ? Array.from(new Set(data.preferredPoles.filter((p): p is PlanningPole => p === 'musique' || p === 'chant' || p === 'regie'))).slice(0, 5)
      : undefined;
    const cleanNote = typeof data.note === 'string'
      ? (data.note.trim().slice(0, 300) || undefined)
      : undefined;

    const payload: PlanningAvailability = stripUndefined({
      id: docId,
      groupId,
      date: cleanDate,
      uid,
      displayName,
      status: data.status,
      preferredPoles: cleanPoles,
      note: cleanNote,
      updatedAt: new Date().toISOString()
    });

    setPlanningAvailabilities(prev => [...prev.filter(a => a.id !== docId), payload]);
    showNotification('Disponibilité enregistrée');

    const docRef = doc(db, 'groups', groupId, 'planning_availabilities', docId);
    const exists = planningAvailabilities.some(a => a.id === docId);

    try {
      if (exists) {
        await updateDoc(docRef, stripUndefined({
          status: data.status,
          displayName,
          preferredPoles: cleanPoles ?? null,
          note: cleanNote ?? null,
          updatedAt: serverTimestamp()
        }));
      } else {
        await setDoc(docRef, stripUndefined({
          ...payload,
          updatedAt: serverTimestamp()
        }));
      }
    } catch (e: any) {
      if (e?.code === 'not-found') {
        try {
          await setDoc(docRef, stripUndefined({
            ...payload,
            updatedAt: serverTimestamp()
          }));
        } catch (err: any) {
          if (err?.code === 'permission-denied') {
            handleFirestoreError(err, OperationType.WRITE, `groups/${groupId}/planning_availabilities/${docId}`);
          }
        }
      } else if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.WRITE, `groups/${groupId}/planning_availabilities/${docId}`);
      } else {
        console.warn('Saved planning availability locally:', e);
      }
    }
  }, [blockIfGuest, currentGroup?.id, currentUser?.uid, currentUser?.displayName, allUsers, planningAvailabilities, showNotification]);

  const deletePlanningAvailability = useCallback(async (id: string): Promise<void> => {
    if (blockIfGuest()) return;
    const groupId = planningAvailabilities.find(a => a.id === id)?.groupId || currentGroup?.id;
    setPlanningAvailabilities(prev => prev.filter(a => a.id !== id));
    showNotification({ title: 'Disponibilité effacée', type: 'info' });
    if (!groupId) return;

    try {
      await deleteDoc(doc(db, 'groups', groupId, 'planning_availabilities', id));
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.DELETE, `groups/${groupId}/planning_availabilities/${id}`);
      }
      console.warn('Deleted planning availability locally:', e);
    }
  }, [blockIfGuest, planningAvailabilities, currentGroup?.id, showNotification]);

  const savePlanningAssignment = useCallback(async (
    data: Omit<PlanningAssignment, 'groupId' | 'createdAt' | 'updatedAt'> & { id?: string },
    options?: { silent?: boolean }
  ): Promise<string> => {
    if (blockIfGuest()) return '';
    const groupId = currentGroup?.id;
    if (!groupId) return '';

    const resolvedId = (data.id && data.id.trim())
      || (data.eventType !== 'repetition' && data.setlistId && data.setlistId.trim())
      || ('plan_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6));
    const safeDate = isValidIsoDate(data.date) ? data.date.trim().slice(0, 10) : getTodayIsoDate();
    const safeTitle = (data.title || data.setlistName || 'Événement').trim().slice(0, 200) || 'Événement';
    const cleanSlots = sanitizePlanningSlots(data.slots || []);

    const existing = planningAssignments.find(a => a.id === resolvedId);
    const resolvedEventType = normalizePlanningEventType(data.eventType ?? existing?.eventType);
    const rawParentId = data.parentAssignmentId !== undefined
      ? data.parentAssignmentId
      : existing?.parentAssignmentId;
    const resolvedParentId =
      resolvedEventType === 'repetition' &&
      typeof rawParentId === 'string' &&
      rawParentId.trim() &&
      rawParentId.trim() !== resolvedId
        ? rawParentId.trim().slice(0, 128)
        : null;

    const resolvedTeamIds =
      data.teamPresetIds !== undefined
        ? sanitizePlanningTeamIds(data.teamPresetIds)
        : data.teamPresetId !== undefined
          ? (typeof data.teamPresetId === 'string' && data.teamPresetId.trim() ? [data.teamPresetId.trim().slice(0, 128)] : [])
          : resolveAssignmentTeamIds(existing);
    const resolvedTeamNames =
      data.teamPresetNames !== undefined
        ? sanitizePlanningTeamNames(data.teamPresetNames)
        : data.teamPresetName !== undefined
          ? (typeof data.teamPresetName === 'string' && data.teamPresetName.trim() ? [data.teamPresetName.trim().slice(0, 120)] : [])
          : Array.isArray(existing?.teamPresetNames) && existing.teamPresetNames.length > 0
            ? sanitizePlanningTeamNames(existing.teamPresetNames)
            : (typeof existing?.teamPresetName === 'string' && existing.teamPresetName.trim() ? [existing.teamPresetName.trim().slice(0, 120)] : []);

    const payload: PlanningAssignment = stripUndefined({
      id: resolvedId,
      groupId,
      eventType: resolvedEventType,
      eventCategory:
        data.eventCategory !== undefined
          ? (data.eventCategory ? data.eventCategory.trim().slice(0, 80) : null)
          : (existing?.eventCategory ?? null),
      parentAssignmentId: resolvedParentId,
      setlistId: data.setlistId ?? null,
      setlistName: data.setlistName ? data.setlistName.trim().slice(0, 200) : null,
      date: safeDate,
      title: safeTitle,
      callTime: data.callTime !== undefined ? (data.callTime ? data.callTime.trim().slice(0, 20) : null) : (existing?.callTime ?? null),
      serviceTime: data.serviceTime !== undefined ? (data.serviceTime ? data.serviceTime.trim().slice(0, 20) : null) : (existing?.serviceTime ?? null),
      location: data.location !== undefined ? (data.location ? data.location.trim().slice(0, 200) : null) : (existing?.location ?? null),
      locationAddress: data.locationAddress !== undefined ? (data.locationAddress ? data.locationAddress.trim().slice(0, 300) : null) : (existing?.locationAddress ?? null),
      rehearsalDate: data.rehearsalDate !== undefined ? (data.rehearsalDate && isValidIsoDate(data.rehearsalDate) ? data.rehearsalDate.trim().slice(0, 10) : null) : (existing?.rehearsalDate && isValidIsoDate(existing.rehearsalDate) ? existing.rehearsalDate : null),
      rehearsalTime: data.rehearsalTime !== undefined ? (data.rehearsalTime ? data.rehearsalTime.trim().slice(0, 20) : null) : (existing?.rehearsalTime ?? null),
      rehearsalLocation: data.rehearsalLocation !== undefined ? (data.rehearsalLocation ? data.rehearsalLocation.trim().slice(0, 200) : null) : (existing?.rehearsalLocation ?? null),
      teamPresetId: resolvedTeamIds[0] ?? null,
      teamPresetName: resolvedTeamNames[0] ?? null,
      teamPresetIds: resolvedTeamIds.length > 0 ? resolvedTeamIds : null,
      teamPresetNames: resolvedTeamNames.length > 0 ? resolvedTeamNames : null,
      recurrenceId: data.recurrenceId !== undefined ? (data.recurrenceId ? data.recurrenceId.trim().slice(0, 128) : null) : (existing?.recurrenceId ?? null),
      recurrenceFrequency: data.recurrenceFrequency !== undefined ? (data.recurrenceFrequency || null) : (existing?.recurrenceFrequency ?? null),
      recurrenceUntil: data.recurrenceUntil !== undefined ? (data.recurrenceUntil && isValidIsoDate(data.recurrenceUntil) ? data.recurrenceUntil.trim().slice(0, 10) : null) : (existing?.recurrenceUntil && isValidIsoDate(existing.recurrenceUntil) ? existing.recurrenceUntil : null),
      slots: cleanSlots,
      ...(data.moments !== undefined
        ? { moments: sanitizeDerouleSetlistMoments(data.moments) }
        : existing?.moments !== undefined
          ? { moments: sanitizeDerouleSetlistMoments(existing.moments) }
          : {}),
      notes: data.notes !== undefined ? (data.notes ? data.notes.trim().slice(0, 5000) : null) : (existing?.notes ?? null),
      updatedBy: currentUser?.uid || null,
      updatedByName: currentUser?.displayName ? currentUser.displayName.slice(0, 120) : null,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }) as PlanningAssignment;

    const linkedChildren =
      resolvedEventType === 'louange'
        ? findLinkedRehearsalAssignments(planningAssignments, [resolvedId, payload.setlistId])
        : [];
    const childSyncPatch =
      linkedChildren.length > 0 ? buildLinkedRehearsalSyncPatch(payload) : null;
    const linkedChildIds = new Set(linkedChildren.map(c => c.id));

    setPlanningAssignments(prev => {
      const updated = [
        ...prev.filter(a => a.id !== resolvedId).map(a =>
          childSyncPatch && linkedChildIds.has(a.id)
            ? {
                ...a,
                ...childSyncPatch,
                updatedBy: payload.updatedBy,
                updatedByName: payload.updatedByName,
                updatedAt: payload.updatedAt
              }
            : a
        ),
        payload
      ];
      return updated.sort((a, b) => a.date.localeCompare(b.date));
    });

    if (!options?.silent) {
      showNotification('Planning enregistré');
    }

    const docRef = doc(db, 'groups', groupId, 'planning_assignments', resolvedId);
    try {
      if (existing) {
        const { id: _id, groupId: _gid, createdAt: _ca, ...updateFields } = payload;
        await updateDoc(docRef, {
          ...updateFields,
          updatedAt: serverTimestamp()
        });
      } else {
        await setDoc(docRef, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
    } catch (e: any) {
      if (e?.code === 'not-found') {
        try {
          await setDoc(docRef, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
        } catch (err: any) {
          if (err?.code === 'permission-denied') {
            handleFirestoreError(err, OperationType.WRITE, `groups/${groupId}/planning_assignments/${resolvedId}`);
          }
        }
      } else if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.WRITE, `groups/${groupId}/planning_assignments/${resolvedId}`);
      } else {
        console.warn('Saved planning assignment locally:', e);
      }
    }

    if (childSyncPatch && linkedChildren.length > 0) {
      for (const child of linkedChildren) {
        const childRef = doc(db, 'groups', groupId, 'planning_assignments', child.id);
        updateDoc(childRef, {
          ...childSyncPatch,
          updatedBy: payload.updatedBy,
          updatedByName: payload.updatedByName,
          updatedAt: serverTimestamp()
        }).catch((err: any) => {
          if (err?.code === 'permission-denied') {
            handleFirestoreError(err, OperationType.WRITE, `groups/${groupId}/planning_assignments/${child.id}`);
          } else {
            console.warn('Synced linked rehearsal locally:', err);
          }
        });
      }
    }

    return resolvedId;
  }, [blockIfGuest, currentGroup?.id, currentUser?.uid, currentUser?.displayName, planningAssignments, showNotification]);

  const deletePlanningAssignment = useCallback(async (id: string): Promise<void> => {
    if (blockIfGuest()) return;
    const targetDoc = planningAssignments.find(a => a.id === id);
    const groupId = targetDoc?.groupId || currentGroup?.id;
    const linkedChildren =
      normalizePlanningEventType(targetDoc?.eventType) !== 'repetition'
        ? findLinkedRehearsalAssignments(planningAssignments, [id, targetDoc?.setlistId])
        : [];
    const idsToDelete = new Set([id, ...linkedChildren.map(c => c.id)]);

    setPlanningAssignments(prev => prev.filter(a => !idsToDelete.has(a.id)));
    showNotification({ title: 'Planning supprimé', type: 'info' });
    if (!groupId) return;

    for (const delId of idsToDelete) {
      try {
        await deleteDoc(doc(db, 'groups', groupId, 'planning_assignments', delId));
      } catch (e: any) {
        if (e?.code === 'permission-denied') {
          handleFirestoreError(e, OperationType.DELETE, `groups/${groupId}/planning_assignments/${delId}`);
        }
        console.warn('Deleted planning assignment locally:', e);
      }
    }
  }, [blockIfGuest, planningAssignments, currentGroup?.id, showNotification]);

  const openPlanningForSetlist = useCallback((setlistId: string) => {
    setSelectedPlanningTargetId(setlistId);
    setActiveTab('planning');
  }, [setActiveTab]);

  const linkSetlistToAssignment = useCallback(async (setlistId: string, assignmentId: string): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetSetlist = setlistsRef.current.find(st => st.id === setlistId) || setlists.find(st => st.id === setlistId);
    const targetAssignment = planningAssignments.find(a => a.id === assignmentId);
    if (!targetSetlist || !targetAssignment) return false;

    const existingDeroule = sanitizeDerouleSetlistMoments(targetAssignment.moments);
    const updatedMoments = existingDeroule.some(m => m.setlistId === targetSetlist.id)
      ? existingDeroule
      : appendSetlistToDerouleMoments(existingDeroule, { id: targetSetlist.id, name: targetSetlist.name });
    const primary = resolvePrimarySetlistFromDeroule(updatedMoments);

    await savePlanningAssignment(
      {
        ...targetAssignment,
        id: targetAssignment.id,
        setlistId: primary.setlistId ?? targetSetlist.id,
        setlistName: primary.setlistName ?? targetSetlist.name,
        moments: updatedMoments
      },
      { silent: true }
    );

    if (!isValidIsoDate(targetSetlist.date) && isValidIsoDate(targetAssignment.date)) {
      await updateSetlist(targetSetlist.id, { date: targetAssignment.date }, { silent: true });
    }

    showNotification(`Setlist « ${targetSetlist.name} » ajoutée au déroulé de « ${targetAssignment.title} »`, 'success');
    return true;
  }, [blockIfGuest, setlists, planningAssignments, savePlanningAssignment, updateSetlist, showNotification]);

  const unlinkSetlistFromAssignment = useCallback(async (setlistId: string, assignmentId: string): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetAssignment = planningAssignments.find(a => a.id === assignmentId);
    if (!targetAssignment) return false;

    const updatedMoments = removeSetlistFromDerouleMoments(targetAssignment.moments, { setlistId });
    const primary = resolvePrimarySetlistFromDeroule(updatedMoments);
    await savePlanningAssignment(
      {
        ...targetAssignment,
        id: targetAssignment.id,
        setlistId: primary.setlistId,
        setlistName: primary.setlistName,
        moments: updatedMoments
      },
      { silent: true }
    );

    showNotification('Setlist retirée du déroulé', 'info');
    return true;
  }, [blockIfGuest, planningAssignments, savePlanningAssignment, showNotification]);

  const createAvailabilityRequest = useCallback(async (data: {
    title: string;
    message?: string;
    dates: string[];
    targetScope: AvailabilityRequestScope;
    targetTeamIds?: string[];
    targetUids?: string[];
    dueDate?: string | null;
  }): Promise<string> => {
    if (blockIfGuest()) return '';
    const groupId = currentGroup?.id;
    const uid = currentUser?.uid;
    if (!groupId || !uid) return '';

    const cleanDates = Array.from(
      new Set((data.dates || []).map(d => d.trim().slice(0, 10)).filter(isValidIsoDate))
    ).sort().slice(0, 62);
    const cleanTitle = (data.title || '').trim().slice(0, 140);
    if (!cleanTitle || cleanDates.length === 0) return '';

    const reqId = 'availreq_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);
    const cleanMessage = typeof data.message === 'string' ? (data.message.trim().slice(0, 600) || null) : null;
    const cleanTeamIds = data.targetScope === 'teams'
      ? Array.from(new Set((data.targetTeamIds || []).filter(Boolean))).slice(0, 50)
      : [];
    const cleanUids = data.targetScope === 'members'
      ? Array.from(new Set((data.targetUids || []).filter(Boolean))).slice(0, 200)
      : [];
    const cleanDueDate = data.dueDate && isValidIsoDate(data.dueDate) ? data.dueDate.trim().slice(0, 10) : null;
    const creatorName = formatMemberDisplayName(currentUser, 'Responsable').slice(0, 120);

    const payload: AvailabilityRequest = {
      id: reqId,
      groupId,
      title: cleanTitle,
      message: cleanMessage,
      dates: cleanDates,
      targetScope: data.targetScope,
      targetTeamIds: cleanTeamIds,
      targetUids: cleanUids,
      dueDate: cleanDueDate,
      createdBy: uid,
      createdByName: creatorName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    setAvailabilityRequests(prev => [payload, ...prev]);
    showNotification('Demande de disponibilités envoyée');

    try {
      await setDoc(doc(db, 'groups', groupId, 'availability_requests', reqId), {
        id: reqId,
        groupId,
        title: cleanTitle,
        ...(cleanMessage ? { message: cleanMessage } : {}),
        dates: cleanDates,
        targetScope: data.targetScope,
        ...(cleanTeamIds.length > 0 ? { targetTeamIds: cleanTeamIds } : {}),
        ...(cleanUids.length > 0 ? { targetUids: cleanUids } : {}),
        ...(cleanDueDate ? { dueDate: cleanDueDate } : {}),
        createdBy: uid,
        createdByName: creatorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.WRITE, `groups/${groupId}/availability_requests/${reqId}`);
      }
      console.warn('Create availability request notice:', e);
    }

    return reqId;
  }, [blockIfGuest, currentGroup?.id, currentUser, showNotification]);

  const deleteAvailabilityRequest = useCallback(async (id: string): Promise<void> => {
    if (blockIfGuest()) return;
    const groupId = availabilityRequests.find(r => r.id === id)?.groupId || currentGroup?.id;
    setAvailabilityRequests(prev => prev.filter(r => r.id !== id));
    showNotification({ title: 'Demande supprimée', type: 'info' });
    if (!groupId) return;

    try {
      await deleteDoc(doc(db, 'groups', groupId, 'availability_requests', id));
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.DELETE, `groups/${groupId}/availability_requests/${id}`);
      }
      console.warn('Delete availability request notice:', e);
    }
  }, [blockIfGuest, availabilityRequests, currentGroup?.id, showNotification]);

  const respondToPlanningSlot = useCallback(async (
    assignmentId: string,
    slotId: string,
    status: PlanningSlotStatus
  ): Promise<void> => {
    if (blockIfGuest()) return;
    const uid = currentUser?.uid;
    const target = planningAssignments.find(a => a.id === assignmentId);
    const groupId = target?.groupId || currentGroup?.id;
    if (!uid || !target || !groupId) return;

    const mySlot = (target.slots || []).find(s => s.id === slotId && s.uid === uid);
    if (!mySlot || mySlot.status === status) return;

    const nextSlots = (target.slots || []).map(s =>
      s.id === slotId && s.uid === uid ? { ...s, status } : s
    );
    const updatedByName = formatMemberDisplayName(currentUser, 'Membre').slice(0, 120);

    setPlanningAssignments(prev =>
      prev.map(a =>
        a.id === assignmentId
          ? { ...a, slots: nextSlots, updatedBy: uid, updatedByName, updatedAt: new Date().toISOString() }
          : a
      )
    );
    showNotification(status === 'confirmed' ? 'Présence confirmée' : status === 'declined' ? 'Indisponibilité signalée' : 'Statut réinitialisé');

    try {
      await updateDoc(doc(db, 'groups', groupId, 'planning_assignments', assignmentId), {
        slots: nextSlots,
        updatedBy: uid,
        updatedByName,
        updatedAt: serverTimestamp()
      });
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/planning_assignments/${assignmentId}`);
      }
      console.warn('Respond to planning slot notice:', e);
    }
  }, [blockIfGuest, currentUser, currentGroup?.id, planningAssignments, showNotification]);

  const memberNotifications = useMemo(() => {
    if (isGuest || !currentUser?.uid) return [];
    return buildMemberNotifications({
      uid: currentUser.uid,
      assignments: planningAssignments,
      availabilities: planningAvailabilities,
      availabilityRequests,
      teams: planningTeams,
      setlists,
      songs,
      changelogEntries: dashboardChangelogEntries,
      readIds: readNotificationIds
    });
  }, [
    isGuest,
    currentUser?.uid,
    planningAssignments,
    planningAvailabilities,
    availabilityRequests,
    planningTeams,
    setlists,
    songs,
    dashboardChangelogEntries,
    readNotificationIds
  ]);

  const unreadNotificationsCount = useMemo(
    () => memberNotifications.filter(n => n.unread).length,
    [memberNotifications]
  );

  const persistReadNotificationIds = useCallback(async (nextIds: string[]) => {
    const uid = currentUser?.uid;
    if (!uid || isGuest) return;
    const cleanIds = Array.from(new Set(nextIds.filter(Boolean))).slice(0, 200);
    setReadNotificationIds(cleanIds);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(`melobook_read_notifs_${uid}`, JSON.stringify(cleanIds));
      } catch {}
    }

    const stateRef = doc(db, 'users', uid, 'notification_state', 'inbox');
    try {
      if (hasNotificationStateDoc) {
        await updateDoc(stateRef, {
          readIds: cleanIds,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } else {
        await setDoc(stateRef, {
          uid,
          readIds: cleanIds,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        setHasNotificationStateDoc(true);
      }
    } catch (e: any) {
      if (e?.code === 'not-found') {
        try {
          await setDoc(stateRef, {
            uid,
            readIds: cleanIds,
            lastSeenAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
          setHasNotificationStateDoc(true);
        } catch (err: any) {
          if (err?.code === 'permission-denied') {
            handleFirestoreError(err, OperationType.WRITE, `users/${uid}/notification_state/inbox`);
          }
        }
      } else if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.WRITE, `users/${uid}/notification_state/inbox`);
      } else {
        console.warn('Notification read state sync notice:', e);
      }
    }
  }, [currentUser?.uid, isGuest, hasNotificationStateDoc]);

  const markNotificationRead = useCallback(async (notificationId: string) => {
    if (!notificationId || readNotificationIds.includes(notificationId)) return;
    await persistReadNotificationIds([notificationId, ...readNotificationIds]);
  }, [readNotificationIds, persistReadNotificationIds]);

  const markAllNotificationsRead = useCallback(async () => {
    const unreadIds = memberNotifications.filter(n => n.unread).map(n => n.id);
    if (unreadIds.length === 0) return;
    await persistReadNotificationIds([...unreadIds, ...readNotificationIds]);
  }, [memberNotifications, readNotificationIds, persistReadNotificationIds]);

  const openDashboardRehearsal = useCallback((setlistId: string, songIndex = 0) => {
    const target = setlists.find(s => s.id === setlistId);
    if (!target) {
      showNotification('Setlist introuvable dans cette bibliothèque', 'warning');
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
      showNotification('Chant introuvable dans cette bibliothèque', 'warning');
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

  // Helper permission check pour la bibliothèque ciblée
  const isLibraryAdminForGroup = useCallback((group?: Group | null): boolean => {
    if (!group || !currentUser?.uid) return false;
    if (isSuperAdmin) return true;
    return group.ownerId === currentUser.uid || resolveMemberAccesses(group, currentUser.uid).includes('admin');
  }, [currentUser?.uid, isSuperAdmin]);

  // Group / Library Actions (chaque bibliothèque possède sa propre base isolée)
  const createGroup = useCallback(async (name: string, description = '') => {
    if (blockIfGuest()) return '';
    const authUser = auth.currentUser;
    if (!authUser || !currentUser) {
      showNotification('Vous devez être connecté pour créer une bibliothèque', 'error');
      return '';
    }

    const cleanName = name.trim();
    if (!cleanName) return '';

    const newId = 'lib_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);
    const inviteCode = generateInviteCode();
    const uid = authUser.uid;

    const newGroup: Group = {
      id: newId,
      name: cleanName,
      description: description.trim(),
      ownerId: uid,
      members: [uid],
      memberRoles: { [uid]: 'admin' },
      memberAccesses: { [uid]: [...ALL_ACCESSES] },
      inviteCode,
      createdAt: new Date().toISOString()
    };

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
      await setDoc(doc(db, 'groups', newId, 'members', uid), stripUndefined({
        uid,
        displayName: currentUser.displayName || authUser.displayName || 'Musicien',
        role: 'admin' as UserRole,
        accesses: [...ALL_ACCESSES],
        joinedAt: serverTimestamp()
      }));
      await setDoc(doc(db, 'users', uid), {
        currentGroupId: newId,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (e) {
      console.warn('Create library Firestore note:', e);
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
      localStorage.setItem('songbook_current_group_id', newId);
    }
    setCurrentUser(prev => prev ? { ...prev, currentGroupId: newId } : null);

    showNotification({
      title: 'Bibliothèque créée',
      message: `La bibliothèque « ${cleanName} » est prête (Identifiant : ${inviteCode}).`,
      type: 'success',
      duration: 4000
    });

    return newId;
  }, [currentUser, showNotification]);

  const updateGroup = useCallback(async (groupId: string, data: Partial<Pick<Group, 'name' | 'description' | 'inviteCode' | 'googleDriveFolderId' | 'googleDriveFolderUrl' | 'googleDriveFolderName'>>): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!isLibraryAdminForGroup(targetGroup)) {
      showNotification("Seul l'Administrateur de cette bibliothèque peut la modifier", 'error');
      return false;
    }

    const cleanedData: Partial<Pick<Group, 'name' | 'description' | 'inviteCode' | 'googleDriveFolderId' | 'googleDriveFolderUrl' | 'googleDriveFolderName'>> = { ...data };
    if (typeof cleanedData.inviteCode === 'string') {
      cleanedData.inviteCode = cleanedData.inviteCode.trim().toUpperCase();
    }

    try {
      const docRef = doc(db, 'groups', groupId);
      await updateDoc(docRef, stripUndefined({ ...cleanedData, updatedAt: serverTimestamp() }));

      if (cleanedData.inviteCode && targetGroup && cleanedData.inviteCode !== targetGroup.inviteCode) {
        await setDoc(doc(db, 'library_invites', cleanedData.inviteCode), {
          inviteCode: cleanedData.inviteCode,
          groupId,
          name: cleanedData.name || targetGroup.name,
          ownerId: targetGroup.ownerId,
          createdAt: serverTimestamp()
        });
        if (targetGroup.inviteCode) {
          deleteDoc(doc(db, 'library_invites', targetGroup.inviteCode)).catch(() => {});
        }
      }
    } catch (e) {
      console.warn('Updated group locally:', e);
    }

    setAllGroups(prev => prev.map(g => g.id === groupId ? { ...g, ...cleanedData } : g));
    if (currentGroup?.id === groupId) {
      setCurrentGroup(prev => prev ? { ...prev, ...cleanedData } : prev);
    }
    showNotification('Informations de la bibliothèque mises à jour avec succès');
    return true;
  }, [allGroups, isLibraryAdminForGroup, currentGroup?.id, showNotification]);

  const deleteGroup = useCallback(async (
    groupId: string,
    options?: { deleteAssociatedData?: boolean }
  ): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!targetGroup || (targetGroup.ownerId !== currentUser?.uid && !isSuperAdmin)) {
      showNotification("Seul le propriétaire créateur ou l'Admin Suprême peut supprimer cette bibliothèque", 'error');
      return false;
    }

    const targetName = targetGroup.name || 'cette bibliothèque';
    const shouldDeleteData = options?.deleteAssociatedData !== false;

    try {
      if (shouldDeleteData) {
        const subcols = ['songs', 'setlists', 'setlist_history', 'custom_pads', 'planning_teams', 'planning_locations', 'planning_availabilities', 'planning_assignments', 'availability_requests', 'member_groups', 'members'];
        for (const sub of subcols) {
          try {
            const subSnap = await getDocs(collection(db, 'groups', groupId, sub));
            await Promise.all(subSnap.docs.map(d => deleteDoc(d.ref)));
          } catch (cleanupErr) {
            console.warn(`Cleanup ${sub} note:`, cleanupErr);
          }
        }
      } else {
        try {
          const membersSnap = await getDocs(collection(db, 'groups', groupId, 'members'));
          await Promise.all(membersSnap.docs.map(d => deleteDoc(d.ref)));
        } catch {}
      }

      if (targetGroup.inviteCode) {
        await deleteDoc(doc(db, 'library_invites', targetGroup.inviteCode)).catch(() => {});
      }

      await deleteDoc(doc(db, 'groups', groupId));
    } catch (e) {
      console.warn('Delete group Firestore note:', e);
    }

    if (typeof window !== 'undefined') {
      localStorage.removeItem(`songbook_cached_songs_${groupId}`);
      localStorage.removeItem(`songbook_cached_setlists_${groupId}`);
      localStorage.removeItem(`songbook_cached_setlist_history_${groupId}`);
      localStorage.removeItem(`songbook_cached_custom_pads_${groupId}`);
    }

    const remaining = allGroups.filter(g => g.id !== groupId);
    setAllGroups(remaining);

    if (currentGroup?.id === groupId) {
      const nextGroup = remaining[0] || null;
      setCurrentGroup(nextGroup);
      setSongs([]);
      setSetlists([]);
      setSetlistHistory([]);
      setCustomPads([]);
      setSelectedSong(null);
      setSelectedSetlist(null);

      if (nextGroup) {
        if (typeof window !== 'undefined') {
          localStorage.setItem('songbook_current_group_id', nextGroup.id);
        }
        setCurrentUser(prev => prev ? { ...prev, currentGroupId: nextGroup.id } : null);
        setDoc(doc(db, 'users', currentUser.uid), { currentGroupId: nextGroup.id, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
      } else {
        if (typeof window !== 'undefined') {
          localStorage.removeItem('songbook_current_group_id');
        }
        setDoc(doc(db, 'users', currentUser.uid), { currentGroupId: null, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
        setCurrentUser(null);
        setNeedsLibraryOnboarding(true);
      }
    }

    showNotification({
      title: 'Bibliothèque supprimée',
      message: `La bibliothèque « ${targetName} » et sa base ont été supprimées.`,
      type: 'success'
    });
    return true;
  }, [currentUser?.uid, isSuperAdmin, allGroups, currentGroup?.id, showNotification]);

  const setGroupMembers = useCallback(async (groupId: string, memberUids: string[]): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!isLibraryAdminForGroup(targetGroup)) {
      showNotification("Seul l'Administrateur de cette bibliothèque peut modifier les membres", 'error');
      return false;
    }

    const withOwner = targetGroup?.ownerId ? [targetGroup.ownerId, ...memberUids] : memberUids;
    const uniqueUids = Array.from(new Set(withOwner));
    const removedUids = (targetGroup?.members || []).filter(id => !uniqueUids.includes(id));

    try {
      await updateDoc(doc(db, 'groups', groupId), { members: uniqueUids, updatedAt: serverTimestamp() });
      for (const uid of uniqueUids) {
        if (!(targetGroup?.members || []).includes(uid)) {
          const profile = allUsers.find(u => u.uid === uid);
          const accessesInGroup = resolveMemberAccesses(targetGroup, uid, profile?.role, profile?.accesses);
          const roleInGroup: UserRole = accessesToLegacyRole(accessesInGroup);
          await setDoc(doc(db, 'groups', groupId, 'members', uid), stripUndefined({
            uid,
            displayName: (profile?.displayName || `Membre (${uid.slice(0, 6)})`).slice(0, 120),
            role: roleInGroup,
            accesses: accessesInGroup,
            joinedAt: serverTimestamp()
          }), { merge: true }).catch(() => {});
        }
      }
      for (const rUid of removedUids) {
        await deleteDoc(doc(db, 'groups', groupId, 'members', rUid)).catch(() => {});
      }
    } catch (e) {
      console.warn('Set group members note:', e);
    }

    setAllGroups(prev => prev.map(g => g.id === groupId ? { ...g, members: uniqueUids } : g));
    if (currentGroup?.id === groupId) {
      setCurrentGroup(prev => prev ? { ...prev, members: uniqueUids } : prev);
    }

    showNotification('Membres de la bibliothèque synchronisés avec succès');
    return true;
  }, [allGroups, allUsers, isLibraryAdminForGroup, currentGroup?.id, showNotification]);

  const assignMembersToGroup = useCallback(async (groupId: string, memberUids: string[]): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!targetGroup || !isLibraryAdminForGroup(targetGroup)) {
      showNotification("Seul l'Administrateur de cette bibliothèque peut assigner des membres", 'error');
      return false;
    }

    const existingMembers = targetGroup.members || [];
    const mergedMembers = Array.from(new Set([...existingMembers, ...memberUids]));

    try {
      await updateDoc(doc(db, 'groups', groupId), { members: mergedMembers, updatedAt: serverTimestamp() });
      for (const uid of memberUids) {
        if (!existingMembers.includes(uid)) {
          const profile = allUsers.find(u => u.uid === uid);
          const accessesInGroup = resolveMemberAccesses(targetGroup, uid, profile?.role, profile?.accesses);
          const roleInGroup: UserRole = accessesToLegacyRole(accessesInGroup);
          await setDoc(doc(db, 'groups', groupId, 'members', uid), stripUndefined({
            uid,
            displayName: (profile?.displayName || `Membre (${uid.slice(0, 6)})`).slice(0, 120),
            role: roleInGroup,
            accesses: accessesInGroup,
            joinedAt: serverTimestamp()
          }), { merge: true }).catch(() => {});
        }
      }
    } catch (e) {
      console.warn('Assign members note:', e);
    }

    setAllGroups(prev => prev.map(g => g.id === groupId ? { ...g, members: mergedMembers } : g));
    if (currentGroup?.id === groupId) {
      setCurrentGroup(prev => prev ? { ...prev, members: mergedMembers } : prev);
    }

    showNotification('Membres assignés avec succès à la bibliothèque');
    return true;
  }, [allGroups, allUsers, isLibraryAdminForGroup, currentGroup?.id, showNotification]);

  const removeMemberFromGroup = useCallback(async (groupId: string, memberUid: string): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!targetGroup || !isLibraryAdminForGroup(targetGroup)) {
      showNotification("Seul l'Administrateur de cette bibliothèque peut retirer des membres", 'error');
      return false;
    }
    if (memberUid === targetGroup.ownerId) {
      showNotification('Impossible de retirer le propriétaire créateur de la bibliothèque', 'warning');
      return false;
    }

    const updatedMembers = (targetGroup.members || []).filter(id => id !== memberUid);

    try {
      await updateDoc(doc(db, 'groups', groupId), { members: updatedMembers, updatedAt: serverTimestamp() });
      await deleteDoc(doc(db, 'groups', groupId, 'members', memberUid)).catch(() => {});
    } catch (e) {
      console.warn('Remove member note:', e);
    }

    setAllGroups(prev => prev.map(g => g.id === groupId ? { ...g, members: updatedMembers } : g));
    if (currentGroup?.id === groupId) {
      setCurrentGroup(prev => prev ? { ...prev, members: updatedMembers } : prev);
    }

    showNotification('Membre retiré de la bibliothèque', 'info');
    return true;
  }, [allGroups, isLibraryAdminForGroup, currentGroup?.id, showNotification]);

  const joinGroup = useCallback(async (inviteCode: string): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const authUser = auth.currentUser;
    if (!authUser || !currentUser) return false;

    const rawInput = inviteCode.trim();
    const upperCode = rawInput.toUpperCase();
    if (!rawInput) return false;

    let matchedGroup: Group | null = null;

    try {
      if (/^[a-zA-Z0-9_\-]+$/.test(upperCode)) {
        // 1. Recherche dans /library_invites/{code}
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

        // 2. Fallback : recherche directe par ID de bibliothèque /groups/{id}
        if (!matchedGroup) {
          const directSnap = await getDoc(doc(db, 'groups', rawInput));
          if (directSnap.exists()) {
            matchedGroup = { id: directSnap.id, ...directSnap.data() } as Group;
          }
        }
      }

      if (matchedGroup) {
        const uid = authUser.uid;
        const accessesInLib = resolveMemberAccesses(matchedGroup, uid, 'member', ['pupitre']);
        const roleInLib: UserRole = accessesToLegacyRole(accessesInLib);

        if (!matchedGroup.members?.includes(uid)) {
          await updateDoc(doc(db, 'groups', matchedGroup.id), {
            members: arrayUnion(uid)
          });
          matchedGroup = {
            ...matchedGroup,
            members: [...(matchedGroup.members || []), uid]
          };
        }

        await setDoc(doc(db, 'groups', matchedGroup.id, 'members', uid), stripUndefined({
          uid,
          displayName: formatMemberDisplayName(currentUser, authUser.displayName || 'Musicien'),
          firstName: currentUser.firstName,
          lastName: currentUser.lastName,
          role: roleInLib,
          accesses: accessesInLib,
          joinedAt: serverTimestamp()
        }), { merge: true });

        await setDoc(doc(db, 'users', uid), {
          currentGroupId: matchedGroup.id,
          updatedAt: serverTimestamp()
        }, { merge: true }).catch(() => {});

        const finalGroup = matchedGroup;
        setSongs([]);
        setSetlists([]);
        setSetlistHistory([]);
        setCustomPads([]);
        setSelectedSong(null);
        setSelectedSetlist(null);
        setAllGroups(prev => {
          if (prev.find(g => g.id === finalGroup.id)) {
            return prev.map(g => g.id === finalGroup.id ? { ...g, ...finalGroup } : g);
          }
          return [...prev, finalGroup];
        });

        setCurrentGroup(finalGroup);
        if (typeof window !== 'undefined') {
          localStorage.setItem('songbook_current_group_id', finalGroup.id);
        }
        setCurrentUser(prev => prev ? { ...prev, currentGroupId: finalGroup.id } : null);

        showNotification({
          title: `Bibliothèque « ${finalGroup.name} » active`,
          message: 'Bibliothèque rejointe avec succès.',
          type: 'success'
        });
        return true;
      }
    } catch (e) {
      console.warn('Group join failed:', e);
    }

    return false;
  }, [currentUser, showNotification]);

  const toggleLibraryGuestMode = useCallback(async (groupId: string, enabled: boolean): Promise<boolean> => {
    if (blockIfGuest() || !auth.currentUser || !currentUser?.uid) return false;
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!targetGroup || (targetGroup.ownerId !== currentUser.uid && !isSuperAdmin)) {
      showNotification("Seul le propriétaire créateur ou l'Admin Suprême peut activer ou désactiver l'accès visiteur", 'error');
      return false;
    }

    try {
      await updateDoc(doc(db, 'groups', groupId), {
        guestEnabled: enabled,
        updatedAt: serverTimestamp()
      });

      const patch = { guestEnabled: enabled };
      setAllGroups(prev => prev.map(g => g.id === groupId ? { ...g, ...patch } : g));
      if (currentGroup?.id === groupId) {
        setCurrentGroup(prev => prev ? { ...prev, ...patch } : prev);
      }
      showNotification(
        enabled ? 'Accès visiteur sans compte activé (lecture seule)' : 'Accès visiteur sans compte désactivé',
        'info'
      );
      return true;
    } catch (e: any) {
      console.error('Toggle visitor mode error:', e);
      showNotification("Impossible de mettre à jour l'accès visiteur", 'error');
      return false;
    }
  }, [blockIfGuest, currentUser?.uid, isSuperAdmin, allGroups, currentGroup?.id, showNotification]);

  const switchGroup = useCallback((groupId: string) => {
    if (blockIfGuest()) return;
    const g = allGroups.find(item => item.id === groupId);
    if (!g || (!isSuperAdmin && !isMemberOfLibrary(g, currentUser))) {
      showNotification("Vous ne faites pas partie de cette bibliothèque", 'error');
      return;
    }
    setSongs([]);
    setSetlists([]);
    setSetlistHistory([]);
    setCustomPads([]);
    setSelectedSong(null);
    setSelectedSetlist(null);
    setCurrentGroup(g);
    if (typeof window !== 'undefined') {
      localStorage.setItem('songbook_current_group_id', groupId);
    }
    if (currentUser) {
      setCurrentUser(prev => prev ? { ...prev, currentGroupId: groupId } : null);
      setDoc(doc(db, 'users', currentUser.uid), {
        currentGroupId: groupId,
        updatedAt: serverTimestamp()
      }, { merge: true }).catch(() => {});
    }
    showNotification({
      title: `Bibliothèque « ${g.name} » active`,
      message: 'Base de données de la bibliothèque chargée.',
      type: 'info'
    });
  }, [allGroups, currentUser, isSuperAdmin, isMemberOfLibrary, showNotification]);

  const fetchLibraryMembersForSuperAdmin = useCallback(async (groupId: string): Promise<UserProfile[]> => {
    if (!isSuperAdmin || !groupId) return [];
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!targetGroup) return [];
    try {
      const snap = await getDocs(collection(db, 'groups', groupId, 'members'));
      const docs: UserProfile[] = [];
      snap.forEach(d => {
        const data = d.data() as Partial<UserProfile>;
        const uid = data.uid || d.id;
        const rawFirst = typeof data.firstName === 'string' ? data.firstName.trim().slice(0, 80) : undefined;
        const rawLast = typeof data.lastName === 'string' ? data.lastName.trim().slice(0, 80) : undefined;
        const rawVocalRoles = Array.isArray(data.vocalRoles)
          ? data.vocalRoles.filter((x): x is string => typeof x === 'string')
          : undefined;
        const splitVocal = splitLegacyVocalRolesAndTessitura(rawVocalRoles, data.vocalProfile);
        docs.push({
          uid,
          email: data.email || '',
          firstName: rawFirst,
          lastName: rawLast,
          displayName: formatMemberDisplayName({
            firstName: rawFirst,
            lastName: rawLast,
            displayName: data.displayName,
            email: data.email
          }, 'Musicien'),
          currentGroupId: groupId,
          role: (data.role as UserRole) || 'member',
          accesses: Array.isArray(data.accesses) ? normalizeAccessList(data.accesses) : undefined,
          instruments: Array.isArray(data.instruments) ? data.instruments.filter((x): x is string => typeof x === 'string') : undefined,
          vocalRoles: rawVocalRoles !== undefined ? splitVocal.vocalRoles : undefined,
          regieRoles: Array.isArray(data.regieRoles) ? data.regieRoles.filter((x): x is string => typeof x === 'string') : undefined,
          vocalProfile: splitVocal.vocalProfile
        });
      });
      const reconciled = reconcileLibraryMembers(docs, targetGroup, currentUser);
      // Resolve missing emails/names directly from /users/{uid} (permitted for Supreme Admin)
      const enriched = await Promise.all(
        reconciled.map(async (member) => {
          if (member.email && !member.displayName.startsWith('Membre (')) return member;
          try {
            const uSnap = await getDoc(doc(db, 'users', member.uid));
            if (uSnap.exists()) {
              const uData = uSnap.data() as Partial<UserProfile>;
              const rawFirst = typeof uData.firstName === 'string' ? uData.firstName.trim().slice(0, 80) : member.firstName;
              const rawLast = typeof uData.lastName === 'string' ? uData.lastName.trim().slice(0, 80) : member.lastName;
              return {
                ...member,
                email: uData.email || member.email,
                firstName: rawFirst,
                lastName: rawLast,
                displayName: formatMemberDisplayName({
                  firstName: rawFirst,
                  lastName: rawLast,
                  displayName: uData.displayName || uData.email?.split('@')[0] || member.displayName,
                  email: uData.email || member.email
                }, member.displayName)
              };
            }
          } catch {}
          return member;
        })
      );
      return enriched;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `groups/${groupId}/members`);
    }
  }, [isSuperAdmin, allGroups, currentUser, reconcileLibraryMembers]);

  const updateGroupMemberAccessesForSuperAdmin = useCallback(async (
    groupId: string,
    userId: string,
    newAccesses: AccessPermission[]
  ): Promise<void> => {
    if (blockIfGuest() || !isSuperAdmin) return;
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!targetGroup) return;

    const isOwnerTarget = userId === targetGroup.ownerId;
    let normalized = normalizeAccessList(newAccesses);
    if (isOwnerTarget && !normalized.includes('admin')) {
      showNotification('Le propriétaire créateur conserve l’accès Admin complet', 'warning');
      normalized = [...ALL_ACCESSES];
    }
    const legacyRole = accessesToLegacyRole(normalized);

    try {
      await updateDoc(doc(db, 'groups', groupId), {
        [`memberAccesses.${userId}`]: normalized,
        [`memberRoles.${userId}`]: legacyRole,
        updatedAt: serverTimestamp()
      });
      await setDoc(doc(db, 'groups', groupId, 'members', userId), {
        accesses: normalized,
        role: legacyRole
      }, { merge: true });

      const updatedMemberAccesses = { ...(targetGroup.memberAccesses || {}), [userId]: normalized };
      const updatedMemberRoles = { ...(targetGroup.memberRoles || {}), [userId]: legacyRole };
      setAllGroups(prev => prev.map(g => g.id === groupId ? { ...g, memberAccesses: updatedMemberAccesses, memberRoles: updatedMemberRoles } : g));
      if (currentGroup?.id === groupId) {
        setCurrentGroup(prev => prev && prev.id === groupId ? { ...prev, memberAccesses: updatedMemberAccesses, memberRoles: updatedMemberRoles } : prev);
        setAllUsers(prev => prev.map(u => u.uid === userId ? { ...u, accesses: normalized, role: legacyRole } : u));
      }
      showNotification(`Accès mis à jour : ${formatAccessSummary(normalized)}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}`);
    }
  }, [blockIfGuest, isSuperAdmin, allGroups, currentGroup?.id, showNotification]);

  const updateUserAccesses = useCallback(async (userId: string, newAccesses: AccessPermission[]) => {
    if (blockIfGuest()) return;
    const groupId = currentGroup?.id;
    if (!groupId || !isLibraryAdminForGroup(currentGroup)) {
      showNotification("Seul l'Administrateur de cette bibliothèque peut modifier les accès", 'error');
      return;
    }

    const isOwnerTarget = userId === currentGroup.ownerId;
    let normalized = normalizeAccessList(newAccesses);
    if (isOwnerTarget && !normalized.includes('admin')) {
      showNotification('Le propriétaire créateur conserve l’accès Admin complet', 'warning');
      normalized = [...ALL_ACCESSES];
    }
    const legacyRole = accessesToLegacyRole(normalized);

    try {
      await updateDoc(doc(db, 'groups', groupId), {
        [`memberAccesses.${userId}`]: normalized,
        [`memberRoles.${userId}`]: legacyRole,
        updatedAt: serverTimestamp()
      });
      await setDoc(doc(db, 'groups', groupId, 'members', userId), {
        accesses: normalized,
        role: legacyRole
      }, { merge: true });

      const updatedMemberAccesses = { ...(currentGroup.memberAccesses || {}), [userId]: normalized };
      const updatedMemberRoles = { ...(currentGroup.memberRoles || {}), [userId]: legacyRole };
      setAllGroups(prev => prev.map(g => g.id === groupId ? { ...g, memberAccesses: updatedMemberAccesses, memberRoles: updatedMemberRoles } : g));
      setCurrentGroup(prev => prev && prev.id === groupId ? { ...prev, memberAccesses: updatedMemberAccesses, memberRoles: updatedMemberRoles } : prev);
      setAllUsers(prev => prev.map(u => u.uid === userId ? { ...u, accesses: normalized, role: legacyRole } : u));
      if (currentUser && currentUser.uid === userId) {
        setCurrentUser(prev => prev ? { ...prev, accesses: normalized, role: legacyRole } : null);
      }

      showNotification(`Accès mis à jour : ${formatAccessSummary(normalized)}`);
    } catch (err) {
      console.error('Error updating user accesses:', err);
      showNotification('Erreur lors de la mise à jour des accès', 'error');
    }
  }, [currentGroup, currentUser, isLibraryAdminForGroup, showNotification]);

  const bulkUpdateUserAccesses = useCallback(async (userIds: string[], newAccesses: AccessPermission[]): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const groupId = currentGroup?.id;
    if (!groupId || !isLibraryAdminForGroup(currentGroup)) {
      showNotification("Seul l'Administrateur de cette bibliothèque peut modifier les accès", 'error');
      return false;
    }
    const normalized = normalizeAccessList(newAccesses);
    const filteredIds = userIds.filter(uid => uid !== currentGroup.ownerId || normalized.includes('admin'));
    if (filteredIds.length === 0) {
      showNotification('Le propriétaire créateur conserve toujours l’accès Admin complet', 'warning');
      return true;
    }

    const legacyRole = accessesToLegacyRole(normalized);

    try {
      const updatedMemberAccesses = { ...(currentGroup.memberAccesses || {}) };
      const updatedMemberRoles = { ...(currentGroup.memberRoles || {}) };
      const groupUpdates: Record<string, any> = { updatedAt: serverTimestamp() };
      for (const uid of filteredIds) {
        updatedMemberAccesses[uid] = normalized;
        updatedMemberRoles[uid] = legacyRole;
        groupUpdates[`memberAccesses.${uid}`] = normalized;
        groupUpdates[`memberRoles.${uid}`] = legacyRole;
        await setDoc(doc(db, 'groups', groupId, 'members', uid), { accesses: normalized, role: legacyRole }, { merge: true }).catch(() => {});
      }
      await updateDoc(doc(db, 'groups', groupId), groupUpdates);

      setAllGroups(prev => prev.map(g => g.id === groupId ? { ...g, memberAccesses: updatedMemberAccesses, memberRoles: updatedMemberRoles } : g));
      setCurrentGroup(prev => prev && prev.id === groupId ? { ...prev, memberAccesses: updatedMemberAccesses, memberRoles: updatedMemberRoles } : prev);
      setAllUsers(prev => prev.map(u => filteredIds.includes(u.uid) ? { ...u, accesses: normalized, role: legacyRole } : u));

      showNotification(`Accès appliqués (${formatAccessSummary(normalized)}) aux membres sélectionnés`);
      return true;
    } catch (err) {
      console.error('Error bulk updating accesses:', err);
      showNotification('Erreur lors de la modification des accès', 'error');
      return false;
    }
  }, [currentGroup, isLibraryAdminForGroup, showNotification]);

  const updateUserRole = useCallback(async (userId: string, newRole: UserRole) => {
    await updateUserAccesses(userId, legacyRoleToAccesses(newRole));
  }, [updateUserAccesses]);

  const bulkUpdateUserRole = useCallback(async (userIds: string[], newRole: UserRole): Promise<boolean> => {
    return await bulkUpdateUserAccesses(userIds, legacyRoleToAccesses(newRole));
  }, [bulkUpdateUserAccesses]);

  const bulkRemoveMembersFromGroup = useCallback(async (groupId: string, memberUids: string[]): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!targetGroup || !isLibraryAdminForGroup(targetGroup)) {
      showNotification("Seul l'Administrateur de cette bibliothèque peut retirer des membres", 'error');
      return false;
    }

    const removable = memberUids.filter(id => id !== targetGroup.ownerId);
    const updatedMembers = (targetGroup.members || []).filter(id => !removable.includes(id));

    try {
      await updateDoc(doc(db, 'groups', groupId), { members: updatedMembers, updatedAt: serverTimestamp() });
      for (const uid of removable) {
        await deleteDoc(doc(db, 'groups', groupId, 'members', uid)).catch(() => {});
      }
      if (currentGroup?.id === groupId && removable.length > 0) {
        const removableSet = new Set(removable);
        const affectedTeams = planningTeams.filter(team =>
          (team.members || []).some(m => removableSet.has(m.uid))
        );
        for (const team of affectedTeams) {
          const nextMembers = sanitizePlanningTeamMembers(
            (team.members || []).filter(m => !removableSet.has(m.uid))
          );
          await updateDoc(doc(db, 'groups', groupId, 'planning_teams', team.id), {
            members: nextMembers,
            updatedAt: serverTimestamp()
          }).catch(() => {});
        }
        if (affectedTeams.length > 0) {
          setPlanningTeams(prev => prev.map(team =>
            (team.members || []).some(m => removableSet.has(m.uid))
              ? { ...team, members: sanitizePlanningTeamMembers((team.members || []).filter(m => !removableSet.has(m.uid))) }
              : team
          ));
        }
        const affectedLegacyGroups = memberGroups.filter(mg =>
          (mg.memberIds || []).some(id => removableSet.has(id))
        );
        for (const mg of affectedLegacyGroups) {
          const nextIds = Array.from(new Set((mg.memberIds || []).filter(id => !removableSet.has(id))));
          await updateDoc(doc(db, 'groups', groupId, 'member_groups', mg.id), {
            memberIds: nextIds,
            updatedAt: serverTimestamp()
          }).catch(() => {});
        }
        if (affectedLegacyGroups.length > 0) {
          setMemberGroups(prev => prev.map(mg =>
            (mg.memberIds || []).some(id => removableSet.has(id))
              ? { ...mg, memberIds: Array.from(new Set((mg.memberIds || []).filter(id => !removableSet.has(id)))) }
              : mg
          ));
        }
      }
    } catch (e) {
      console.warn('Bulk remove members note:', e);
    }

    setAllGroups(prev => prev.map(g => g.id === groupId ? { ...g, members: updatedMembers } : g));
    if (currentGroup?.id === groupId) {
      setCurrentGroup(prev => prev ? { ...prev, members: updatedMembers } : prev);
    }
    showNotification('Membres retirés de la bibliothèque', 'info');
    return true;
  }, [allGroups, isLibraryAdminForGroup, currentGroup?.id, planningTeams, memberGroups, showNotification]);

  const bulkDeleteUserAccounts = useCallback(async (userIds: string[]): Promise<boolean> => {
    if (blockIfGuest()) return false;
    if (!currentGroup?.id || !isLibraryAdminForGroup(currentGroup)) {
      showNotification("Seul l'Administrateur de cette bibliothèque peut retirer des membres", 'error');
      return false;
    }
    const targetUids = userIds.filter(id => id !== currentUser?.uid && id !== currentGroup.ownerId);
    if (targetUids.length === 0) {
      showNotification('Impossible de retirer votre propre compte ou le propriétaire', 'error');
      return false;
    }

    return await bulkRemoveMembersFromGroup(currentGroup.id, targetUids);
  }, [currentGroup, currentUser?.uid, isLibraryAdminForGroup, bulkRemoveMembersFromGroup, showNotification]);

  const setAdminByEmail = useCallback(async (targetEmail: string, roleOrAccesses: UserRole | AccessPermission[] = 'admin') => {
    if (blockIfGuest()) return;
    if (!currentGroup || !isLibraryAdminForGroup(currentGroup)) {
      showNotification("Seul l'Administrateur de cette bibliothèque peut attribuer des accès", 'error');
      return;
    }

    const cleanEmail = targetEmail.trim().toLowerCase();
    if (!cleanEmail) return;

    const targetAccesses = Array.isArray(roleOrAccesses)
      ? normalizeAccessList(roleOrAccesses)
      : legacyRoleToAccesses(roleOrAccesses);

    const existingMember = allUsers.find(u => u.email?.toLowerCase() === cleanEmail);
    if (existingMember) {
      await updateUserAccesses(existingMember.uid, targetAccesses);
    } else {
      showNotification({
        title: 'Membre non présent',
        message: `Partagez l'identifiant « ${currentGroup.inviteCode} » pour que ${cleanEmail} rejoigne d'abord cette bibliothèque.`,
        type: 'info',
        duration: 4500
      });
    }
  }, [currentGroup, isLibraryAdminForGroup, allUsers, updateUserAccesses, showNotification]);

  const updateMemberDirectoryInfo = useCallback(async (
    memberUid: string,
    data: {
      instruments: string[];
      vocalRoles: string[];
      regieRoles?: string[];
      vocalProfile?: VocalProfile | null;
      firstName?: string;
      lastName?: string;
      phone?: string;
    }
  ): Promise<void> => {
    if (blockIfGuest() || !currentGroup?.id || !currentUser?.uid) return;
    const isSelf = memberUid === currentUser.uid;
    const curAccesses = resolveMemberAccesses(currentGroup, currentUser.uid, currentUser.role, currentUser.accesses);
    const isLibraryAdmin =
      isSuperAdmin ||
      currentGroup.ownerId === currentUser.uid ||
      curAccesses.includes('admin');
    const isRespOrAdmin = isLibraryAdmin || curAccesses.includes('setlists');

    if (!isSelf && !isRespOrAdmin) {
      showNotification('Permission refusée pour modifier cette fiche.', 'error');
      return;
    }

    const wantsIdentityUpdate = data.firstName !== undefined || data.lastName !== undefined;
    const wantsPhoneUpdate = data.phone !== undefined;
    if ((wantsIdentityUpdate || wantsPhoneUpdate) && !isSelf && !isLibraryAdmin) {
      showNotification("Seuls le membre et les administrateurs peuvent modifier l'identité ou le téléphone.", 'error');
      return;
    }

    const cleanFirst = wantsIdentityUpdate ? (data.firstName || '').trim().slice(0, 80) : undefined;
    const cleanLast = wantsIdentityUpdate ? (data.lastName || '').trim().slice(0, 80) : undefined;
    if (wantsIdentityUpdate && !cleanFirst && !cleanLast) {
      showNotification('Veuillez saisir au moins un prénom ou un nom.', 'error');
      return;
    }

    const cleanPhone = wantsPhoneUpdate ? sanitizePhoneInput(data.phone) : undefined;
    if (wantsPhoneUpdate) {
      const phoneError = validatePhoneInput(cleanPhone);
      if (phoneError) {
        showNotification(phoneError, 'error');
        return;
      }
    }

    const nextDisplayName = wantsIdentityUpdate
      ? formatFirstLastDisplayName(cleanFirst, cleanLast)
      : undefined;

    const cleanInstruments = Array.from(new Set(data.instruments.map(s => s.trim().slice(0, 80)).filter(Boolean))).slice(0, 20);
    const splitRoles = splitLegacyVocalRolesAndTessitura(data.vocalRoles, data.vocalProfile);
    const cleanVocalRoles = splitRoles.vocalRoles;
    const hasRegieRolesUpdate = data.regieRoles !== undefined;
    const cleanRegieRoles = hasRegieRolesUpdate
      ? sanitizeSkillList(data.regieRoles, [], MAX_MEMBER_REGIE_ROLES)
      : undefined;
    const hasVocalProfileUpdate = data.vocalProfile !== undefined || splitRoles.migrated;
    const cleanVocalProfile =
      data.vocalProfile === null && !splitRoles.migrated
        ? null
        : hasVocalProfileUpdate
          ? splitRoles.vocalProfile
          : undefined;

    try {
      const memberRef = doc(db, 'groups', currentGroup.id, 'members', memberUid);
      const existingDoc = libraryMemberDocsRef.current.some(m => m.uid === memberUid);
      if (existingDoc) {
        await updateDoc(memberRef, {
          instruments: cleanInstruments,
          vocalRoles: cleanVocalRoles,
          ...(hasRegieRolesUpdate ? { regieRoles: cleanRegieRoles } : {}),
          ...(hasVocalProfileUpdate ? { vocalProfile: cleanVocalProfile } : {}),
          ...(wantsIdentityUpdate && nextDisplayName
            ? {
                displayName: nextDisplayName,
                firstName: cleanFirst || null,
                lastName: cleanLast || null
              }
            : {}),
          ...(wantsPhoneUpdate ? { phone: cleanPhone || null } : {}),
          photoURL: deleteField(),
          bio: deleteField(),
          updatedAt: serverTimestamp()
        });
      } else {
        const target = allUsers.find(u => u.uid === memberUid);
        const displayName = (wantsIdentityUpdate && nextDisplayName)
          ? nextDisplayName
          : formatMemberDisplayName(target, 'Membre');
        const accesses = resolveMemberAccesses(currentGroup, memberUid, target?.role, target?.accesses);
        await setDoc(memberRef, stripUndefined({
          uid: memberUid,
          displayName,
          firstName: wantsIdentityUpdate ? (cleanFirst || undefined) : target?.firstName,
          lastName: wantsIdentityUpdate ? (cleanLast || undefined) : target?.lastName,
          phone: wantsPhoneUpdate ? (cleanPhone || undefined) : target?.phone,
          role: isLibraryAdmin ? accessesToLegacyRole(accesses) : 'member',
          accesses: isLibraryAdmin ? accesses : undefined,
          instruments: cleanInstruments,
          vocalRoles: cleanVocalRoles,
          ...(hasRegieRolesUpdate ? { regieRoles: cleanRegieRoles } : {}),
          ...(hasVocalProfileUpdate && cleanVocalProfile !== undefined ? { vocalProfile: cleanVocalProfile } : {}),
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }), { merge: true });
      }

      if ((wantsIdentityUpdate && nextDisplayName) || wantsPhoneUpdate) {
        if (isSelf || isSuperAdmin) {
          updateDoc(doc(db, 'users', memberUid), {
            ...(wantsIdentityUpdate && nextDisplayName
              ? {
                  displayName: nextDisplayName,
                  firstName: cleanFirst || null,
                  lastName: cleanLast || null
                }
              : {}),
            ...(wantsPhoneUpdate ? { phone: cleanPhone || null } : {}),
            updatedAt: serverTimestamp()
          }).catch(() => {});
        }
        if (isSelf && auth.currentUser && wantsIdentityUpdate && nextDisplayName) {
          updateProfile(auth.currentUser, { displayName: nextDisplayName }).catch(() => {});
        }
        if (isSelf) {
          setCurrentUser(prev =>
            prev && prev.uid === memberUid
              ? {
                  ...prev,
                  ...(wantsIdentityUpdate && nextDisplayName
                    ? {
                        displayName: nextDisplayName,
                        firstName: cleanFirst || undefined,
                        lastName: cleanLast || undefined
                      }
                    : {}),
                  ...(wantsPhoneUpdate ? { phone: cleanPhone || undefined } : {})
                }
              : prev
          );
        }
      }

      setAllUsers(prev =>
        prev.map(u =>
          u.uid === memberUid
            ? {
                ...u,
                instruments: cleanInstruments,
                vocalRoles: cleanVocalRoles,
                ...(hasRegieRolesUpdate ? { regieRoles: cleanRegieRoles } : {}),
                ...(hasVocalProfileUpdate ? { vocalProfile: cleanVocalProfile } : {}),
                ...(wantsIdentityUpdate && nextDisplayName
                  ? {
                      displayName: nextDisplayName,
                      firstName: cleanFirst || undefined,
                      lastName: cleanLast || undefined
                    }
                  : {}),
                ...(wantsPhoneUpdate ? { phone: cleanPhone || undefined } : {})
              }
            : u
        )
      );
      showNotification('Fiche membre enregistrée.', 'success');
    } catch (e: any) {
      if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.UPDATE, `groups/${currentGroup.id}/members/${memberUid}`);
      } else {
        showNotification('Erreur lors de la sauvegarde de la fiche.', 'error');
      }
    }
  }, [blockIfGuest, currentGroup, currentUser, isSuperAdmin, allUsers, showNotification]);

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
    if (typeof window !== 'undefined') {
      localStorage.removeItem('songbook_user');
      localStorage.removeItem('songbook_current_group_id');
      localStorage.removeItem('songbook_active_tab');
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
        localStorage.setItem(`songbook_cached_custom_pads_${groupId}`, JSON.stringify(updated));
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
  const isLeader = !isGuest && !isAdmin && effectiveAccesses.includes('setlists');
  const isEditor = !isGuest && !isAdmin && !isLeader && effectiveAccesses.includes('chants');
  const isMember = !isGuest && !isAdmin && !isLeader && !isEditor && effectiveAccesses.includes('pupitre');
  const isRegieOnly = !isGuest && Boolean(currentUser) && isRegieOnlyAccesses(effectiveAccesses);
  const isViewer = isGuest || isRegieOnly;

  const canAccessRepertoire = isGuest || effectiveAccesses.some(a => a === 'admin' || a === 'setlists' || a === 'chants' || a === 'pupitre');
  const canAccessSetlistsView = canAccessRepertoire;
  const canAccessStage = isGuest || effectiveAccesses.some(a => a === 'admin' || a === 'setlists' || a === 'chants' || a === 'pupitre');
  const canAccessProjection = isGuest || effectiveAccesses.some(a => a === 'admin' || a === 'setlists' || a === 'chants' || a === 'pupitre' || a === 'regie');
  const canAccessTools = !isRegieOnly && (isGuest || canAccessRepertoire);
  const canAccessGroupsView = !isGuest && !isRegieOnly;

  const canManageSongs = !isGuest && (effectiveAccesses.includes('admin') || effectiveAccesses.includes('chants'));
  const canManageSetlists = !isGuest && (effectiveAccesses.includes('admin') || effectiveAccesses.includes('setlists'));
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
          localStorage.setItem('songbook_active_tab', fallback);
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
          localStorage.setItem('songbook_active_tab', fallback);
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
        localStorage.setItem('songbook_active_tab', fallback);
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
      if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/planning_teams`);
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
          handleFirestoreError(e, OperationType.WRITE, `groups/${groupId}/planning_teams`);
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
      setSignupInProgress,
      completeSignupCreateLibrary,
      completeSignupJoinLibrary,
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
      activeTab,
      setActiveTab,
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
      setSignupInProgress,
      completeSignupCreateLibrary,
      completeSignupJoinLibrary,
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
      activeTab,
      setActiveTab,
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
