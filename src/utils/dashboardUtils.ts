import type {
  AvailabilityRequest,
  ChangelogEntry,
  MemberNotificationItem,
  MemberNotificationPreferences,
  PlanningAssignment,
  PlanningAvailability,
  PlanningPole,
  PlanningSlot,
  PlanningTeam,
  RoadmapItem,
  Setlist,
  Song
} from '../types';
import { getPersonalSongStorageKey } from './personalMusicSettings';
import {
  formatPlanningDateFr,
  getTodayIsoDate,
  isValidIsoDate,
  normalizePlanningEventType,
  shiftIsoDate
} from './planningUtils';
import {
  AssignmentChangeNotice,
  DEFAULT_NOTIFICATION_PREFERENCES,
  formatLeadHoursLabel,
  parseEventStartMs
} from './notificationUtils';

export interface MemberAssignmentSummary {
  assignment: PlanningAssignment;
  setlist: Setlist | null;
  mySlots: PlanningSlot[];
  linkedRehearsal: PlanningAssignment | null;
  isUpcoming: boolean;
}

export interface SongToRehearseItem {
  song: Song;
  setlistId: string;
  setlistName: string;
  setlistDate: string;
  assignmentId: string;
  setlistKey: string;
  personalKey: string | null;
  effectiveKey: string;
  personalCapo: number;
  setlistCapo: number;
  effectiveCapo: number;
  bpm: number | null;
  leadName: string | null;
  hasMedia: boolean;
  notes?: string;
  allSetlistNames: string[];
}

export interface UnansweredPlannedDateItem {
  date: string;
  assignmentId: string;
  title: string;
  eventType: 'louange' | 'repetition';
  location?: string;
  alreadyAssigned: boolean;
}

export function isMemberTargetedByAvailabilityRequest(
  req: AvailabilityRequest,
  uid: string,
  teams: PlanningTeam[]
): boolean {
  if (!uid) return false;
  if (req.targetScope === 'all') return true;
  if (req.targetScope === 'members') {
    return Array.isArray(req.targetUids) && req.targetUids.includes(uid);
  }
  if (req.targetScope === 'teams') {
    const teamIds = new Set(req.targetTeamIds || []);
    return teams.some(
      (team) => teamIds.has(team.id) && team.members.some((m) => m.uid === uid)
    );
  }
  return false;
}

export function getMemberUpcomingAssignments(params: {
  assignments: PlanningAssignment[];
  setlists: Setlist[];
  uid: string;
  todayIso?: string;
}): MemberAssignmentSummary[] {
  const { assignments, setlists, uid, todayIso = getTodayIsoDate() } = params;
  if (!uid) return [];
  const setlistById = new Map(setlists.map((s) => [s.id, s]));

  const mine = assignments
    .filter((a) => isValidIsoDate(a.date) && a.date >= todayIso)
    .map((assignment): MemberAssignmentSummary | null => {
      const mySlots = (assignment.slots || []).filter((slot) => slot.uid === uid);
      if (mySlots.length === 0) return null;
      const setlist = assignment.setlistId ? setlistById.get(assignment.setlistId) || null : null;
      const linkedRehearsal =
        assignments.find(
          (other) =>
            other.id !== assignment.id &&
            normalizePlanningEventType(other.eventType) === 'repetition' &&
            (other.parentAssignmentId === assignment.id ||
              (assignment.setlistId && other.setlistId === assignment.setlistId))
        ) || null;
      return {
        assignment,
        setlist,
        mySlots,
        linkedRehearsal,
        isUpcoming: true
      };
    })
    .filter((item): item is MemberAssignmentSummary => item !== null)
    .sort((a, b) => {
      const dateCmp = a.assignment.date.localeCompare(b.assignment.date);
      if (dateCmp !== 0) return dateCmp;
      return (a.assignment.callTime || a.assignment.serviceTime || '').localeCompare(
        b.assignment.callTime || b.assignment.serviceTime || ''
      );
    });

  return mine;
}

export function getUnansweredPlannedDates(params: {
  assignments: PlanningAssignment[];
  availabilities: PlanningAvailability[];
  uid: string;
  todayIso?: string;
}): UnansweredPlannedDateItem[] {
  const { assignments, availabilities, uid, todayIso = getTodayIsoDate() } = params;
  if (!uid) return [];
  const answeredDates = new Set(
    availabilities.filter((a) => a.uid === uid && isValidIsoDate(a.date)).map((a) => a.date)
  );

  const byDate = new Map<string, UnansweredPlannedDateItem>();
  const sorted = [...assignments]
    .filter((a) => isValidIsoDate(a.date) && a.date >= todayIso && !answeredDates.has(a.date))
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const a of sorted) {
    const assigned = (a.slots || []).some((s) => s.uid === uid);
    const existing = byDate.get(a.date);
    if (!existing) {
      byDate.set(a.date, {
        date: a.date,
        assignmentId: a.id,
        title: a.title || a.setlistName || 'Événement',
        eventType: normalizePlanningEventType(a.eventType),
        location: a.location,
        alreadyAssigned: assigned
      });
    } else if (assigned && !existing.alreadyAssigned) {
      existing.alreadyAssigned = true;
    }
  }

  return Array.from(byDate.values());
}

export function getSongsToRehearse(params: {
  upcomingAssignments: MemberAssignmentSummary[];
  setlists: Setlist[];
  songs: Song[];
  personalKeys: Record<string, string>;
  personalCapos: Record<string, number>;
  filterSetlistId?: string | null;
}): SongToRehearseItem[] {
  const {
    upcomingAssignments,
    setlists,
    songs,
    personalKeys,
    personalCapos,
    filterSetlistId
  } = params;

  const songById = new Map(songs.map((s) => [s.id, s]));
  const setlistById = new Map(setlists.map((s) => [s.id, s]));
  const itemsByKey = new Map<string, SongToRehearseItem>();

  for (const summary of upcomingAssignments) {
    const targetSetlist =
      summary.setlist ||
      (summary.assignment.setlistId ? setlistById.get(summary.assignment.setlistId) || null : null);
    if (!targetSetlist) continue;
    if (filterSetlistId && targetSetlist.id !== filterSetlistId) continue;

    for (const songId of targetSetlist.songIds || []) {
      const song = songById.get(songId);
      if (!song) continue;

      const override = targetSetlist.songOverrides?.[songId];
      const setlistKey = (override?.key || song.key || '').trim() || '—';
      const setlistStorageKey = getPersonalSongStorageKey(song.id, targetSetlist.id);
      const songStorageKey = getPersonalSongStorageKey(song.id);
      const personalKey =
        personalKeys[setlistStorageKey] || personalKeys[songStorageKey] || null;
      const personalCapo =
        personalCapos[setlistStorageKey] ?? personalCapos[songStorageKey] ?? 0;
      const setlistCapo = override?.capo ?? song.capo ?? 0;

      const dedupeKey = `${song.id}:${targetSetlist.id}`;
      if (itemsByKey.has(dedupeKey)) continue;

      itemsByKey.set(dedupeKey, {
        song,
        setlistId: targetSetlist.id,
        setlistName: targetSetlist.name,
        setlistDate: summary.assignment.date,
        assignmentId: summary.assignment.id,
        setlistKey,
        personalKey,
        effectiveKey: personalKey || setlistKey,
        personalCapo,
        setlistCapo,
        effectiveCapo: personalCapo > 0 ? personalCapo : setlistCapo,
        bpm: override?.bpm ?? override?.tempo ?? song.bpm ?? song.tempo ?? null,
        leadName: override?.leadName || null,
        hasMedia: Boolean(song.audioUrl || song.youtubeUrl || song.spotifyUrl || override?.spotifyUrl),
        notes: override?.notes || song.notes,
        allSetlistNames: [targetSetlist.name]
      });
    }
  }

  return Array.from(itemsByKey.values());
}

function parseTimestampMs(raw: any, fallbackDate?: string): number {
  if (!raw) {
    if (fallbackDate && isValidIsoDate(fallbackDate)) {
      return new Date(`${fallbackDate}T09:00:00`).getTime();
    }
    return 0;
  }
  if (typeof raw === 'number') return raw;
  if (typeof raw?.toMillis === 'function') return raw.toMillis();
  if (typeof raw?.seconds === 'number') return raw.seconds * 1000;
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export function buildMemberNotifications(params: {
  uid: string;
  todayIso?: string;
  nowMs?: number;
  assignments: PlanningAssignment[];
  availabilities: PlanningAvailability[];
  availabilityRequests: AvailabilityRequest[];
  teams: PlanningTeam[];
  setlists: Setlist[];
  songs: Song[];
  changelogEntries: ChangelogEntry[];
  readIds: string[];
  preferences?: MemberNotificationPreferences;
  assignmentChanges?: AssignmentChangeNotice[];
  roadmapItems?: RoadmapItem[];
}): MemberNotificationItem[] {
  const {
    uid,
    todayIso = getTodayIsoDate(),
    nowMs = Date.now(),
    assignments,
    availabilities,
    availabilityRequests,
    teams,
    setlists,
    songs,
    changelogEntries,
    readIds,
    preferences = DEFAULT_NOTIFICATION_PREFERENCES,
    assignmentChanges = [],
    roadmapItems = []
  } = params;

  if (!uid) return [];
  const cats = preferences.categories || DEFAULT_NOTIFICATION_PREFERENCES.categories;
  const readSet = new Set(readIds);
  const items: MemberNotificationItem[] = [];
  const answeredDates = new Set(
    availabilities.filter((a) => a.uid === uid && isValidIsoDate(a.date)).map((a) => a.date)
  );
  const songById = new Map(songs.map((s) => [s.id, s]));
  const setlistById = new Map(setlists.map((s) => [s.id, s]));
  const leadDays = preferences.eventLeadDays;
  const leadHours = preferences.eventLeadHours;
  const availReminderDays = preferences.availabilityReminderDays;
  const eventWindowIso = leadDays > 0 ? shiftIsoDate(todayIso, leadDays) : '';
  const availWindowIso = availReminderDays > 0 ? shiftIsoDate(todayIso, availReminderDays) : '';
  const recentThresholdMs = nowMs - 7 * 24 * 60 * 60 * 1000;

  // 1. Targeted availability requests with unanswered dates + deadline reminders
  if (cats.availability) {
    for (const req of availabilityRequests) {
      if (!isMemberTargetedByAvailabilityRequest(req, uid, teams)) continue;
      const futureDates = (req.dates || []).filter((d) => isValidIsoDate(d) && d >= todayIso).sort();
      const pendingDates = futureDates.filter((d) => !answeredDates.has(d));
      if (pendingDates.length === 0) continue;

      const targetRefDate = req.dueDate && isValidIsoDate(req.dueDate) ? req.dueDate : pendingDates[0];
      const isUrgentReminder = Boolean(availWindowIso && targetRefDate <= availWindowIso);
      const id = isUrgentReminder
        ? `avail-rem:${req.id}:${targetRefDate}:${availReminderDays}`
        : `avail-req:${req.id}`;

      items.push({
        id,
        category: 'availability',
        title: isUrgentReminder
          ? `Rappel disponibilités : ${req.title}`
          : `Demande de disponibilités : ${req.title}`,
        description: `${pendingDates.length} date${pendingDates.length > 1 ? 's' : ''} en attente de votre réponse${
          req.dueDate ? ` · Avant le ${formatPlanningDateFr(req.dueDate)}` : ''
        }.`,
        dateLabel: req.dueDate ? formatPlanningDateFr(req.dueDate) : undefined,
        timestampMs: parseTimestampMs(req.updatedAt || req.createdAt, pendingDates[0]) || nowMs,
        unread: !readSet.has(id),
        priority: 'high',
        actionLabel: 'Répondre',
        targetTab: 'dashboard'
      });
    }
  }

  // 2. Upcoming assignments (pending confirmation + J-N and H-N reminders) & key/logistics changes
  for (const a of assignments) {
    if (!isValidIsoDate(a.date) || a.date < todayIso) continue;
    const mySlots = (a.slots || []).filter((s) => s.uid === uid);
    if (mySlots.length === 0) continue;

    const eventKind = normalizePlanningEventType(a.eventType) === 'repetition' ? 'Répétition' : 'Service';
    const pendingSlots = mySlots.filter((s) => s.status === 'assigned');

    if (cats.assignment && pendingSlots.length > 0) {
      const rolesSummary = pendingSlots.map((s) => s.roleLabel).filter(Boolean).join(', ');
      const id = `slot-pending:${a.id}:${pendingSlots.map((s) => s.id).join('-')}`;
      items.push({
        id,
        category: 'assignment',
        title: `Convocation à confirmer · ${a.title}`,
        description: `${formatPlanningDateFr(a.date)}${
          a.callTime ? ` à ${a.callTime}` : ''
        } · Poste : ${rolesSummary || 'Membre'}.`,
        dateLabel: formatPlanningDateFr(a.date),
        timestampMs: parseTimestampMs(a.updatedAt || a.createdAt, a.date) || nowMs,
        unread: !readSet.has(id),
        priority: 'high',
        actionLabel: 'Confirmer',
        targetTab: 'dashboard',
        targetPlanningId: a.id
      });
    }

    // Imminent hour-based reminder (e.g. 2h before callTime/serviceTime)
    const startMs = parseEventStartMs(a.date, a.callTime || a.serviceTime);
    const msUntilStart = startMs !== null ? startMs - nowMs : null;
    const hasHourReminder =
      cats.rehearsal &&
      leadHours > 0 &&
      msUntilStart !== null &&
      msUntilStart > 0 &&
      msUntilStart <= leadHours * 60 * 60 * 1000;

    if (hasHourReminder) {
      const id = `upcoming-hr:${a.id}:${a.date}:${leadHours}`;
      items.push({
        id,
        category: 'rehearsal',
        title: `${eventKind} dans moins de ${formatLeadHoursLabel(leadHours)} · ${a.title}`,
        description: `${formatPlanningDateFr(a.date)}${a.callTime ? ` · Appel ${a.callTime}` : a.serviceTime ? ` · Début ${a.serviceTime}` : ''}${
          a.location ? ` · ${a.location}` : ''
        }.`,
        dateLabel: formatPlanningDateFr(a.date),
        timestampMs: startMs! - leadHours * 60 * 60 * 1000,
        unread: !readSet.has(id),
        priority: 'high',
        actionLabel: a.setlistId ? 'Ouvrir setlist' : 'Voir planning',
        targetTab: a.setlistId ? 'stage' : 'planning',
        targetSetlistId: a.setlistId || undefined,
        targetPlanningId: a.id
      });
    } else if (cats.rehearsal && eventWindowIso && a.date <= eventWindowIso && pendingSlots.length === 0) {
      const id = `upcoming-svc:${a.id}:${a.date}:d${leadDays}`;
      items.push({
        id,
        category: 'rehearsal',
        title: `${eventKind} proche · ${a.title}`,
        description: `Prévu le ${formatPlanningDateFr(a.date)}${a.callTime ? ` à ${a.callTime}` : ''}${
          a.location ? ` · ${a.location}` : ''
        }.`,
        dateLabel: formatPlanningDateFr(a.date),
        timestampMs: parseTimestampMs(a.updatedAt || a.createdAt, a.date) || nowMs,
        unread: !readSet.has(id),
        priority: a.date === todayIso ? 'high' : 'normal',
        actionLabel: a.setlistId ? 'Ouvrir setlist' : 'Voir planning',
        targetTab: a.setlistId ? 'stage' : 'planning',
        targetSetlistId: a.setlistId || undefined,
        targetPlanningId: a.id
      });
    }

    // 3. Recent setlist key changes on upcoming assigned setlists
    if (cats.setlist) {
      const linkedSetlist = a.setlistId ? setlistById.get(a.setlistId) : null;
      if (linkedSetlist?.songOverrides) {
        for (const [songId, override] of Object.entries(linkedSetlist.songOverrides)) {
          if (!override?.key || !override.keyUpdatedAt) continue;
          if (override.keyUpdatedByUid === uid) continue;
          const song = songById.get(songId);
          if (!song) continue;
          const id = `setlist-key:${linkedSetlist.id}:${songId}:${override.keyUpdatedAt}`;
          items.push({
            id,
            category: 'setlist',
            title: `Tonalité ajustée · ${song.title}`,
            description: `${linkedSetlist.name} : tonalité définie sur ${override.key}${
              override.keyUpdatedByName ? ` par ${override.keyUpdatedByName}` : ''
            }.`,
            dateLabel: formatPlanningDateFr(a.date),
            timestampMs: override.keyUpdatedAt,
            unread: !readSet.has(id),
            priority: 'normal',
            actionLabel: 'Voir le chant',
            targetTab: 'stage',
            targetSetlistId: linkedSetlist.id,
            targetSongId: song.id
          });
        }
      }
    }
  }

  // 4. Detected schedule/location/setlist changes on assigned upcoming events
  if (cats.setlist && assignmentChanges.length > 0) {
    for (const ch of assignmentChanges) {
      if (!ch.date || ch.date < todayIso) continue;
      items.push({
        id: ch.id,
        category: 'setlist',
        title: `Modification planning · ${ch.title}`,
        description: `${formatPlanningDateFr(ch.date)} : ${ch.summary}.`,
        dateLabel: formatPlanningDateFr(ch.date),
        timestampMs: ch.timestampMs,
        unread: !readSet.has(ch.id),
        priority: 'high',
        actionLabel: 'Voir planning',
        targetTab: 'planning',
        targetPlanningId: ch.assignmentId,
        targetSetlistId: ch.setlistId
      });
    }
  }

  // 5. Newly added songs in the active library (last 7 days, max 3)
  if (cats.songs && songs.length > 0) {
    const recentSongs = songs
      .map((s) => ({ song: s, ts: parseTimestampMs((s as any).createdAt) }))
      .filter((x) => x.ts >= recentThresholdMs)
      .sort((a, b) => b.ts - a.ts)
      .slice(0, 3);

    for (const { song, ts } of recentSongs) {
      const id = `new-song:${song.id}`;
      items.push({
        id,
        category: 'songs',
        title: `Nouveau chant · ${song.title}`,
        description: song.artist ? `Ajouté au répertoire · ${song.artist}` : 'Ajouté au répertoire de la bibliothèque.',
        timestampMs: ts,
        unread: !readSet.has(id),
        priority: 'normal',
        actionLabel: 'Ouvrir',
        targetTab: 'repertoire',
        targetSongId: song.id
      });
    }
  }

  // 6. Recent roadmap comments (last 7 days, max 3)
  if (cats.roadmap && roadmapItems.length > 0) {
    const commented = roadmapItems
      .filter((item) => item.commentsCount > 0 && item.lastCommentId)
      .map((item) => ({ item, ts: parseTimestampMs(item.updatedAt || item.createdAt) }))
      .filter((x) => x.ts >= recentThresholdMs)
      .sort((a, b) => b.ts - a.ts)
      .slice(0, 3);

    for (const { item, ts } of commented) {
      const id = `roadmap-comment:${item.id}:${item.lastCommentId}`;
      items.push({
        id,
        category: 'roadmap',
        title: `Commentaire feuille de route · ${item.title}`,
        description: `${item.commentsCount} commentaire${item.commentsCount > 1 ? 's' : ''} sur cette carte.`,
        timestampMs: ts,
        unread: !readSet.has(id),
        priority: 'normal',
        actionLabel: 'Voir la carte',
        targetTab: 'roadmap',
        targetRoadmapItemId: item.id
      });
    }
  }

  // 7. Latest changelog entry
  if (cats.changelog && changelogEntries.length > 0) {
    const latest = [...changelogEntries].sort((a, b) =>
      (b.releaseDate || '').localeCompare(a.releaseDate || '')
    )[0];
    if (latest) {
      const id = `changelog:${latest.id}:${latest.version}`;
      items.push({
        id,
        category: 'changelog',
        title: `Nouveauté ${latest.version} · ${latest.title}`,
        description: latest.summary || `${latest.features.length} nouveauté(s) publiée(s).`,
        dateLabel: latest.releaseDate,
        timestampMs: parseTimestampMs(latest.updatedAt || latest.releaseDate, latest.releaseDate),
        unread: !readSet.has(id),
        priority: 'normal',
        actionLabel: 'Voir les notes',
        targetTab: 'changelog'
      });
    }
  }

  return items.sort((a, b) => {
    if (a.unread !== b.unread) return a.unread ? -1 : 1;
    if (a.priority !== b.priority) return a.priority === 'high' ? -1 : 1;
    return b.timestampMs - a.timestampMs;
  });
}

export function getPoleLabelFr(pole: PlanningPole): string {
  if (pole === 'musique') return 'Musique';
  if (pole === 'chant') return 'Vocaliste';
  return 'Régie';
}

export type DashboardBlockId =
  | 'services'
  | 'availabilities'
  | 'songs'
  | 'notifications'
  | 'team'
  | 'profile';

export type DashboardBlockWidth = 'sm' | 'md' | 'lg' | 'full';
export type DashboardBlockHeight = 'compact' | 'normal' | 'tall';

export const DASHBOARD_HEIGHT_PX_MAP: Record<DashboardBlockHeight, number> = {
  compact: 280,
  normal: 420,
  tall: 600
};

export interface DashboardBlockConfig {
  id: DashboardBlockId;
  width: DashboardBlockWidth;
  height: DashboardBlockHeight;
}

export const DEFAULT_DASHBOARD_LAYOUT: DashboardBlockConfig[] = [
  { id: 'services', width: 'md', height: 'normal' },
  { id: 'availabilities', width: 'md', height: 'normal' },
  { id: 'songs', width: 'md', height: 'normal' },
  { id: 'notifications', width: 'md', height: 'normal' },
  { id: 'team', width: 'md', height: 'normal' },
  { id: 'profile', width: 'md', height: 'normal' }
];

const VALID_BLOCK_IDS = new Set<DashboardBlockId>(DEFAULT_DASHBOARD_LAYOUT.map((b) => b.id));
const VALID_WIDTHS = new Set<DashboardBlockWidth>(['sm', 'md', 'lg', 'full']);
const VALID_HEIGHTS = new Set<DashboardBlockHeight>(['compact', 'normal', 'tall']);

export function snapDashboardHeightFromPx(heightPx: number): DashboardBlockHeight {
  if (!Number.isFinite(heightPx)) return 'normal';
  if (heightPx <= 350) return 'compact';
  if (heightPx <= 510) return 'normal';
  return 'tall';
}

export function sanitizeDashboardLayout(raw: unknown): DashboardBlockConfig[] {
  const defaultById = new Map(DEFAULT_DASHBOARD_LAYOUT.map((b) => [b.id, b]));
  if (!Array.isArray(raw)) return DEFAULT_DASHBOARD_LAYOUT.map((b) => ({ ...b }));

  const seen = new Set<DashboardBlockId>();
  const result: DashboardBlockConfig[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = obj.id as DashboardBlockId;
    if (!VALID_BLOCK_IDS.has(id) || seen.has(id)) continue;
    seen.add(id);
    const def = defaultById.get(id)!;
    const width = VALID_WIDTHS.has(obj.width as DashboardBlockWidth)
      ? (obj.width as DashboardBlockWidth)
      : def.width;
    const hasLegacyPx =
      typeof obj.customHeightPx === 'number' &&
      Number.isFinite(obj.customHeightPx) &&
      obj.customHeightPx > 0;
    const height = hasLegacyPx
      ? snapDashboardHeightFromPx(obj.customHeightPx as number)
      : VALID_HEIGHTS.has(obj.height as DashboardBlockHeight)
        ? (obj.height as DashboardBlockHeight)
        : def.height;
    result.push({ id, width, height });
  }

  for (const def of DEFAULT_DASHBOARD_LAYOUT) {
    if (!seen.has(def.id)) {
      result.push({ ...def });
    }
  }
  return result;
}

export function reorderDashboardBlocks(
  layout: DashboardBlockConfig[],
  fromId: DashboardBlockId,
  toId: DashboardBlockId
): DashboardBlockConfig[] {
  if (fromId === toId) return layout;
  const fromIdx = layout.findIndex((b) => b.id === fromId);
  const toIdx = layout.findIndex((b) => b.id === toId);
  if (fromIdx === -1 || toIdx === -1) return layout;
  const next = [...layout];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function moveDashboardBlockByDelta(
  layout: DashboardBlockConfig[],
  id: DashboardBlockId,
  delta: -1 | 1
): DashboardBlockConfig[] {
  const idx = layout.findIndex((b) => b.id === id);
  const targetIdx = idx + delta;
  if (idx === -1 || targetIdx < 0 || targetIdx >= layout.length) return layout;
  const next = [...layout];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  return next;
}

export function updateDashboardBlockSize(
  layout: DashboardBlockConfig[],
  id: DashboardBlockId,
  patch: Partial<Pick<DashboardBlockConfig, 'width' | 'height'>>
): DashboardBlockConfig[] {
  return layout.map((b) =>
    b.id === id
      ? {
          ...b,
          ...(patch.width && VALID_WIDTHS.has(patch.width) ? { width: patch.width } : {}),
          ...(patch.height && VALID_HEIGHTS.has(patch.height) ? { height: patch.height } : {})
        }
      : b
  );
}

export function snapDashboardWidthFromRatio(
  widthPx: number,
  containerWidthPx: number
): DashboardBlockWidth {
  if (!Number.isFinite(containerWidthPx) || containerWidthPx <= 0 || !Number.isFinite(widthPx)) {
    return 'md';
  }
  const ratio = widthPx / containerWidthPx;
  if (ratio <= 0.42) return 'sm';
  if (ratio <= 0.58) return 'md';
  if (ratio <= 0.83) return 'lg';
  return 'full';
}

export function getIsoYearMonth(dateStr: string): string {
  return isValidIsoDate(dateStr) ? dateStr.slice(0, 7) : '';
}

export function formatYearMonthFr(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split('-').map(Number);
  const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('fr-FR', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function getDateBadgePartsFr(dateStr: string): {
  day: string;
  monthShort: string;
  weekdayShort: string;
} {
  if (!isValidIsoDate(dateStr)) {
    return { day: '—', monthShort: '', weekdayShort: '' };
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const monthRaw = dt
    .toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' })
    .replace('.', '')
    .toUpperCase();
  const weekdayRaw = dt.toLocaleDateString('fr-FR', { weekday: 'short', timeZone: 'UTC' });
  return {
    day: String(d),
    monthShort: monthRaw.slice(0, 4),
    weekdayShort: weekdayRaw
  };
}

