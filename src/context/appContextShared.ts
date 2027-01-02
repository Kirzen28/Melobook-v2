import { AccessPermission, AppBrandingConfig, AppNotification, AvailabilityRequest, AvailabilityRequestScope, CustomPad, DisplaySettings, Group, MemberNotificationItem, MemberNotificationPreferences, MemberSkillsConfig, MemberSkillsMutation, NavigationMenuConfig, NotificationType, OpenGraphConfig, PianoNoteDisplayMode, PlanningAssignment, PlanningAvailability, PlanningAvailabilityStatus, PlanningEventTypesConfig, PlanningLocation, PlanningPole, PlanningSlotStatus, PlanningTeam, SectionBorders, SectionColors, Setlist, SetlistHistoryRecord, SetlistSongOverride, Song, SongCardMetadataSettings, SongCategoriesConfig, SongMetadataVisibility, SongTypographySettings, StageSettings, SyncStatus, UserProfile, UserRole, VocalProfile } from '../types';
import { AppBuildInfo } from '../utils/pwaCache';
import { User as FirebaseUser } from 'firebase/auth';
import type { PendingLinkedBpmConflict } from '../utils/linkedBpmUtils';
import { safeStorageGet } from '../utils/safeStorage';

export const EMPTY_NOTIFICATIONS: AppNotification[] = [];

export const SYNC_SOFT_CAPS = {
  songs: 1500,
  setlists: 500,
  members: 500,
  customPads: 100,
} as const;

export const getFirestoreWriteErrorMessage = (
  error: unknown,
  isOnline = typeof navigator === 'undefined' ? true : navigator.onLine
): string | null => {
  const code = (error as { code?: string } | null)?.code;
  if (!isOnline || code === 'unavailable' || code === 'cancelled') return null;
  if (code === 'permission-denied' || code === 'unauthenticated') {
    return 'Permission refusée — modification non enregistrée sur le serveur.';
  }
  if (code === 'resource-exhausted') {
    return 'Quota Firestore atteint — modification non enregistrée sur le serveur.';
  }
  if (code === 'invalid-argument' || code === 'failed-precondition') {
    return 'Données refusées par le serveur — modification non synchronisée.';
  }
  return 'Échec de la synchronisation serveur — vérifiez votre connexion et réessayez.';
};

export const getFirestoreReadErrorMessage = (
  error: unknown,
  isOnline = typeof navigator === 'undefined' ? true : navigator.onLine
): string | null => {
  const code = (error as { code?: string } | null)?.code;
  if (!isOnline || code === 'unavailable' || code === 'cancelled') return null;
  if (code === 'resource-exhausted') {
    return 'Quota Firestore quotidien atteint — les chants et setlists ne peuvent pas être lus avant la réinitialisation (minuit heure du Pacifique).';
  }
  if (code === 'permission-denied' || code === 'unauthenticated') {
    return 'Permission refusée — impossible de lire les chants et setlists de cet espace.';
  }
  if (code === 'failed-precondition' || code === 'invalid-argument') {
    return 'Requête refusée par Firestore — impossible de charger les données de cet espace.';
  }
  const msg = (error as { message?: string } | null)?.message;
  return msg
    ? `Erreur de lecture Firestore : ${msg}`
    : 'Erreur de lecture Firestore — impossible de charger les données de cet espace.';
};

export const stripUndefined = <T extends Record<string, any>>(obj: T): T => {
  const result: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      result[k] = v;
    }
  }
  return result as T;
};

export const sanitizePersonalCapos = (raw: unknown): Record<string, number> => {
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

export const getPersonalCaposCacheKey = (uid?: string | null, guest = false, groupId?: string | null): string => {
  if (guest || !uid) {
    return `melobook_personal_capos_guest_${groupId || 'default'}`;
  }
  return `melobook_personal_capos_${uid}`;
};

export const generateInviteCode = (): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};

export const DEFAULT_GROUP: Group = {
  id: 'default-group',
  name: 'Espace Principal',
  ownerId: 'admin-kriveravelasquez',
  members: [],
  inviteCode: 'LOUAN7',
  description: 'Espace de louange et chants partagés.'
};

export const DEFAULT_STAGE_SETTINGS: StageSettings = {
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
  keepScreenAwake: true,
  showChordDiagrams: false,
  chordDiagramInstrument: 'guitar',
  chordDiagramPosition: 'top',
  chordDiagramLayout: 'carousel'
};

export interface AppContextType {
  currentUser: UserProfile | null;
  firebaseUser: FirebaseUser | null;
  authLoading: boolean;
  isGuest: boolean;
  enterGuestMode: (libraryCode: string, target?: { setlistId?: string; songId?: string }) => Promise<Group>;
  exitGuestMode: () => void;
  toggleLibraryGuestMode: (groupId: string, enabled: boolean) => Promise<boolean>;
  needsLibraryOnboarding: boolean;
  setNeedsLibraryOnboarding: (needs: boolean) => void;
  needsMemberProfileOnboarding: boolean;
  setNeedsMemberProfileOnboarding: (needs: boolean) => void;
  setSignupInProgress: (inProgress: boolean) => void;
  completeSignupCreateLibrary: (
    libraryName: string,
    libraryDescription?: string,
    displayNameOverride?: string | { displayName?: string; firstName?: string; lastName?: string; phone?: string },
    options?: { keepProfileOnboardingOpen?: boolean }
  ) => Promise<Group>;
  completeSignupJoinLibrary: (
    libraryIdentifier: string,
    displayNameOverride?: string | { displayName?: string; firstName?: string; lastName?: string; phone?: string },
    requestedAccesses?: AccessPermission[],
    options?: { keepProfileOnboardingOpen?: boolean }
  ) => Promise<Group>;
  pendingJoinGroup: {
    groupId: string;
    name: string;
    inviteCode: string;
    setlistId?: string;
    songId?: string;
  } | null;
  dismissPendingJoinGroup: () => void;
  hasPendingDeepLink: boolean;
  pendingDeepLinkInfo: {
    inviteCode?: string;
    setlistId?: string;
    songId?: string;
  } | null;
  groups: Group[];
  currentGroup: Group | null;
  // Aliases Bibliothèque
  libraries: Group[];
  currentLibrary: Group | null;
  songs: Song[];
  setlists: Setlist[];
  librarySyncError?: string | null;
  activeTab: 'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin';
  setActiveTab: (tab: 'dashboard' | 'repertoire' | 'setlists' | 'planning' | 'members' | 'stage' | 'groups' | 'editor' | 'settings' | 'tuner' | 'presentation' | 'roadmap' | 'changelog' | 'superadmin') => void;
  canGoBackTab: boolean;
  goBackTab: () => boolean;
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
  createSong: (
    songData: Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>,
    options?: { silent?: boolean; selectSong?: boolean }
  ) => Promise<string>;
  importSong: (songData: Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  updateSong: (
    id: string,
    songData: Partial<Song>,
    options?: { silent?: boolean }
  ) => Promise<boolean>;
  deleteSong: (id: string) => Promise<void>;
  linkSongs: (songId1: string, songId2: string) => Promise<boolean | void>;
  unlinkSongs: (songId1: string, songId2: string) => Promise<void>;
  pendingLinkedBpmConflict: PendingLinkedBpmConflict | null;
  resolveLinkedBpmConflict: (selectedBpm: number) => Promise<void>;
  cancelLinkedBpmConflict: () => void;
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
  updateGroup: (groupId: string, data: Partial<Pick<Group, 'name' | 'description' | 'inviteCode' | 'googleDriveFolderId' | 'googleDriveFolderUrl' | 'googleDriveFolderName' | 'defaultPlanningView'>>) => Promise<boolean>;
  deleteGroup: (groupId: string, options?: { deleteAssociatedData?: boolean; silent?: boolean }) => Promise<boolean>;
  joinGroup: (inviteCode: string, requestedAccesses?: AccessPermission[]) => Promise<boolean>;
  switchGroup: (groupId: string) => void;
  assignMembersToGroup: (groupId: string, memberUids: string[]) => Promise<boolean>;
  removeMemberFromGroup: (groupId: string, memberUid: string) => Promise<boolean>;
  setGroupMembers: (groupId: string, memberUids: string[]) => Promise<boolean>;
  // Aliases Bibliothèque
  createLibrary: (name: string, description?: string) => Promise<string>;
  updateLibrary: (libraryId: string, data: Partial<Pick<Group, 'name' | 'description' | 'inviteCode' | 'googleDriveFolderId' | 'googleDriveFolderUrl' | 'googleDriveFolderName' | 'defaultPlanningView'>>) => Promise<boolean>;
  deleteLibrary: (libraryId: string, options?: { deleteAssociatedData?: boolean }) => Promise<boolean>;
  joinLibrary: (inviteCode: string, requestedAccesses?: AccessPermission[]) => Promise<boolean>;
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
  notificationPreferences: MemberNotificationPreferences;
  updateNotificationPreferences: (patch: Partial<MemberNotificationPreferences>) => Promise<void>;
  nativeNotificationPermission: NotificationPermission | 'unsupported';
  enableNativeNotifications: () => Promise<NotificationPermission | 'unsupported'>;
  sendTestNotification: () => Promise<void>;
  handleMemberNotificationAction: (item: MemberNotificationItem) => Promise<void>;
  requestedSettingsSection: string | null;
  clearRequestedSettingsSection: () => void;
  openNotificationSettings: () => void;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  openDashboardRehearsal: (setlistId: string, songIndex?: number) => void;
  openDashboardSongInStage: (songId: string, setlistId?: string | null) => void;
}

export function loadLibraryLocalCache<T extends { id?: string }>(key: string): T[] {
  try {
    const raw = safeStorageGet(key);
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
}
