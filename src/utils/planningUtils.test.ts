import assert from 'node:assert/strict';
import {
  AVAILABILITY_STATUS_META,
  DEFAULT_PLANNING_MUSIQUE_INSTRUMENTS,
  PLANNING_HALF_HOUR_SLOTS,
  PLANNING_POLE_META,
  type DayTimelineTargetLike,
  appendSetlistToDerouleMoments,
  applyPlanningMomentsOrder,
  bindSetlistToLouangeMoments,
  hasPlanningMomentsOrderChanged,
  buildAssignedRolesByUid,
  buildDayTimelineLayout,
  buildGoogleMapsDirectionsUrl,
  buildLinkedRehearsalSyncPatch,
  buildPlanningMomentTypeSlug,
  buildPlanningPoleMetaMap,
  buildPoleRoleSuggestions,
  buildPresetMomentsForEvent,
  buildSongLeadOverridePatch,
  buildTimeSelectOptions,
  computeRecurrenceEndDate,
  computeTotalMomentsDuration,
  countAvailableMembers,
  countAvailableMembersForSkill,
  countSlotsByPole,
  extractPoleSkillOptions,
  filterMembersForChosenSkill,
  filterPlanningMembersAdvanced,
  filterPlanningMembersByQuery,
  filterUpcomingPresenceTargets,
  findLegacyRehearsalsToMigrate,
  findLinkedRehearsalAssignments,
  findSeriesTargetsToAffect,
  formatLinkedRehearsalTitle,
  formatMemberLeadOptionLabel,
  formatWeekRangeLabelFr,
  generateRecurringDates,
  getAssignmentForSetlist,
  getNextAvailabilityStatus,
  getPlanningMomentTypeMeta,
  getWeekDatesForDate,
  groupRehearsalsByDate,
  inferPlanningMomentTypeFromLabel,
  isValidIsoDate,
  makeAvailabilityDocId,
  memberHasSkillMatch,
  normalizePlanningTimeFromEight,
  mergeTeamMembersIntoSlots,
  normalizePlanningEventType,
  normalizePlanningMomentType,
  normalizePreferredPlanningPoles,
  parseTimeToMinutes,
  removeSetlistFromDerouleMoments,
  reorderPlanningMoments,
  resolveAssignmentTeamIds,
  resolveAssignmentTeams,
  resolveDerouleSetlistEntries,
  resolveMembersForTeamScope,
  findPlanningLocationByName,
  resolveLocationRehearsalDefaults,
  resolvePlanningLocationAddress,
  resolvePrimarySetlistFromDeroule,
  resolveSetlistSongLead,
  resolveTeamDefaultLocationPatch,
  sanitizeDerouleSetlistMoments,
  sanitizePlanningEventTypesConfig,
  sanitizePlanningMomentTypesConfig,
  sanitizePlanningMoments,
  sanitizePlanningSlots,
  sanitizePlanningTeamIds,
  sanitizePlanningTeamMembers,
  sanitizePlanningTeamNames,
  shiftIsoDate,
  sortMembersByAvailability,
  sortMembersForPoleSelection,
  togglePreferredPlanningPole
} from './planningUtils';
import {
  PlanningAssignment,
  PlanningAvailability,
  PlanningLocation,
  PlanningTeam,
  PlanningTeamMember,
  UserProfile
} from '../types';

assert.equal(isValidIsoDate('2026-11-29'), true);
assert.equal(isValidIsoDate('2026-11-29T10:00'), false);
assert.equal(isValidIsoDate('invalid'), false);
assert.equal(makeAvailabilityDocId('2026-11-29', 'u1'), '2026-11-29_u1');

const sanitizedMembers = sanitizePlanningTeamMembers([
  { uid: 'u1', displayName: 'Alice', pole: 'musique', roleLabel: 'Piano' },
  { uid: 'u1', displayName: 'Alice', pole: 'musique', roleLabel: 'piano' },
  { uid: 'u2', displayName: 'Bob', pole: 'regie', roleLabel: 'Projection' }
]);
assert.equal(sanitizedMembers.length, 2);

const mergedReplace = mergeTeamMembersIntoSlots(
  [{ id: 's0', uid: 'u9', memberName: 'Old', pole: 'chant', roleLabel: 'Lead', status: 'assigned' }],
  sanitizedMembers as PlanningTeamMember[],
  'replace'
);
assert.equal(mergedReplace.length, 2);

const mergedAppend = mergeTeamMembersIntoSlots(
  [{ id: 's0', uid: 'u1', memberName: 'Alice', pole: 'musique', roleLabel: 'Piano', status: 'assigned' }],
  sanitizedMembers as PlanningTeamMember[],
  'append'
);
assert.equal(mergedAppend.length, 2);
assert.deepEqual(countSlotsByPole(mergedAppend), { musique: 1, chant: 0, regie: 1 });

const cleanSlots = sanitizePlanningSlots([
  { id: '1', uid: null, memberName: '  Guest Tech  ', pole: 'regie', roleLabel: 'Son', status: 'assigned' },
  { id: '2', uid: null, memberName: '   ', pole: 'musique', roleLabel: 'Basse', status: 'assigned' }
]);
assert.equal(cleanSlots.length, 1);
assert.equal(cleanSlots[0].memberName, 'Guest Tech');

const users: UserProfile[] = [
  { uid: 'u3', email: '', displayName: 'Claire', currentGroupId: 'g1', role: 'member', instruments: ['Violoncelle', 'Contrebasse'] },
  { uid: 'u1', email: '', displayName: 'Alice', currentGroupId: 'g1', role: 'member', instruments: ['Guitare électrique'], vocalRoles: ['Chœur'] },
  { uid: 'u2', email: '', displayName: 'Bob', currentGroupId: 'g1', role: 'viewer', instruments: ['Piano / Clavier'] },
  { uid: 'u4', email: '', displayName: 'Aaron', currentGroupId: 'g1', role: 'member', instruments: ['Batterie'], vocalRoles: ['Lead'] }
];
const avails: PlanningAvailability[] = [
  { id: '2026-11-29_u3', groupId: 'g1', date: '2026-11-29', uid: 'u3', displayName: 'Claire', status: 'unavailable' },
  { id: '2026-11-29_u2', groupId: 'g1', date: '2026-11-29', uid: 'u2', displayName: 'Bob', status: 'available' },
  { id: '2026-11-29_u4', groupId: 'g1', date: '2026-11-29', uid: 'u4', displayName: 'Aaron', status: 'maybe' }
];
const sorted = sortMembersByAvailability(users, avails);
assert.deepEqual(sorted.map(x => x.user.uid), ['u2', 'u4', 'u1', 'u3']);

// Default 5 musique instruments check
assert.deepEqual(DEFAULT_PLANNING_MUSIQUE_INSTRUMENTS, [
  'Batterie',
  'Guitare électrique',
  'Guitare acoustique',
  'Basse',
  'Piano'
]);

// Instrument matching: Piano matches "Piano / Clavier", Basse does NOT match "Contrebasse", Guitare électrique does NOT match "Guitare acoustique"
assert.equal(memberHasSkillMatch(users[2], 'musique', 'Piano'), true);
assert.equal(memberHasSkillMatch(users[0], 'musique', 'Basse'), false);
assert.equal(memberHasSkillMatch(users[1], 'musique', 'Guitare acoustique'), false);
assert.equal(memberHasSkillMatch(users[1], 'musique', 'Guitare électrique'), true);

// Available/maybe count excludes absent and unset members
assert.equal(countAvailableMembers(sorted), 2);
assert.equal(countAvailableMembersForSkill({ members: sorted, pole: 'musique', skillLabel: 'Piano' }), 1);
assert.equal(countAvailableMembersForSkill({ members: sorted, pole: 'musique', skillLabel: 'Batterie' }), 1);
assert.equal(countAvailableMembersForSkill({ members: sorted, pole: 'musique', skillLabel: 'Guitare électrique' }), 0);

const sortedAfterMarkingAbsent = sortMembersByAvailability(users, [
  ...avails.filter(a => a.uid !== 'u2'),
  { id: '2026-11-29_u2', groupId: 'g1', date: '2026-11-29', uid: 'u2', displayName: 'Bob', status: 'unavailable' }
]);
assert.equal(countAvailableMembers(sortedAfterMarkingAbsent), 1);
assert.equal(countAvailableMembersForSkill({ members: sortedAfterMarkingAbsent, pole: 'musique', skillLabel: 'Piano' }), 0);

// Instrument-first filtering: default shows only Dispo/Incertain with instrument; showAll reveals everyone
const pianoMatches = filterMembersForChosenSkill({
  members: sorted,
  pole: 'musique',
  skillLabel: 'Piano',
  showAllMembers: false,
  availabilityFilter: 'all',
  query: ''
});
assert.deepEqual(pianoMatches.map(x => x.user.uid), ['u2']);

const allWithPianoPriority = filterMembersForChosenSkill({
  members: sorted,
  pole: 'musique',
  skillLabel: 'Guitare électrique',
  showAllMembers: true,
  availabilityFilter: 'all',
  query: ''
});
assert.equal(allWithPianoPriority.length, 4);

// Priority sorting: available first, then matching pole skills before non-matching members
const poleSortedMusique = sortMembersForPoleSelection(sorted, 'musique');
assert.deepEqual(poleSortedMusique.map(x => x.user.uid), ['u2', 'u4', 'u1', 'u3']);

const poleSortedChant = sortMembersForPoleSelection(sorted, 'chant');
assert.deepEqual(poleSortedChant.map(x => x.user.uid), ['u2', 'u4', 'u1', 'u3']);

// Skill options extraction scoped to pole
assert.deepEqual(extractPoleSkillOptions(sorted, 'musique'), ['Batterie', 'Contrebasse', 'Guitare électrique', 'Piano / Clavier', 'Violoncelle']);
assert.deepEqual(extractPoleSkillOptions(sorted, 'chant'), ['Chœur', 'Lead']);

// Tessitura matching in chant pole without polluting vocalRoles options
const sopranoMember: UserProfile = {
  uid: 'u5',
  email: '',
  displayName: 'Eva',
  currentGroupId: 'g1',
  role: 'member',
  vocalRoles: ['Chœur'],
  vocalProfile: {
    gender: 'female',
    lowestMidi: null,
    lowestNote: null,
    highestMidi: null,
    highestNote: null,
    voiceType: 'Soprano'
  }
};
assert.equal(memberHasSkillMatch(sopranoMember, 'chant', 'Soprano'), true);
assert.equal(memberHasSkillMatch(sopranoMember, 'chant', 'Chœur'), true);
assert.deepEqual(extractPoleSkillOptions([{ user: sopranoMember }], 'chant'), ['Chœur']);

// Combined availability + instrument filter
const filteredCombo = filterPlanningMembersAdvanced({
  members: sorted,
  pole: 'musique',
  availabilityFilter: 'available',
  skillFilter: 'Piano / Clavier',
  query: ''
});
assert.deepEqual(filteredCombo.map(x => x.user.uid), ['u2']);

// Multi-word accent-insensitive search across name, instruments, and availability
const filteredByInstrument = filterPlanningMembersByQuery(sorted, 'guitare electrique');
assert.deepEqual(filteredByInstrument.map(x => x.user.uid), ['u1']);

const filteredByAvailability = filterPlanningMembersByQuery(sorted, 'bob dispo');
assert.deepEqual(filteredByAvailability.map(x => x.user.uid), ['u2']);

assert.equal(AVAILABILITY_STATUS_META.unavailable.shortLabel, 'Absent');
const filteredByAbsent = filterPlanningMembersByQuery(sorted, 'claire absent');
assert.deepEqual(filteredByAbsent.map(x => x.user.uid), ['u3']);

const roleSuggestions = buildPoleRoleSuggestions({
  pole: 'musique',
  selectedMember: users[1],
  suggestedRoles: ['Piano', 'Guitare électrique', 'Basse'],
  query: 'electrique'
});
assert.deepEqual(roleSuggestions, [{ label: 'Guitare électrique', isMemberSkill: true }]);

const assignedMap = buildAssignedRolesByUid([
  { id: 's1', uid: 'u2', memberName: 'Bob', pole: 'musique', roleLabel: 'Piano', status: 'assigned' },
  { id: 's2', uid: 'u2', memberName: 'Bob', pole: 'chant', roleLabel: 'Chœur', status: 'assigned' }
]);
assert.deepEqual(assignedMap.get('u2'), ['Piano', 'Chœur']);

const rehearsalMap = groupRehearsalsByDate([
  { id: 't1', assignment: { id: 't1', groupId: 'g1', date: '2026-12-06', title: 'Culte', slots: [], rehearsalDate: '2026-12-03', rehearsalTime: '19:30' } as PlanningAssignment },
  { id: 't2', assignment: { id: 't2', groupId: 'g1', date: '2026-12-13', title: 'Concert', slots: [], rehearsalDate: 'invalid' } as PlanningAssignment },
  { id: 't3' }
]);
assert.equal(rehearsalMap.get('2026-12-03')?.length, 1);
assert.equal(rehearsalMap.size, 1);

// Event types (Louange / Répétition) & sync helpers
assert.equal(normalizePlanningEventType(undefined), 'louange');
assert.equal(normalizePlanningEventType('louange'), 'louange');
assert.equal(normalizePlanningEventType('repetition'), 'repetition');
assert.equal(formatLinkedRehearsalTitle('Culte Dimanche'), 'Répétition · Culte Dimanche');
assert.equal(formatLinkedRehearsalTitle('Répétition Spéciale'), 'Répétition Spéciale');

const parentSlots = [
  { id: 's1', uid: 'u1', memberName: 'Alice', pole: 'musique' as const, roleLabel: 'Piano', status: 'assigned' as const },
  { id: 's2', uid: 'u2', memberName: 'Bob', pole: 'regie' as const, roleLabel: 'Son', status: 'confirmed' as const }
];
const syncPatch = buildLinkedRehearsalSyncPatch({
  title: 'Culte Matin',
  setlistId: 'set1',
  setlistName: 'Culte Matin',
  teamPresetId: 'team_a',
  teamPresetName: 'Équipe A',
  slots: parentSlots
});
assert.equal(syncPatch.title, 'Répétition · Culte Matin');
assert.equal(syncPatch.setlistId, 'set1');
assert.equal(syncPatch.teamPresetId, 'team_a');
assert.equal(syncPatch.teamPresetName, 'Équipe A');
assert.deepEqual(syncPatch.teamPresetIds, ['team_a']);
assert.deepEqual(syncPatch.teamPresetNames, ['Équipe A']);
assert.equal(syncPatch.slots.length, 2);
assert.notEqual(syncPatch.slots, parentSlots);

const multiTeamSyncPatch = buildLinkedRehearsalSyncPatch({
  title: 'Culte Soir',
  teamPresetIds: ['team_a', 'team_b'],
  teamPresetNames: ['Équipe A', 'Régie B'],
  slots: parentSlots
});
assert.equal(multiTeamSyncPatch.teamPresetId, 'team_a');
assert.equal(multiTeamSyncPatch.teamPresetName, 'Équipe A');
assert.deepEqual(multiTeamSyncPatch.teamPresetIds, ['team_a', 'team_b']);
assert.deepEqual(multiTeamSyncPatch.teamPresetNames, ['Équipe A', 'Régie B']);

const parentLouange: PlanningAssignment = {
  id: 'set1',
  groupId: 'g1',
  date: '2026-12-06',
  title: 'Culte Matin',
  eventType: 'louange',
  setlistId: 'set1',
  setlistName: 'Culte Matin',
  rehearsalDate: '2026-12-03',
  slots: parentSlots
};
const linkedRep1: PlanningAssignment = {
  id: 'rep1',
  groupId: 'g1',
  date: '2026-12-03',
  title: 'Répétition · Culte Matin',
  eventType: 'repetition',
  parentAssignmentId: 'set1',
  setlistId: 'set1',
  setlistName: 'Culte Matin',
  slots: parentSlots
};
const legacyParentPending: PlanningAssignment = {
  id: 'lou2',
  groupId: 'g1',
  date: '2026-12-13',
  title: 'Veillée',
  eventType: 'louange',
  rehearsalDate: '2026-12-10',
  slots: []
};

assert.deepEqual(
  findLinkedRehearsalAssignments([parentLouange, linkedRep1, legacyParentPending], ['set1']).map(a => a.id),
  ['rep1']
);
assert.deepEqual(
  findLegacyRehearsalsToMigrate([parentLouange, linkedRep1, legacyParentPending]).map(a => a.id),
  ['lou2']
);
assert.equal(getAssignmentForSetlist([linkedRep1, parentLouange], 'set1')?.id, 'set1');

const dedupedRehearsalMap = groupRehearsalsByDate([
  { id: 'set1', eventType: 'louange', assignment: parentLouange },
  { id: 'rep1', eventType: 'repetition', parentAssignmentId: 'set1', assignment: linkedRep1 }
]);
assert.equal(dedupedRehearsalMap.size, 0);

// 30-min time selector slots starting at 08:00 (00:00–07:30 at end) & pre-08:00 normalization
assert.equal(PLANNING_HALF_HOUR_SLOTS.length, 48);
assert.equal(PLANNING_HALF_HOUR_SLOTS[0], '08:00');
assert.equal(PLANNING_HALF_HOUR_SLOTS[1], '08:30');
assert.equal(PLANNING_HALF_HOUR_SLOTS[31], '23:30');
assert.equal(PLANNING_HALF_HOUR_SLOTS[32], '00:00');
assert.equal(PLANNING_HALF_HOUR_SLOTS[47], '07:30');

assert.equal(buildTimeSelectOptions('08:30').length, 48);
assert.equal(buildTimeSelectOptions('').length, 48);
const legacyTimeOptions = buildTimeSelectOptions('19:45');
assert.equal(legacyTimeOptions.length, 49);
const idx1930 = legacyTimeOptions.indexOf('19:30');
assert.equal(legacyTimeOptions[idx1930 + 1], '19:45');
assert.equal(legacyTimeOptions[idx1930 + 2], '20:00');

const nightCustomOptions = buildTimeSelectOptions('02:15');
assert.equal(nightCustomOptions.length, 49);
const idx0200 = nightCustomOptions.indexOf('02:00');
assert.equal(nightCustomOptions[idx0200 + 1], '02:15');
assert.equal(nightCustomOptions[idx0200 + 2], '02:30');
assert.ok(idx0200 > nightCustomOptions.indexOf('23:30'));

assert.equal(normalizePlanningTimeFromEight(''), '');
assert.equal(normalizePlanningTimeFromEight(null), '');
assert.equal(normalizePlanningTimeFromEight('00:00'), '08:00');
assert.equal(normalizePlanningTimeFromEight('07:30'), '08:00');
assert.equal(normalizePlanningTimeFromEight('07:59'), '08:00');
assert.equal(normalizePlanningTimeFromEight('08:00'), '08:00');
assert.equal(normalizePlanningTimeFromEight('19:30'), '19:30');

// Google Maps directions URL builder
assert.equal(buildGoogleMapsDirectionsUrl(''), null);
assert.equal(buildGoogleMapsDirectionsUrl('   '), null);
assert.equal(
  buildGoogleMapsDirectionsUrl('12 Rue de la Paix, 75002 Paris'),
  'https://www.google.com/maps/dir/?api=1&destination=12%20Rue%20de%20la%20Paix%2C%2075002%20Paris'
);

// Library location address resolution
const sampleLibraryLocations: PlanningLocation[] = [
  { id: 'loc1', groupId: 'g1', name: 'Grande Salle', address: '10 Avenue Jean Jaurès, Lyon' },
  { id: 'loc2', groupId: 'g1', name: 'Salle Annexe' }
];
assert.equal(
  resolvePlanningLocationAddress('Grande Salle', 'Adresse ponctuelle', sampleLibraryLocations),
  'Adresse ponctuelle'
);
assert.equal(
  resolvePlanningLocationAddress('grande salle', null, sampleLibraryLocations),
  '10 Avenue Jean Jaurès, Lyon'
);
assert.equal(
  resolvePlanningLocationAddress('Salle Annexe', null, sampleLibraryLocations),
  null
);
assert.equal(
  resolvePlanningLocationAddress('Inconnue', '', sampleLibraryLocations),
  null
);

// Team-scoped member filtering + toggle to all teams
const teamAlpha: PlanningTeam = {
  id: 'team_a',
  groupId: 'g1',
  name: 'Équipe Alpha',
  members: [
    { uid: 'u2', displayName: 'Bob', pole: 'musique', roleLabel: 'Piano' },
    { uid: 'u4', displayName: 'Aaron', pole: 'musique', roleLabel: 'Batterie' }
  ]
};
const scopedOnlyTeam = resolveMembersForTeamScope(sorted, teamAlpha, false);
assert.deepEqual(scopedOnlyTeam.map(x => x.user.uid), ['u2', 'u4']);
assert.equal(countAvailableMembersForSkill({ members: scopedOnlyTeam, pole: 'musique', skillLabel: 'Piano' }), 1);
assert.equal(countAvailableMembersForSkill({ members: scopedOnlyTeam, pole: 'musique', skillLabel: 'Guitare électrique' }), 0);

const scopedAllTeams = resolveMembersForTeamScope(sorted, teamAlpha, true);
assert.equal(scopedAllTeams.length, 4);

const scopedNoAssignedTeam = resolveMembersForTeamScope(sorted, null, false);
assert.equal(scopedNoAssignedTeam.length, 4);

const teamBeta: PlanningTeam = {
  id: 'team_b',
  groupId: 'g1',
  name: 'Équipe Beta',
  members: [
    { uid: 'u1', displayName: 'Alice', pole: 'chant', roleLabel: 'Chant' },
    { uid: 'u2', displayName: 'Bob', pole: 'regie', roleLabel: 'Son' }
  ]
};
const scopedMultiTeams = resolveMembersForTeamScope(sorted, [teamAlpha, teamBeta], false);
assert.deepEqual(scopedMultiTeams.map(x => x.user.uid), ['u2', 'u4', 'u1']);

assert.deepEqual(sanitizePlanningTeamIds([' team_a ', 'team_a', '', 'team_b']), ['team_a', 'team_b']);
assert.deepEqual(sanitizePlanningTeamNames([' Équipe A ', 'équipe a', 'Régie']), ['Équipe A', 'Régie']);
assert.deepEqual(resolveAssignmentTeamIds({ teamPresetId: 'team_a', teamPresetIds: null }), ['team_a']);
assert.deepEqual(resolveAssignmentTeamIds({ teamPresetId: 'team_a', teamPresetIds: ['team_b', 'team_a'] }), ['team_b', 'team_a']);
const resolvedMulti = resolveAssignmentTeams(
  {
    teamPresetId: 'team_a',
    teamPresetName: 'Ancien nom',
    teamPresetIds: ['team_a', 'team_missing'],
    teamPresetNames: ['Ancien nom', 'Équipe Archivée']
  },
  [teamAlpha, teamBeta]
);
assert.deepEqual(resolvedMulti.ids, ['team_a', 'team_missing']);
assert.deepEqual(resolvedMulti.teams.map(t => t.id), ['team_a']);
assert.deepEqual(resolvedMulti.names, ['Équipe Alpha', 'Équipe Archivée']);
assert.equal(resolvedMulti.label, 'Équipe Alpha · Équipe Archivée');

assert.deepEqual(normalizePreferredPlanningPoles(['regie', 'musique', 'regie', 'invalid']), ['musique', 'regie']);
assert.deepEqual(togglePreferredPlanningPole(['regie'], 'musique'), ['musique', 'regie']);
assert.deepEqual(togglePreferredPlanningPole(['musique', 'regie'], 'regie'), ['musique']);

// Team default location resolution (only fills when empty, resolves address from library)
const teamWithVenue: PlanningTeam = {
  id: 'team_venue',
  groupId: 'g1',
  name: 'Équipe Matin',
  defaultLocation: 'Grande Salle',
  members: []
};
const teamWithCustomVenue: PlanningTeam = {
  id: 'team_custom',
  groupId: 'g1',
  name: 'Équipe Soir',
  defaultLocation: 'Salle Annexe',
  defaultLocationAddress: '5 Rue Voltaire, Lyon',
  members: []
};
const appliedEmpty = resolveTeamDefaultLocationPatch('', '', teamWithVenue, sampleLibraryLocations);
assert.deepEqual(appliedEmpty, {
  location: 'Grande Salle',
  locationAddress: '10 Avenue Jean Jaurès, Lyon',
  applied: true
});

const appliedCustom = resolveTeamDefaultLocationPatch(null, null, teamWithCustomVenue, sampleLibraryLocations);
assert.deepEqual(appliedCustom, {
  location: 'Salle Annexe',
  locationAddress: '5 Rue Voltaire, Lyon',
  applied: true
});

const preservedExisting = resolveTeamDefaultLocationPatch('Autre Lieu', '', teamWithVenue, sampleLibraryLocations);
assert.deepEqual(preservedExisting, {
  location: 'Autre Lieu',
  locationAddress: '',
  applied: false
});

const emptyTeam = resolveTeamDefaultLocationPatch('', '', teamAlpha, sampleLibraryLocations);
assert.deepEqual(emptyTeam, {
  location: '',
  locationAddress: '',
  applied: false
});

// Location rehearsal defaults resolution
const locationsWithDefaults: PlanningLocation[] = [
  {
    id: 'loc_main',
    groupId: 'g1',
    name: 'Grande Salle',
    address: '10 Avenue Jean Jaurès, Lyon',
    defaultCallTime: '08:30',
    defaultServiceTime: '10:00',
    defaultRehearsalLocation: 'Salle Annexe',
    defaultRehearsalTime: '19:30'
  },
  {
    id: 'loc_annex',
    groupId: 'g1',
    name: 'Salle Annexe',
    address: '5 Rue Voltaire, Lyon',
    defaultRehearsalTime: '20:00'
  }
];
assert.equal(findPlanningLocationByName('grande salle', locationsWithDefaults)?.defaultCallTime, '08:30');
assert.deepEqual(
  resolveLocationRehearsalDefaults('Grande Salle', null, locationsWithDefaults),
  {
    location: 'Salle Annexe',
    locationAddress: '5 Rue Voltaire, Lyon',
    time: '19:30'
  }
);
assert.deepEqual(
  resolveLocationRehearsalDefaults('Salle Annexe', null, locationsWithDefaults),
  {
    location: 'Salle Annexe',
    locationAddress: '5 Rue Voltaire, Lyon',
    time: '20:00'
  }
);
assert.deepEqual(
  resolveLocationRehearsalDefaults('Lieu Ponctuel', '1 Rue Test', locationsWithDefaults),
  {
    location: 'Lieu Ponctuel',
    locationAddress: '1 Rue Test',
    time: ''
  }
);

// Recurrence date generation & series scoping
assert.equal(computeRecurrenceEndDate('2026-12-06', '1m'), '2027-01-06');
assert.equal(computeRecurrenceEndDate('2026-01-31', '1m'), '2026-02-28');
assert.equal(computeRecurrenceEndDate('2026-12-06', 'custom', '2027-02-14'), '2027-02-14');

assert.deepEqual(
  generateRecurringDates('2026-12-06', 'weekly', '2026-12-27', { includeStart: true }),
  ['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27']
);
assert.deepEqual(
  generateRecurringDates('2026-12-06', 'biweekly', '2027-01-05', { includeStart: false }),
  ['2026-12-20', '2027-01-03']
);
assert.deepEqual(
  generateRecurringDates('2026-01-31', 'monthly', '2026-04-30', { includeStart: true }),
  ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']
);
assert.equal(
  generateRecurringDates('2026-01-01', 'weekly', '2029-01-01', { includeStart: true }).length,
  52
);

const seriesTargets = [
  { id: 'a1', date: '2026-12-06', eventType: 'louange', assignment: { recurrenceId: 'rec_1' } },
  { id: 'a2', date: '2026-12-13', eventType: 'louange', assignment: { recurrenceId: 'rec_1' } },
  { id: 'a3', date: '2026-12-20', eventType: 'louange', assignment: { recurrenceId: 'rec_1' } },
  { id: 'r1', date: '2026-12-13', eventType: 'repetition', assignment: { recurrenceId: 'rec_1' } },
  { id: 'b1', date: '2026-12-13', eventType: 'louange', assignment: { recurrenceId: 'rec_other' } }
];
assert.deepEqual(
  findSeriesTargetsToAffect(seriesTargets, seriesTargets[1], 'this_only').map(t => t.id),
  ['a2']
);
assert.deepEqual(
  findSeriesTargetsToAffect(seriesTargets, seriesTargets[1], 'this_and_following').map(t => t.id),
  ['a2', 'a3']
);
assert.deepEqual(
  findSeriesTargetsToAffect(seriesTargets, seriesTargets[1], 'all_series').map(t => t.id),
  ['a1', 'a2', 'a3']
);

// Setlist Direction & per-song Lead resolution
assert.deepEqual(
  resolveSetlistSongLead(
    {
      directorUid: 'u1',
      directorName: 'Sarah M.',
      songOverrides: {
        s1: { key: 'G' },
        s2: { leadUid: 'u2', leadName: 'Lucas P.' },
        s3: { leadUid: null, leadName: null }
      }
    },
    's1'
  ),
  { uid: 'u1', name: 'Sarah M.', isInherited: true }
);
assert.deepEqual(
  resolveSetlistSongLead(
    {
      directorUid: 'u1',
      directorName: 'Sarah M.',
      songOverrides: {
        s2: { leadUid: 'u2', leadName: 'Lucas P.' }
      }
    },
    's2'
  ),
  { uid: 'u2', name: 'Lucas P.', isInherited: false }
);
assert.deepEqual(
  resolveSetlistSongLead(
    {
      directorUid: 'u1',
      directorName: 'Sarah M.',
      songOverrides: {
        s3: { leadUid: null, leadName: null }
      }
    },
    's3'
  ),
  { uid: 'u1', name: 'Sarah M.', isInherited: true }
);
assert.deepEqual(
  resolveSetlistSongLead({ directorUid: null, directorName: null }, 's1'),
  { uid: null, name: null, isInherited: true }
);
assert.deepEqual(
  resolveSetlistSongLead(
    {
      directorUid: 'u1',
      directorName: 'Karlo RIVERA',
      songOverrides: {
        s1: { leadUid: 'u1', leadName: 'Karlo RIVERA' }
      }
    },
    's1'
  ),
  { uid: 'u1', name: 'Karlo RIVERA', isInherited: true }
);
assert.deepEqual(
  resolveSetlistSongLead(
    {
      directorUid: null,
      directorName: 'Karlo RIVERA',
      songOverrides: {
        s1: { leadUid: null, leadName: 'karlo rivera' }
      }
    },
    's1'
  ),
  { uid: null, name: 'karlo rivera', isInherited: true }
);
assert.equal(
  formatMemberLeadOptionLabel({ displayName: 'Sarah Martin', email: 's@test.com' }, { status: 'available' }),
  'Martin SARAH (Disponible)'
);
assert.equal(
  formatMemberLeadOptionLabel({ displayName: 'Lucas Petit', email: 'l@test.com' }, { status: 'maybe' }),
  'Petit LUCAS (À confirmer)'
);
assert.equal(
  formatMemberLeadOptionLabel({ displayName: 'Marc Dupont', email: 'm@test.com' }, { status: 'unavailable' }),
  'Dupont MARC (Absent)'
);

assert.deepEqual(
  buildSongLeadOverridePatch(
    { directorUid: 'u1', directorName: 'Martin SARAH' },
    { uid: 'u1', name: 'Martin SARAH' }
  ),
  { leadUid: null, leadName: null }
);
assert.deepEqual(
  buildSongLeadOverridePatch(
    { directorUid: 'u1', directorName: 'Martin SARAH' },
    { uid: 'u2', name: 'Petit LUCAS' }
  ),
  { leadUid: 'u2', leadName: 'Petit LUCAS' }
);
assert.deepEqual(
  buildSongLeadOverridePatch(
    { directorUid: null, directorName: null },
    { uid: 'u2', name: 'Petit LUCAS' }
  ),
  { leadUid: 'u2', leadName: 'Petit LUCAS' }
);
assert.deepEqual(
  buildSongLeadOverridePatch(
    { directorUid: null, directorName: null },
    { uid: null, name: null }
  ),
  { leadUid: null, leadName: null }
);

const upcomingSampleTargets = [
  { id: 'past-assigned', date: '2026-12-01', hasValidDate: true, slots: [{ id: 's1', uid: 'u1', memberName: 'Alice', pole: 'musique' as const, roleLabel: 'Piano', status: 'assigned' as const }] },
  { id: 'undated', date: '', hasValidDate: false, slots: [{ id: 's2', uid: 'u1', memberName: 'Alice', pole: 'musique' as const, roleLabel: 'Piano', status: 'assigned' as const }] },
  { id: 'today-assigned', date: '2026-12-03', hasValidDate: true, slots: [{ id: 's3', uid: 'u1', memberName: 'Alice', pole: 'musique' as const, roleLabel: 'Piano', status: 'assigned' as const }] },
  { id: 'future-avail-only', date: '2026-12-06', hasValidDate: true, slots: [] },
  { id: 'future-maybe', date: '2026-12-10', hasValidDate: true, slots: [] },
  { id: 'future-unavail', date: '2026-12-13', hasValidDate: true, slots: [] },
  { id: 'future-no-reply', date: '2026-12-17', hasValidDate: true, slots: [] },
  { id: 'future-both', date: '2026-12-20', hasValidDate: true, slots: [{ id: 's4', uid: 'u1', memberName: 'Alice', pole: 'chant' as const, roleLabel: 'Lead', status: 'assigned' as const }] }
];
const upcomingAvailMap = new Map<string, Pick<PlanningAvailability, 'status'>>([
  ['2026-12-06', { status: 'available' }],
  ['2026-12-10', { status: 'maybe' }],
  ['2026-12-13', { status: 'unavailable' }],
  ['2026-12-20', { status: 'available' }]
]);

assert.deepEqual(
  filterUpcomingPresenceTargets(upcomingSampleTargets, {
    uid: 'u1',
    todayIso: '2026-12-03',
    availabilityByDate: upcomingAvailMap
  }).map(x => x.target.id),
  ['today-assigned', 'future-avail-only', 'future-both']
);
assert.deepEqual(
  filterUpcomingPresenceTargets(upcomingSampleTargets, {
    uid: 'u1',
    todayIso: '2026-12-03',
    availabilityByDate: upcomingAvailMap,
    filter: 'assigned'
  }).map(x => x.target.id),
  ['today-assigned', 'future-both']
);
assert.deepEqual(
  filterUpcomingPresenceTargets(upcomingSampleTargets, {
    uid: 'u1',
    todayIso: '2026-12-03',
    availabilityByDate: upcomingAvailMap,
    filter: 'available'
  }).map(x => x.target.id),
  ['future-avail-only']
);
assert.deepEqual(
  filterUpcomingPresenceTargets(upcomingSampleTargets, {
    uid: null,
    todayIso: '2026-12-03',
    availabilityByDate: upcomingAvailMap
  }),
  []
);

// getNextAvailabilityStatus cycle
assert.equal(getNextAvailabilityStatus(undefined), 'available');
assert.equal(getNextAvailabilityStatus(null), 'available');
assert.equal(getNextAvailabilityStatus('available'), 'maybe');
assert.equal(getNextAvailabilityStatus('maybe'), 'unavailable');
assert.equal(getNextAvailabilityStatus('unavailable'), null);
assert.equal(AVAILABILITY_STATUS_META.available.compactCode, 'D');
assert.equal(AVAILABILITY_STATUS_META.maybe.compactCode, '?');
assert.equal(AVAILABILITY_STATUS_META.unavailable.compactCode, 'A');

// shiftIsoDate, getWeekDatesForDate, formatWeekRangeLabelFr
assert.equal(shiftIsoDate('2026-12-04', 7), '2026-12-11');
assert.equal(shiftIsoDate('2026-12-04', -7), '2026-11-27');
assert.equal(shiftIsoDate('2026-12-31', 1), '2027-01-01');
const weekDec4 = getWeekDatesForDate('2026-12-04');
assert.equal(weekDec4.length, 7);
assert.equal(weekDec4[0].dateStr, '2026-11-30');
assert.equal(weekDec4[6].dateStr, '2026-12-06');
assert.equal(weekDec4[5].isWeekend, true);
assert.equal(weekDec4[0].isWeekend, false);
assert.match(formatWeekRangeLabelFr('2026-12-07', '2026-12-13'), /^7 – 13 .*2026$/);
assert.match(formatWeekRangeLabelFr('2026-11-30', '2026-12-06'), /^30 .* – 6 .* 2026$/);
assert.match(formatWeekRangeLabelFr('2026-12-28', '2027-01-03'), /^28 .* 2026 – 3 .* 2027$/);

// parseTimeToMinutes & buildDayTimelineLayout
assert.equal(parseTimeToMinutes('07:00'), 420);
assert.equal(parseTimeToMinutes('23:45'), 1425);
assert.equal(parseTimeToMinutes('24:00'), null);
assert.equal(parseTimeToMinutes(''), null);
const dayLayout = buildDayTimelineLayout<DayTimelineTargetLike>(
  [
    {
      id: 't1',
      title: 'Louange',
      eventType: 'louange' as const,
      slots: [],
      assignment: { callTime: '08:30', serviceTime: '10:00' }
    },
    {
      id: 't2',
      title: 'Réunion',
      eventType: 'louange' as const,
      slots: [],
      assignment: { serviceTime: '10:30' }
    },
    {
      id: 't3',
      title: 'Culte sans heure',
      eventType: 'louange' as const,
      slots: []
    }
  ],
  [
    {
      id: 'r1',
      title: 'Louange',
      slots: [],
      assignment: { rehearsalTime: '19:30' }
    },
    {
      id: 'r2',
      title: 'Autre',
      slots: []
    }
  ]
);
assert.equal(dayLayout.timelessTargets.map(t => t.id).join(','), 't3');
assert.equal(dayLayout.timelessRehearsals.map(t => t.id).join(','), 'r2');
assert.equal(dayLayout.timedEntries.length, 4);
assert.equal(dayLayout.timedEntries[0].kind, 'call');
assert.equal(dayLayout.timedEntries[0].startMin, 510);
assert.equal(dayLayout.timedEntries[1].columnCount, 2);
assert.equal(dayLayout.timedEntries[2].columnCount, 2);
assert.equal(dayLayout.timedEntries[3].kind, 'linked_rehearsal');
assert.equal(dayLayout.timedEntries[3].columnCount, 1);

// Two-level Planning: Event presets & ordered Moments
assert.equal(inferPlanningMomentTypeFromLabel('Sainte Cène'), 'sainte_cene');
assert.equal(inferPlanningMomentTypeFromLabel('Louange & Adoration'), 'louange');
assert.equal(inferPlanningMomentTypeFromLabel('Prédication du dimanche'), 'predication');

const culteMoments = buildPresetMomentsForEvent('Culte', { id: 'st_main', name: 'Culte Matin' });
assert.deepEqual(
  culteMoments.map(m => `${m.order}:${m.label}:${m.momentType}`),
  [
    '0:Accueil:accueil',
    '1:Louange:louange',
    '2:Prédication:predication',
    '3:Sainte Cène:sainte_cene',
    '4:Prière:priere'
  ]
);
assert.equal(culteMoments[1].setlistId, 'st_main');
assert.equal(culteMoments[1].setlistName, 'Culte Matin');
assert.equal(culteMoments[0].setlistId, undefined);
assert.equal(computeTotalMomentsDuration(culteMoments), 85);

const baptemeMoments = buildPresetMomentsForEvent('Baptême');
assert.ok(baptemeMoments.some(m => m.momentType === 'bapteme'));

const retraiteMoments = buildPresetMomentsForEvent('Retraite');
assert.equal(retraiteMoments[0].label, 'Accueil');

const customEventMoments = buildPresetMomentsForEvent('Soirée Jeunesse');
assert.deepEqual(customEventMoments.map(m => m.momentType), ['accueil', 'louange', 'autre', 'priere']);

const reordered = reorderPlanningMoments(culteMoments, 1, 'down');
assert.equal(reordered[1].label, 'Prédication');
assert.equal(reordered[2].label, 'Louange');
assert.deepEqual(reordered.map(m => m.order), [0, 1, 2, 3, 4]);

// Drag-reordered array still carries stale `order` properties until applyPlanningMomentsOrder reindexes
const draggedOrder = [culteMoments[2], culteMoments[0], culteMoments[1], culteMoments[3], culteMoments[4]];
assert.equal(hasPlanningMomentsOrderChanged(culteMoments, culteMoments), false);
assert.equal(hasPlanningMomentsOrderChanged(culteMoments, draggedOrder), true);
const appliedDragOrder = applyPlanningMomentsOrder(draggedOrder);
assert.deepEqual(appliedDragOrder.map(m => `${m.order}:${m.label}`), [
  '0:Prédication',
  '1:Accueil',
  '2:Louange',
  '3:Sainte Cène',
  '4:Prière'
]);

const sanitizedMoments = sanitizePlanningMoments([
  { id: 'm2', order: 5, label: '  Prédication  ', durationMinutes: 35, startTime: '10:40' },
  { id: 'm1', order: 1, label: 'Louange', momentType: 'louange' },
  { id: 'm_empty', order: 2, label: '   ' }
]);
assert.equal(sanitizedMoments.length, 2);
assert.deepEqual(sanitizedMoments.map(m => `${m.order}:${m.label}:${m.momentType}`), [
  '0:Louange:louange',
  '1:Prédication:predication'
]);
assert.equal(sanitizedMoments[1].durationMinutes, 35);

const reboundMoments = bindSetlistToLouangeMoments(
  [
    { id: 'a', order: 0, label: 'Accueil', momentType: 'accueil' },
    { id: 'b', order: 1, label: 'Louange', momentType: 'louange' },
    { id: 'c', order: 2, label: 'Louange 2', momentType: 'louange', setlistId: 'already', setlistName: 'Keep Me' }
  ],
  { id: 'new_st', name: 'Setlist Dimanche' }
);
assert.equal(reboundMoments[0].setlistId, undefined);
assert.equal(reboundMoments[1].setlistId, 'new_st');
assert.equal(reboundMoments[1].setlistName, 'Setlist Dimanche');
assert.equal(reboundMoments[2].setlistId, 'already');

// Event types config sanitization
const sanitizedCfg = sanitizePlanningEventTypesConfig({
  eventTypes: ['Culte', 'culte', 'Soirée']
});
assert.deepEqual(sanitizedCfg.eventTypes, ['Culte', 'Soirée']);

// Moment types config sanitization, slug generation & custom type preservation
const customSlug1 = buildPlanningMomentTypeSlug('Témoignage & Offrande', ['louange', 'accueil']);
assert.equal(customSlug1, 'temoignage_offrande');
const customSlugDup = buildPlanningMomentTypeSlug('Louange', ['louange', 'accueil']);
assert.equal(customSlugDup, 'louange_2');

const sanitizedMomentTypesCfg = sanitizePlanningMomentTypesConfig({
  momentTypes: [
    { value: 'louange', label: 'Louange', color: 'sky' },
    { value: 'custom_temoignage', label: 'Témoignage', color: 'amber' },
    { value: 'custom_temoignage', label: 'Doublon slug', color: 'rose' },
    { value: '', label: 'Temps fort', color: 'invalid_color' }
  ]
});
assert.equal(sanitizedMomentTypesCfg.momentTypes.length, 3);
assert.deepEqual(
  sanitizedMomentTypesCfg.momentTypes.map(t => `${t.value}:${t.label}:${t.color}`),
  [
    'louange:Louange:sky',
    'custom_temoignage:Témoignage:amber',
    'temps_fort:Temps fort:slate'
  ]
);

assert.equal(normalizePlanningMomentType('custom_temoignage', 'Accueil'), 'custom_temoignage');
assert.equal(normalizePlanningMomentType('invalid slug with spaces!', 'Sainte Cène'), 'sainte_cene');

const customMeta = getPlanningMomentTypeMeta('custom_temoignage', sanitizedMomentTypesCfg.momentTypes);
assert.deepEqual(customMeta, { value: 'custom_temoignage', label: 'Témoignage', color: 'amber' });

const fallbackMeta = getPlanningMomentTypeMeta('deleted_custom_type', sanitizedMomentTypesCfg.momentTypes);
assert.deepEqual(fallbackMeta, { value: 'deleted_custom_type', label: 'Deleted custom type', color: 'slate' });

// Setlist-only Déroulé helpers
const derouleCleaned = sanitizeDerouleSetlistMoments([
  { id: 'old1', order: 0, label: 'Accueil', momentType: 'accueil' },
  { id: 'old2', order: 2, label: 'Louange B', momentType: 'louange', setlistId: 'st_b', setlistName: 'Louange B', startTime: '11:00', techNotes: 'ignore' },
  { id: 'old3', order: 1, label: 'Louange A', momentType: 'louange', setlistId: 'st_a', setlistName: 'Louange A', startTime: '10:00' }
]);
assert.equal(derouleCleaned.length, 2);
assert.deepEqual(derouleCleaned.map(d => `${d.order}:${d.setlistId}:${d.startTime}`), [
  '0:st_a:10:00',
  '1:st_b:11:00'
]);

const derouleSetlistMap = new Map([
  ['st_a', { id: 'st_a', groupId: 'g1', name: 'Louange Matin', date: '2026-12-20', songIds: ['s1'] }],
  ['st_b', { id: 'st_b', groupId: 'g1', name: 'Louange Finale', date: '2026-12-20', songIds: ['s2'] }]
]);
const resolvedWithFallback = resolveDerouleSetlistEntries({
  assignment: {
    setlistId: 'st_a',
    setlistName: 'Old Name',
    moments: [{ id: 'old1', order: 0, label: 'Accueil', momentType: 'accueil' }]
  },
  setlistsById: derouleSetlistMap
});
assert.equal(resolvedWithFallback.length, 1);
assert.equal(resolvedWithFallback[0].setlistId, 'st_a');
assert.equal(resolvedWithFallback[0].setlistName, 'Louange Matin');

const appendedDeroule = appendSetlistToDerouleMoments(resolvedWithFallback, { id: 'st_b', name: 'Louange Finale' }, '11:15');
assert.equal(appendedDeroule.length, 2);
assert.deepEqual(resolvePrimarySetlistFromDeroule(appendedDeroule), { setlistId: 'st_a', setlistName: 'Louange Matin' });

const afterRemoveFirst = removeSetlistFromDerouleMoments(appendedDeroule, { setlistId: 'st_a' });
assert.equal(afterRemoveFirst.length, 1);
assert.deepEqual(resolvePrimarySetlistFromDeroule(afterRemoveFirst), { setlistId: 'st_b', setlistName: 'Louange Finale' });

assert.equal(
  getAssignmentForSetlist(
    [{ id: 'st_a', groupId: 'g1', date: '2026-12-20', title: 'Culte', eventType: 'louange', setlistId: 'st_b', slots: [] }],
    'st_a'
  ),
  undefined
);
assert.equal(
  getAssignmentForSetlist(
    [{ id: 'st_a', groupId: 'g1', date: '2026-12-20', title: 'Culte', eventType: 'louange', setlistId: null, slots: [] }],
    'st_a'
  ),
  undefined
);

assert.equal(PLANNING_POLE_META.chant.label, 'Vocaliste');
assert.equal(PLANNING_POLE_META.chant.shortLabel, 'Vocaliste');
assert.equal(PLANNING_POLE_META.regie.label, 'Régie');
assert.equal(PLANNING_POLE_META.regie.shortLabel, 'Régie');

// Régie skills & group override support in planning helpers
const regieMember: UserProfile = {
  uid: 'u_regie',
  email: '',
  displayName: 'Lucas',
  currentGroupId: 'g1',
  role: 'member',
  regieRoles: ['Projection', 'Responsable lumières']
};
assert.equal(memberHasSkillMatch(regieMember, 'regie', 'Projection'), true);
assert.equal(memberHasSkillMatch(regieMember, 'regie', 'Ingénieur du son'), false);
assert.deepEqual(extractPoleSkillOptions([{ user: regieMember }], 'regie'), ['Projection', 'Responsable lumières']);
assert.equal(
  countAvailableMembersForSkill({
    members: [{ user: regieMember, availability: { id: '2026-12-20_u_regie', groupId: 'g1', date: '2026-12-20', uid: 'u_regie', displayName: 'Lucas', status: 'available' } }],
    pole: 'regie',
    skillLabel: 'Projection'
  }),
  1
);
const customGroupPoleMeta = buildPlanningPoleMetaMap(
  { id: 'member_skills', instruments: ['Piano'], vocalRoles: ['Chant Lead'], voiceTypes: ['Soprano'], regieRoles: ['Projection', 'Live'] },
  { regieRoles: ['Régie Vidéo', 'Ingénieur du son'] }
);
assert.deepEqual(customGroupPoleMeta.regie.suggestedRoles, ['Régie Vidéo', 'Ingénieur du son']);

console.log('planningUtils self-check passed');

