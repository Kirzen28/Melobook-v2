import {
  AvailabilityReminderDaysOption,
  EventLeadDaysOption,
  EventLeadHoursOption,
  MemberNotificationCategory,
  MemberNotificationItem,
  MemberNotificationPreferences,
  PlanningAssignment,
} from '../types';
import { safeStorageGet, safeStorageSet } from './safeStorage';

export const NOTIFICATION_CATEGORIES: MemberNotificationCategory[] = [
  'availability',
  'assignment',
  'rehearsal',
  'setlist',
  'songs',
  'roadmap',
  'changelog',
];

export const DEFAULT_NOTIFICATION_PREFERENCES: MemberNotificationPreferences = {
  nativeEnabled: true,
  categories: {
    availability: true,
    assignment: true,
    rehearsal: true,
    setlist: true,
    songs: true,
    roadmap: true,
    changelog: true,
  },
  eventLeadDays: 1,
  eventLeadHours: 2,
  availabilityReminderDays: 3,
};

export const NOTIFICATION_CATEGORY_LABELS: Record<MemberNotificationCategory, string> = {
  availability: 'Demandes de disponibilités',
  assignment: 'Convocations & rappels',
  rehearsal: 'Répétitions & événements proches',
  setlist: 'Changements setlist, tonalité, horaire, lieu',
  songs: 'Nouveaux chants ajoutés',
  roadmap: 'Commentaires feuille de route',
  changelog: 'Nouveautés de l’application',
};

export const EVENT_LEAD_DAYS_OPTIONS: { value: string; label: string }[] = [
  { value: '0', label: 'Désactivé' },
  { value: '1', label: 'J-1 (la veille)' },
  { value: '2', label: 'J-2 (2 jours avant)' },
  { value: '3', label: 'J-3 (3 jours avant)' },
  { value: '7', label: 'J-7 (1 semaine avant)' },
];

export const EVENT_LEAD_HOURS_OPTIONS: { value: string; label: string }[] = [
  { value: '0', label: 'Désactivé' },
  { value: '0.5', label: '30 min avant' },
  { value: '1', label: '1 heure avant' },
  { value: '2', label: '2 heures avant' },
  { value: '4', label: '4 heures avant' },
];

export const AVAILABILITY_REMINDER_DAYS_OPTIONS: { value: string; label: string }[] = [
  { value: '0', label: 'Désactivé' },
  { value: '1', label: 'À J-1 ou moins' },
  { value: '3', label: 'À J-3 ou moins' },
  { value: '7', label: 'À J-7 ou moins' },
];

const VALID_EVENT_LEAD_DAYS = new Set<number>([0, 1, 2, 3, 7]);
const VALID_EVENT_LEAD_HOURS = new Set<number>([0, 0.5, 1, 2, 4]);
const VALID_AVAIL_REMINDER_DAYS = new Set<number>([0, 1, 3, 7]);

export function sanitizeNotificationPreferences(raw: unknown): MemberNotificationPreferences {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};
  const rawCats = src.categories && typeof src.categories === 'object' ? src.categories : {};
  const categories = { ...DEFAULT_NOTIFICATION_PREFERENCES.categories };
  for (const key of NOTIFICATION_CATEGORIES) {
    if (typeof rawCats[key] === 'boolean') {
      categories[key] = rawCats[key];
    }
  }
  const eventLeadDays = VALID_EVENT_LEAD_DAYS.has(Number(src.eventLeadDays))
    ? (Number(src.eventLeadDays) as EventLeadDaysOption)
    : DEFAULT_NOTIFICATION_PREFERENCES.eventLeadDays;
  const eventLeadHours = VALID_EVENT_LEAD_HOURS.has(Number(src.eventLeadHours))
    ? (Number(src.eventLeadHours) as EventLeadHoursOption)
    : DEFAULT_NOTIFICATION_PREFERENCES.eventLeadHours;
  const availabilityReminderDays = VALID_AVAIL_REMINDER_DAYS.has(Number(src.availabilityReminderDays))
    ? (Number(src.availabilityReminderDays) as AvailabilityReminderDaysOption)
    : DEFAULT_NOTIFICATION_PREFERENCES.availabilityReminderDays;

  return {
    nativeEnabled: typeof src.nativeEnabled === 'boolean' ? src.nativeEnabled : true,
    categories,
    eventLeadDays,
    eventLeadHours,
    availabilityReminderDays,
  };
}

export function parseEventStartMs(dateIso: string, timeStr?: string | null): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso || '')) return null;
  let hours = 9;
  let minutes = 0;
  if (typeof timeStr === 'string' && timeStr.trim()) {
    const match = timeStr.trim().match(/^(\d{1,2})[:hH](\d{2})?$/);
    if (match) {
      const h = Number(match[1]);
      const m = Number(match[2] || '0');
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        hours = h;
        minutes = m;
      }
    }
  }
  const [y, mo, d] = dateIso.split('-').map(Number);
  const dt = new Date(y, mo - 1, d, hours, minutes, 0, 0);
  const ms = dt.getTime();
  return Number.isFinite(ms) ? ms : null;
}

export function formatLeadHoursLabel(hours: number): string {
  if (hours === 0.5) return '30 min';
  return `${hours} h`;
}

export interface AssignmentSnapshot {
  date: string;
  callTime: string;
  serviceTime: string;
  location: string;
  setlistId: string;
  title: string;
}

export interface AssignmentChangeNotice {
  id: string;
  assignmentId: string;
  title: string;
  date: string;
  setlistId?: string;
  summary: string;
  timestampMs: number;
}

export function toAssignmentSnapshot(a: PlanningAssignment): AssignmentSnapshot {
  return {
    date: a.date || '',
    callTime: a.callTime || '',
    serviceTime: a.serviceTime || '',
    location: a.location || a.locationAddress || '',
    setlistId: a.setlistId || '',
    title: a.title || '',
  };
}

export function diffUpcomingAssignmentChanges(params: {
  assignments: PlanningAssignment[];
  uid: string;
  todayIso: string;
  prevSnapshots: Record<string, AssignmentSnapshot> | null;
  nowMs?: number;
}): {
  nextSnapshots: Record<string, AssignmentSnapshot>;
  changes: AssignmentChangeNotice[];
} {
  const { assignments, uid, todayIso, prevSnapshots, nowMs = Date.now() } = params;
  const nextSnapshots: Record<string, AssignmentSnapshot> = {};
  const changes: AssignmentChangeNotice[] = [];

  for (const a of assignments) {
    if (!a.date || a.date < todayIso) continue;
    const isAssigned = (a.slots || []).some((s) => s.uid === uid);
    if (!isAssigned) continue;
    const curr = toAssignmentSnapshot(a);
    nextSnapshots[a.id] = curr;
    if (!prevSnapshots || !prevSnapshots[a.id]) continue;

    const prev = prevSnapshots[a.id];
    const diffs: string[] = [];
    if (prev.date !== curr.date) diffs.push(`date modifiée (${curr.date})`);
    if (prev.callTime !== curr.callTime || prev.serviceTime !== curr.serviceTime) {
      const nextTime = curr.callTime || curr.serviceTime || 'à préciser';
      diffs.push(`horaire modifié (${nextTime})`);
    }
    if (prev.location !== curr.location) {
      diffs.push(`lieu modifié (${curr.location || 'à préciser'})`);
    }
    if (prev.setlistId !== curr.setlistId) {
      diffs.push(curr.setlistId ? 'setlist mise à jour' : 'setlist retirée');
    }

    if (diffs.length > 0) {
      const sig = `${curr.date}|${curr.callTime}|${curr.serviceTime}|${curr.location}|${curr.setlistId}`;
      changes.push({
        id: `assign-change:${a.id}:${sig}`,
        assignmentId: a.id,
        title: curr.title || 'Événement',
        date: curr.date,
        setlistId: curr.setlistId || undefined,
        summary: diffs.join(', '),
        timestampMs: nowMs,
      });
    }
  }

  return { nextSnapshots, changes };
}

export interface RoadmapCommentSnapshot {
  count: number;
  lastCommentId: string | null;
}

export function getNativeNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNativeNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showNativeNotification(payload: {
  id: string;
  title: string;
  body: string;
  targetTab?: string;
  targetSetlistId?: string;
  targetSongId?: string;
  targetPlanningId?: string;
  targetRoadmapItemId?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: payload.id,
    data: {
      notificationId: payload.id,
      targetTab: payload.targetTab || 'dashboard',
      targetSetlistId: payload.targetSetlistId || null,
      targetSongId: payload.targetSongId || null,
      targetPlanningId: payload.targetPlanningId || null,
      targetRoadmapItemId: payload.targetRoadmapItemId || null,
    },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(payload.title, options);
        return true;
      }
    }
  } catch {
    // Fallback to window Notification below
  }

  try {
    new Notification(payload.title, options);
    return true;
  } catch {
    return false;
  }
}

export function pickNativeNotificationsToDispatch(params: {
  items: MemberNotificationItem[];
  deliveredIds: string[];
  preferences: MemberNotificationPreferences;
  maxBatch?: number;
}): MemberNotificationItem[] {
  const { items, deliveredIds, preferences, maxBatch = 3 } = params;
  if (!preferences.nativeEnabled) return [];
  const deliveredSet = new Set(deliveredIds);
  return items
    .filter((item) => item.unread && !deliveredSet.has(item.id))
    .slice(0, maxBatch);
}

const DELIVERED_KEY_PREFIX = 'melobook_notif_delivered_';
const PREFS_KEY_PREFIX = 'melobook_notif_prefs_';
const ASSIGN_SNAP_KEY_PREFIX = 'melobook_notif_assign_snaps_';
const ROADMAP_SNAP_KEY_PREFIX = 'melobook_notif_roadmap_snaps_';
const CHANGE_CACHE_KEY_PREFIX = 'melobook_notif_changes_';
const PWA_DISMISSED_KEY = 'melobook_pwa_banner_dismissed_v1';

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = safeStorageGet(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    safeStorageSet(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export const loadLocalNotificationPrefs = (uid: string): MemberNotificationPreferences =>
  sanitizeNotificationPreferences(readJson(`${PREFS_KEY_PREFIX}${uid}`, null));

export const saveLocalNotificationPrefs = (uid: string, prefs: MemberNotificationPreferences): void =>
  writeJson(`${PREFS_KEY_PREFIX}${uid}`, prefs);

export const loadDeliveredNativeIds = (uid: string): string[] => {
  const raw = readJson<unknown>(`${DELIVERED_KEY_PREFIX}${uid}`, []);
  return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string').slice(0, 200) : [];
};

export const saveDeliveredNativeIds = (uid: string, ids: string[]): void =>
  writeJson(`${DELIVERED_KEY_PREFIX}${uid}`, Array.from(new Set(ids)).slice(0, 200));

export const loadAssignmentSnapshots = (
  uid: string,
  groupId: string
): Record<string, AssignmentSnapshot> | null =>
  readJson<Record<string, AssignmentSnapshot> | null>(`${ASSIGN_SNAP_KEY_PREFIX}${uid}_${groupId}`, null);

export const saveAssignmentSnapshots = (
  uid: string,
  groupId: string,
  snaps: Record<string, AssignmentSnapshot>
): void => writeJson(`${ASSIGN_SNAP_KEY_PREFIX}${uid}_${groupId}`, snaps);

export const loadAssignmentChanges = (uid: string, groupId: string): AssignmentChangeNotice[] => {
  const raw = readJson<unknown>(`${CHANGE_CACHE_KEY_PREFIX}${uid}_${groupId}`, []);
  return Array.isArray(raw) ? (raw as AssignmentChangeNotice[]).slice(0, 30) : [];
};

export const saveAssignmentChanges = (
  uid: string,
  groupId: string,
  changes: AssignmentChangeNotice[]
): void => writeJson(`${CHANGE_CACHE_KEY_PREFIX}${uid}_${groupId}`, changes.slice(0, 30));

export const loadRoadmapCommentSnapshots = (
  uid: string
): Record<string, RoadmapCommentSnapshot> | null =>
  readJson<Record<string, RoadmapCommentSnapshot> | null>(`${ROADMAP_SNAP_KEY_PREFIX}${uid}`, null);

export const saveRoadmapCommentSnapshots = (
  uid: string,
  snaps: Record<string, RoadmapCommentSnapshot>
): void => writeJson(`${ROADMAP_SNAP_KEY_PREFIX}${uid}`, snaps);

export const isPwaBannerPermanentlyDismissed = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return safeStorageGet(PWA_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
};

export const setPwaBannerPermanentlyDismissed = (): void => {
  if (typeof window === 'undefined') return;
  try {
    safeStorageSet(PWA_DISMISSED_KEY, '1');
  } catch {}
};

export function isMobileBrowserUserAgent(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || '');
}
