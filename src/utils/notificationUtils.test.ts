import assert from 'node:assert/strict';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  diffUpcomingAssignmentChanges,
  parseEventStartMs,
  pickNativeNotificationsToDispatch,
  sanitizeNotificationPreferences,
} from './notificationUtils';
import { buildMemberNotifications } from './dashboardUtils';
import type { PlanningAssignment, RoadmapItem } from '../types';

// 1. Preferences sanitization falls back safely on invalid values
const sanitized = sanitizeNotificationPreferences({
  nativeEnabled: false,
  eventLeadDays: 99,
  eventLeadHours: 0.5,
  availabilityReminderDays: -1,
  categories: { songs: false, changelog: 'yes' },
});
assert.equal(sanitized.nativeEnabled, false);
assert.equal(sanitized.eventLeadDays, DEFAULT_NOTIFICATION_PREFERENCES.eventLeadDays);
assert.equal(sanitized.eventLeadHours, 0.5);
assert.equal(sanitized.availabilityReminderDays, DEFAULT_NOTIFICATION_PREFERENCES.availabilityReminderDays);
assert.equal(sanitized.categories.songs, false);
assert.equal(sanitized.categories.changelog, true);

// 2. Event start parser handles HH:MM, HHhMM, and fallback 09:00
const startA = parseEventStartMs('2026-12-25', '10:30');
const startB = parseEventStartMs('2026-12-25', '10h30');
assert.ok(startA !== null && startA === startB);
assert.equal(parseEventStartMs('bad-date', '10:00'), null);

// 3. Diff upcoming assignment changes detects schedule/location/setlist edits
const baseAssign: PlanningAssignment = {
  id: 'a1',
  groupId: 'g1',
  date: '2026-12-28',
  title: 'Culte du dimanche',
  callTime: '08:30',
  location: 'Salle A',
  setlistId: 's1',
  slots: [{ id: 'sl1', pole: 'musique', roleLabel: 'Guitare', uid: 'u1', memberName: 'Alex', status: 'confirmed' }],
};
const firstPass = diffUpcomingAssignmentChanges({
  assignments: [baseAssign],
  uid: 'u1',
  todayIso: '2026-12-23',
  prevSnapshots: null,
});
assert.equal(firstPass.changes.length, 0);

const editedAssign: PlanningAssignment = {
  ...baseAssign,
  callTime: '08:00',
  location: 'Salle B',
  setlistId: 's2',
};
const secondPass = diffUpcomingAssignmentChanges({
  assignments: [editedAssign],
  uid: 'u1',
  todayIso: '2026-12-23',
  prevSnapshots: firstPass.nextSnapshots,
  nowMs: 1000,
});
assert.equal(secondPass.changes.length, 1);
assert.ok(secondPass.changes[0].summary.includes('horaire modifié'));
assert.ok(secondPass.changes[0].summary.includes('lieu modifié'));
assert.ok(secondPass.changes[0].summary.includes('setlist mise à jour'));

// 4. buildMemberNotifications generates imminent hour reminder, availability reminder, new song, roadmap comment, and assignment change
const imminentMs = parseEventStartMs('2026-12-23', '10:00')!;
const nowMs = imminentMs - 90 * 60 * 1000; // 1h30 before start (<= 2h)
const roadmapItem: RoadmapItem = {
  id: 'r1',
  title: 'Mode sombre amélioré',
  description: 'desc',
  category: 'idea',
  status: 'planned',
  images: [],
  authorId: 'u2',
  authorName: 'Sam',
  likesCount: 2,
  commentsCount: 3,
  lastCommentId: 'c3',
  createdAt: new Date(nowMs - 3600_000).toISOString(),
  updatedAt: new Date(nowMs - 1000).toISOString(),
};
const notifs = buildMemberNotifications({
  uid: 'u1',
  todayIso: '2026-12-23',
  nowMs,
  assignments: [
    { ...baseAssign, id: 'a-now', date: '2026-12-23', callTime: '10:00', title: 'Répétition' },
  ],
  availabilities: [],
  availabilityRequests: [
    {
      id: 'req1',
      groupId: 'g1',
      title: 'Janvier',
      dates: ['2026-12-25'],
      targetScope: 'all',
      dueDate: '2026-12-25',
      createdBy: 'u2',
      createdByName: 'Sam',
    },
  ],
  teams: [],
  setlists: [],
  songs: [
    {
      id: 'song1',
      groupId: 'g1',
      title: 'Nouveau chant',
      artist: 'Auteur',
      key: 'C',
      contentChordPro: '{title: Nouveau chant}',
      createdAt: new Date(nowMs - 60_000).toISOString(),
    } as any,
  ],
  changelogEntries: [],
  readIds: [],
  preferences: DEFAULT_NOTIFICATION_PREFERENCES,
  assignmentChanges: secondPass.changes,
  roadmapItems: [roadmapItem],
});
assert.ok(notifs.some((n) => n.id.startsWith('upcoming-hr:a-now:')));
assert.ok(notifs.some((n) => n.id.startsWith('avail-rem:req1:')));
assert.ok(notifs.some((n) => n.id === 'new-song:song1'));
assert.ok(notifs.some((n) => n.id === 'roadmap-comment:r1:c3'));
assert.ok(notifs.some((n) => n.id === secondPass.changes[0].id));

// 5. Native notification dispatch deduplication & master toggle
const toSend = pickNativeNotificationsToDispatch({
  items: notifs,
  deliveredIds: [notifs[0].id],
  preferences: DEFAULT_NOTIFICATION_PREFERENCES,
  maxBatch: 2,
});
assert.equal(toSend.length, 2);
assert.ok(toSend.every((n) => n.id !== notifs[0].id));
assert.equal(
  pickNativeNotificationsToDispatch({
    items: notifs,
    deliveredIds: [],
    preferences: { ...DEFAULT_NOTIFICATION_PREFERENCES, nativeEnabled: false },
  }).length,
  0
);

console.log('notificationUtils self-check passed');
