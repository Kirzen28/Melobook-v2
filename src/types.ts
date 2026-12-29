export type AccessPermission = 'admin' | 'membre' | 'regie';

export type UserRole = 'admin' | 'leader' | 'editor' | 'member' | 'viewer';

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'error';

export type NotationSystem = 'standard' | 'latin' | 'roman' | 'nashville';

export type PianoNoteDisplayMode = NotationSystem | 'none';

export type VocalArrangementType = 'Unisson' | 'Lead' | '2e voix' | '3e voix';

export type VocalGender = 'male' | 'female';

export interface VocalProfile {
  gender: VocalGender | null;
  lowestMidi: number | null;
  lowestNote: string | null;
  highestMidi: number | null;
  highestNote: string | null;
  voiceType: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  currentGroupId: string | null;
  role: UserRole;
  accesses?: AccessPermission[];
  instruments?: string[];
  vocalRoles?: string[];
  regieRoles?: string[];
  vocalProfile?: VocalProfile | null;
  personalCapos?: Record<string, number>;
  personalKeys?: Record<string, string>;
  pianoNoteDisplay?: PianoNoteDisplayMode;
  createdAt?: any;
}

export interface Group {
  id: string;
  name: string;
  ownerId: string;
  members: string[]; // array of UIDs
  memberRoles?: Record<string, UserRole>;
  memberAccesses?: Record<string, AccessPermission[]>;
  inviteCode: string;
  guestEnabled?: boolean;
  googleDriveFolderId?: string | null;
  googleDriveFolderUrl?: string | null;
  googleDriveFolderName?: string | null;
  regieRoles?: string[] | null;
  customCategories?: string[];
  hiddenCategories?: string[];
  description?: string;
  createdAt?: any;
}

export type Library = Group;

export interface Song {
  id: string;
  groupId: string;
  title: string;
  artist: string;
  album?: string;
  key: string;
  tempo: number;
  bpm?: number; // BPM (Beats Per Minute) explicit metadata
  timeSignature?: string;
  duration?: string; // ex: 4:30, 03:45, 5 min
  durationMode?: 'auto' | 'custom';
  ccli?: string; // Numéro CCLI (SongSelect)
  copyright?: string; // Droits d'auteur & mentions légales
  contentChordPro: string;
  content?: string;
  folderId?: string | null;
  capo?: number;
  tags?: string[];
  language?: string;
  linkedSongIds?: string[];
  notes?: string;
  youtubeUrl?: string; // Lien externe YouTube
  audioUrl?: string; // Lien direct audio ou enregistrement
  spotifyUrl?: string; // Lien direct Spotify (morceau, album, playlist)
  createdAt?: any;
  updatedAt?: any;
}

export type SetlistSectionEntryKind = 'original' | 'recall' | 'duplicate';

export interface SetlistSectionEntry {
  id: string;
  sourceIndex: number;
  kind: SetlistSectionEntryKind;
  hidden?: boolean;
}

export interface SetlistSongOverride {
  key?: string | null;
  tempo?: number;
  bpm?: number;
  capo?: number;
  transposeOffset?: number;
  duration?: string;
  notes?: string;
  sectionRepeats?: Record<number, number>;
  sectionStructure?: SetlistSectionEntry[] | null;
  spotifyUrl?: string;
  leadUid?: string | null;
  leadName?: string | null;
  keyUpdatedAt?: number;
  keyUpdatedByUid?: string | null;
  keyUpdatedByName?: string | null;
}

export interface SetlistSeparator {
  label: string;
  duration?: string;
}

export interface Setlist {
  id: string;
  groupId: string;
  name: string;
  date: string;
  songIds: string[];
  songOverrides?: Record<string, SetlistSongOverride>;
  separators?: Record<string, SetlistSeparator>;
  notes?: string;
  targetDuration?: number;
  directorUid?: string | null;
  directorName?: string | null;
  createdAt?: any;
}

export type SetlistEventType = 'rehearsal' | 'concert' | 'service' | 'other';

export interface SetlistHistorySongSnapshot {
  id: string;
  title: string;
  artist?: string;
  key?: string;
  tempo?: number;
}

export interface SetlistHistoryRecord {
  id: string;
  groupId: string;
  setlistId: string;
  setlistName: string;
  eventType: SetlistEventType;
  date: string;
  playedAt?: any;
  durationMinutes?: number;
  location?: string;
  notes?: string;
  songIds: string[];
  songsSnapshot?: SetlistHistorySongSnapshot[];
  playedByUid?: string;
  playedByName?: string;
  createdAt?: any;
}

export interface StageSettings {
  fontSize: number; // in px or rem scale
  showChords: boolean;
  transposeOffset: number; // -11 to +11
  notation: NotationSystem; // 'standard' | 'latin' | 'roman' | 'nashville'
  autoScrollSpeed: number; // 1 to 10
  isAutoScrolling: boolean;
  columns: 1 | 2 | 3 | 4 | 5 | 'auto';
  theme: 'dark' | 'light';
  capo: number; // 0 to 7
  showMetronome: boolean;
  soundMetronome: boolean;
  reduceMotion?: boolean;
  keepScreenAwake?: boolean;
  showChordDiagrams?: boolean;
  chordDiagramInstrument?: 'guitar' | 'piano';
  chordDiagramPosition?: 'top' | 'bottom';
}

export interface SongTypographySettings {
  titleSize: number; // e.g. 26px (16-48px)
  metadataSize: number; // e.g. 13px (10-22px)
  lyricsSize: number; // e.g. 18px (12-38px)
  headerSize: number; // e.g. 12px (10-28px)
  chordSize: number; // e.g. 16px (11-32px)
  lineSpacing: number; // e.g. 1.4 (1.0-2.4)
  sectionSpacing?: number; // e.g. 8px (0-48px)
  titleFont?: string; // e.g. 'Outfit'
  bodyFont?: string; // e.g. 'Inter'
  customGoogleFonts?: string[]; // imported Google fonts
}

export interface SectionColors {
  verse: string; // Couplet
  chorus: string; // Refrain
  bridge: string; // Pont
  intro: string; // Intro
  outro: string; // Outro / Fin
  preChorus: string; // Pré-refrain
  instrumental: string; // Instrumental / Solo
  tag: string; // Tag / Coda
  general: string; // Général / Autre
}

export interface SectionBorders {
  left: boolean;
  right: boolean;
  top: boolean;
  bottom: boolean;
}

export interface SongMetadataVisibility {
  title?: boolean;
  artist: boolean;
  album?: boolean;
  language: boolean;
  duration: boolean;
  tags: boolean;
  controlsBar: boolean;
  notes: boolean;
  actions: boolean;
  vocalArrangement: boolean;
  sectionHeaders: boolean;
  ccli: boolean;
  copyright: boolean;
}

export type PreviewMetadataVisibility = SongMetadataVisibility;

export interface DisplaySettings {
  typography: SongTypographySettings;
  sectionColors: SectionColors;
  sectionBorders?: SectionBorders;
  chordColor?: string;
  metadataVisibility?: SongMetadataVisibility;
}

export interface SongCardMetadataSettings {
  showKey: boolean;
  showTempo: boolean;
  showDuration: boolean;
  showCategories: boolean;
  showAlbum?: boolean;
  showCcli?: boolean;
  showCopyright?: boolean;
}

export type NotificationType = 'success' | 'info' | 'warning' | 'error';

export interface AppNotification {
  id: string;
  title?: string;
  message: string;
  type?: NotificationType;
  duration?: number;
}

export interface BibleVerseItem {
  verseNumber: number;
  text: string;
}

export interface BiblePassageData {
  bookId: number;
  bookName: string;
  chapter: number;
  verseStart: number;
  verseEnd?: number;
  version: string; // e.g. 'LSG', 'S21', 'NBS', 'PDV'
  referenceText: string; // e.g. 'Jean 3:16' ou 'Psaume 23:1-3'
  text: string;
  verses: BibleVerseItem[];
}

export interface CustomPad {
  id: string;
  groupId: string;
  name: string;
  rootSemitone: number; // 0 for C, 1 for C#, etc.
  rootKey: string; // "C", "D", "G", etc.
  audioUrl?: string; // URL in Storage or data URL
  audioData?: string; // Base64 audio data if stored directly
  fileSize?: number;
  duration?: number;
  createdAt?: any;
  createdBy?: string;
  createdByName?: string;
}

export type RoadmapCategory = 'idea' | 'bug';

export type RoadmapStatus = 'idea_bug' | 'planned' | 'in_progress' | 'live';

export interface RoadmapFeature {
  id: string;
  name: string;
  order: number;
  authorId: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface RoadmapItem {
  id: string;
  title: string;
  description: string;
  category: RoadmapCategory;
  status: RoadmapStatus;
  featureId?: string | null;
  featureName?: string | null;
  images: string[];
  authorId: string;
  authorName: string;
  likesCount: number;
  commentsCount: number;
  lastCommentId?: string | null;
  createdAt?: any;
  updatedAt?: any;
}

export interface RoadmapComment {
  id: string;
  itemId: string;
  text: string;
  authorId: string;
  authorName: string;
  createdAt?: any;
}

export type PlanningPole = 'musique' | 'chant' | 'regie';

export type PlanningAvailabilityStatus = 'available' | 'maybe' | 'unavailable';

export type PlanningSlotStatus = 'assigned' | 'confirmed' | 'declined';

export interface PlanningTeamMember {
  uid: string;
  displayName: string;
  pole: PlanningPole;
  roleLabel: string;
}

export interface PlanningTeam {
  id: string;
  groupId: string;
  name: string;
  description?: string;
  color?: string;
  defaultLocation?: string | null;
  defaultLocationAddress?: string | null;
  members: PlanningTeamMember[];
  createdBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

export type MemberGroupColor = 'blue' | 'emerald' | 'purple' | 'amber' | 'rose' | 'slate';

export interface MemberGroup {
  id: string;
  groupId: string;
  name: string;
  description?: string;
  color?: MemberGroupColor;
  memberIds: string[];
  createdBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface PlanningAvailability {
  id: string;
  groupId: string;
  date: string; // YYYY-MM-DD
  uid: string;
  displayName: string;
  status: PlanningAvailabilityStatus;
  preferredPoles?: PlanningPole[];
  note?: string;
  updatedAt?: any;
}

export interface PlanningSlot {
  id: string;
  uid?: string | null;
  memberName: string;
  pole: PlanningPole;
  roleLabel: string;
  status: PlanningSlotStatus;
  note?: string;
}

export type PlanningEventType = 'louange' | 'repetition';

export interface PlanningLocation {
  id: string;
  groupId: string;
  name: string;
  address?: string;
  notes?: string;
  defaultCallTime?: string;
  defaultServiceTime?: string;
  defaultRehearsalLocation?: string;
  defaultRehearsalLocationAddress?: string;
  defaultRehearsalTime?: string;
  createdBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

export type PlanningRecurrenceFrequency = 'weekly' | 'biweekly' | 'monthly';

export type BuiltinPlanningMomentType =
  | 'accueil'
  | 'louange'
  | 'predication'
  | 'sainte_cene'
  | 'priere'
  | 'temoignage'
  | 'bapteme'
  | 'autre';

export type PlanningMomentType = BuiltinPlanningMomentType | (string & {});

export type PlanningMomentTypeColor =
  | 'sky'
  | 'emerald'
  | 'indigo'
  | 'rose'
  | 'purple'
  | 'amber'
  | 'cyan'
  | 'slate';

export interface PlanningMomentTypeOption {
  value: PlanningMomentType;
  label: string;
  color: PlanningMomentTypeColor;
}

export interface PlanningMoment {
  id: string;
  order: number;
  label: string;
  momentType?: PlanningMomentType;
  startTime?: string | null;
  durationMinutes?: number | null;
  speakerUid?: string | null;
  speakerName?: string | null;
  techNotes?: string | null;
  setlistId?: string | null;
  setlistName?: string | null;
}

export interface PlanningAssignment {
  id: string;
  groupId: string;
  eventType?: PlanningEventType;
  eventCategory?: string | null;
  parentAssignmentId?: string | null;
  setlistId?: string | null;
  setlistName?: string | null;
  date: string; // YYYY-MM-DD
  title: string;
  callTime?: string;
  serviceTime?: string;
  location?: string;
  locationAddress?: string | null;
  rehearsalDate?: string;
  rehearsalTime?: string;
  rehearsalLocation?: string;
  teamPresetId?: string | null;
  teamPresetName?: string | null;
  teamPresetIds?: string[] | null;
  teamPresetNames?: string[] | null;
  recurrenceId?: string | null;
  recurrenceFrequency?: PlanningRecurrenceFrequency | null;
  recurrenceUntil?: string | null;
  slots: PlanningSlot[];
  moments?: PlanningMoment[];
  notes?: string;
  updatedBy?: string;
  updatedByName?: string;
  createdAt?: any;
  updatedAt?: any;
}

export type AppBrandingFontId =
  | 'plus-jakarta-sans'
  | 'outfit'
  | 'manrope'
  | 'dm-sans'
  | 'bricolage-grotesque'
  | 'public-sans'
  | 'playfair-display'
  | 'lora';

export interface AppBrandingConfig {
  id: 'branding';
  logoMode: 'default' | 'custom';
  customLogoDataUrl?: string | null;
  accentColor: string;
  lightBgColor: string;
  lightSurfaceColor: string;
  darkBgColor: string;
  darkSurfaceColor: string;
  fontFamily: AppBrandingFontId;
  updatedBy?: string;
  updatedAt?: any;
}

export type OpenGraphTwitterCard = 'summary_large_image' | 'summary';
export type OpenGraphAspectRatio = '1.91:1' | '1:1';

export interface OpenGraphConfig {
  id: 'open_graph';
  siteName: string;
  title: string;
  description: string;
  twitterCard: OpenGraphTwitterCard;
  imageMode: 'default' | 'custom';
  imageAspectRatio: OpenGraphAspectRatio;
  customImageDataUrl?: string | null;
  imageVersion: number;
  updatedBy?: string;
  updatedAt?: any;
}

export interface MemberSkillsMutation {
  instrumentRenames?: Array<{ from: string; to: string }>;
  instrumentDeletions?: string[];
  vocalRoleRenames?: Array<{ from: string; to: string }>;
  vocalRoleDeletions?: string[];
  voiceTypeRenames?: Array<{ from: string; to: string }>;
  voiceTypeDeletions?: string[];
  regieRoleRenames?: Array<{ from: string; to: string }>;
  regieRoleDeletions?: string[];
}

export interface MemberSkillsConfig {
  id: 'member_skills';
  instruments: string[];
  vocalRoles: string[];
  voiceTypes: string[];
  regieRoles: string[];
  updatedBy?: string;
  updatedAt?: any;
}

export interface PlanningEventTypesConfig {
  id: 'event_types';
  eventTypes: string[];
  updatedBy?: string;
  updatedAt?: any;
}

export interface PlanningMomentTypesConfig {
  id: 'moment_types';
  momentTypes: PlanningMomentTypeOption[];
  updatedBy?: string;
  updatedAt?: any;
}

export interface SongCategoriesConfig {
  id: 'song_categories';
  excludedTags: string[];
  updatedBy?: string;
  updatedAt?: any;
}

export type MenuGroupId = 'navigation' | 'team_admin' | 'tools' | 'app_info';

export type MenuItemId =
  | 'dashboard'
  | 'repertoire'
  | 'setlists'
  | 'planning'
  | 'presentation'
  | 'library_switcher'
  | 'members'
  | 'groups'
  | 'superadmin'
  | 'metronome'
  | 'piano'
  | 'tuner'
  | 'settings'
  | 'roadmap'
  | 'changelog'
  | 'install_pwa';

export type DesktopNavItemId =
  | 'dashboard'
  | 'repertoire'
  | 'setlists'
  | 'planning'
  | 'presentation'
  | 'members'
  | 'groups';

export interface NavigationMenuGroup {
  id: MenuGroupId;
  label: string;
  items: MenuItemId[];
}

export interface NavigationMenuConfig {
  id: 'navigation_menu';
  groups: NavigationMenuGroup[];
  desktopNavOrder: DesktopNavItemId[];
  updatedBy?: string;
  updatedAt?: any;
}

export type ChangelogCategory = 'feature' | 'improvement' | 'fix';

export interface ChangelogEntry {
  id: string;
  version: string;
  releaseDate: string; // YYYY-MM-DD
  title: string;
  summary?: string;
  features: string[];
  improvements: string[];
  fixes: string[];
  authorId?: string;
  createdAt?: any;
  updatedAt?: any;
  isSeed?: boolean;
}

export type AvailabilityRequestScope = 'all' | 'teams' | 'members';

export interface AvailabilityRequest {
  id: string;
  groupId: string;
  title: string;
  message?: string | null;
  dates: string[]; // YYYY-MM-DD
  targetScope: AvailabilityRequestScope;
  targetTeamIds?: string[];
  targetUids?: string[];
  dueDate?: string | null;
  createdBy: string;
  createdByName: string;
  createdAt?: any;
  updatedAt?: any;
}

export type MemberNotificationCategory =
  | 'assignment'
  | 'availability'
  | 'setlist'
  | 'rehearsal'
  | 'songs'
  | 'roadmap'
  | 'changelog';

export type EventLeadDaysOption = 0 | 1 | 2 | 3 | 7;
export type EventLeadHoursOption = 0 | 0.5 | 1 | 2 | 4;
export type AvailabilityReminderDaysOption = 0 | 1 | 3 | 7;

export interface MemberNotificationPreferences {
  nativeEnabled: boolean;
  categories: Record<MemberNotificationCategory, boolean>;
  eventLeadDays: EventLeadDaysOption;
  eventLeadHours: EventLeadHoursOption;
  availabilityReminderDays: AvailabilityReminderDaysOption;
}

export interface MemberNotificationItem {
  id: string;
  category: MemberNotificationCategory;
  title: string;
  description: string;
  dateLabel?: string;
  timestampMs: number;
  unread: boolean;
  priority: 'high' | 'normal';
  actionLabel?: string;
  targetTab?: 'dashboard' | 'planning' | 'stage' | 'repertoire' | 'members' | 'roadmap' | 'changelog' | 'settings';
  targetSetlistId?: string;
  targetSongId?: string;
  targetPlanningId?: string;
  targetRoadmapItemId?: string;
}
