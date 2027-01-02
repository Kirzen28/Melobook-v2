import React, { useCallback } from 'react';
import { OperationType, db, deleteDoc, doc, logFirestoreError, serverTimestamp, setDoc, updateDoc } from '../firebase';
import { AvailabilityRequest, AvailabilityRequestScope, Group, NotificationType, PlanningAssignment, PlanningAvailability, PlanningAvailabilityStatus, PlanningLocation, PlanningPole, PlanningSlotStatus, PlanningTeam, Setlist, UserProfile } from '../types';
import { normalizeMemberGroupColor } from '../utils/memberGroupsUtils';
import { formatMemberDisplayName } from '../utils/memberNameUtils';
import { buildLinkedRehearsalSyncPatch, findLinkedRehearsalAssignments, getTodayIsoDate, isValidIsoDate, makeAvailabilityDocId, normalizePlanningEventType, resolveAssignmentTeamIds, sanitizePlanningSlots, sanitizePlanningTeamIds, sanitizePlanningTeamMembers, sanitizePlanningTeamNames } from '../utils/planningUtils';
import { getFirestoreWriteErrorMessage, stripUndefined } from './appContextShared';

interface UsePlanningActionsDeps {
  allUsers: UserProfile[];
  availabilityRequests: AvailabilityRequest[];
  blockIfGuest: () => boolean;
  currentGroup: Group | null;
  currentUser: UserProfile | null;
  planningAssignments: PlanningAssignment[];
  planningAvailabilities: PlanningAvailability[];
  planningLocations: PlanningLocation[];
  planningTeams: PlanningTeam[];
  setActiveTab: (tab: any) => void;
  setAvailabilityRequests: React.Dispatch<React.SetStateAction<AvailabilityRequest[]>>;
  setPlanningAssignments: React.Dispatch<React.SetStateAction<PlanningAssignment[]>>;
  setPlanningAvailabilities: React.Dispatch<React.SetStateAction<PlanningAvailability[]>>;
  setPlanningLocations: React.Dispatch<React.SetStateAction<PlanningLocation[]>>;
  setPlanningTeams: React.Dispatch<React.SetStateAction<PlanningTeam[]>>;
  setSelectedPlanningTargetId: React.Dispatch<React.SetStateAction<string | null>>;
  setlists: Setlist[];
  setlistsRef: React.MutableRefObject<Setlist[]>;
  showNotification: (notification: string | { title?: string; message?: string; type?: NotificationType; duration?: number }, type?: NotificationType, duration?: number) => void;
  updateSetlist: (id: string, setlistData: Partial<Setlist>, options?: { silent?: boolean }) => Promise<void>;
}

export function usePlanningActions({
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
}: UsePlanningActionsDeps) {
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
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.CREATE, `groups/${groupId}/planning_teams/${newId}`);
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
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/planning_teams/${id}`);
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
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.DELETE, `groups/${groupId}/planning_teams/${id}`);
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
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.CREATE, `groups/${groupId}/planning_locations/${newId}`);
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
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/planning_locations/${id}`);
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
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.DELETE, `groups/${groupId}/planning_locations/${id}`);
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
          const msg = getFirestoreWriteErrorMessage(err);
          if (msg) showNotification(msg, 'error', 5500);
          if (err?.code === 'permission-denied') {
            logFirestoreError(err, OperationType.WRITE, `groups/${groupId}/planning_availabilities/${docId}`);
          }
        }
      } else {
        const msg = getFirestoreWriteErrorMessage(e);
        if (msg) showNotification(msg, 'error', 5500);
        if (e?.code === 'permission-denied') {
          logFirestoreError(e, OperationType.WRITE, `groups/${groupId}/planning_availabilities/${docId}`);
        } else {
          console.warn('Saved planning availability locally:', e);
        }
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
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.DELETE, `groups/${groupId}/planning_availabilities/${id}`);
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
        // Clear any member self-response entry that an admin explicitly overrode
        if (existing.slotResponses) {
          const nextResponses: Record<string, Record<string, PlanningSlotStatus>> = {};
          for (const [respUid, respMap] of Object.entries(existing.slotResponses)) {
            if (respMap && typeof respMap === 'object') {
              nextResponses[respUid] = { ...respMap };
            }
          }
          for (const slot of payload.slots || []) {
            if (!slot.uid) continue;
            const prevResp = nextResponses[slot.uid]?.[slot.id];
            if (prevResp !== undefined && prevResp !== slot.status) {
              delete nextResponses[slot.uid][slot.id];
              if (Object.keys(nextResponses[slot.uid]).length === 0) {
                delete nextResponses[slot.uid];
              }
            }
          }
          updateFields.slotResponses = nextResponses;
        }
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
          const msg = getFirestoreWriteErrorMessage(err);
          if (msg) showNotification(msg, 'error', 5500);
          if (err?.code === 'permission-denied') {
            logFirestoreError(err, OperationType.WRITE, `groups/${groupId}/planning_assignments/${resolvedId}`);
          }
        }
      } else {
        const msg = getFirestoreWriteErrorMessage(e);
        if (msg) showNotification(msg, 'error', 5500);
        if (e?.code === 'permission-denied') {
          logFirestoreError(e, OperationType.WRITE, `groups/${groupId}/planning_assignments/${resolvedId}`);
        } else {
          console.warn('Saved planning assignment locally:', e);
        }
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
          const msg = getFirestoreWriteErrorMessage(err);
          if (msg) showNotification(msg, 'error', 5500);
          if (err?.code === 'permission-denied') {
            logFirestoreError(err, OperationType.WRITE, `groups/${groupId}/planning_assignments/${child.id}`);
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
        const msg = getFirestoreWriteErrorMessage(e);
        if (msg) showNotification(msg, 'error', 5500);
        if (e?.code === 'permission-denied') {
          logFirestoreError(e, OperationType.DELETE, `groups/${groupId}/planning_assignments/${delId}`);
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

    await savePlanningAssignment(
      {
        ...targetAssignment,
        id: targetAssignment.id,
        setlistId: targetSetlist.id,
        setlistName: targetSetlist.name
      },
      { silent: true }
    );

    if (!isValidIsoDate(targetSetlist.date) && isValidIsoDate(targetAssignment.date)) {
      await updateSetlist(targetSetlist.id, { date: targetAssignment.date }, { silent: true });
    }

    showNotification(`Setlist « ${targetSetlist.name} » liée à « ${targetAssignment.title} »`, 'success');
    return true;
  }, [blockIfGuest, setlists, planningAssignments, savePlanningAssignment, updateSetlist, showNotification]);

  const unlinkSetlistFromAssignment = useCallback(async (setlistId: string, assignmentId: string): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetAssignment = planningAssignments.find(a => a.id === assignmentId);
    if (!targetAssignment) return false;

    const shouldClear = !targetAssignment.setlistId || targetAssignment.setlistId === setlistId;
    if (shouldClear) {
      await savePlanningAssignment(
        {
          ...targetAssignment,
          id: targetAssignment.id,
          setlistId: null,
          setlistName: null
        },
        { silent: true }
      );
    }

    showNotification('Setlist déliée de l’événement', 'info');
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
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.WRITE, `groups/${groupId}/availability_requests/${reqId}`);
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
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.DELETE, `groups/${groupId}/availability_requests/${id}`);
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
    const nextSlotResponses = {
      ...(target.slotResponses || {}),
      [uid]: {
        ...(target.slotResponses?.[uid] || {}),
        [slotId]: status
      }
    };
    const updatedByName = formatMemberDisplayName(currentUser, 'Membre').slice(0, 120);

    setPlanningAssignments(prev =>
      prev.map(a =>
        a.id === assignmentId
          ? {
              ...a,
              slots: nextSlots,
              slotResponses: nextSlotResponses,
              updatedBy: uid,
              updatedByName,
              updatedAt: new Date().toISOString()
            }
          : a
      )
    );
    showNotification(status === 'confirmed' ? 'Présence confirmée' : status === 'declined' ? 'Indisponibilité signalée' : 'Statut réinitialisé');

    try {
      await updateDoc(doc(db, 'groups', groupId, 'planning_assignments', assignmentId), {
        [`slotResponses.${uid}.${slotId}`]: status,
        updatedBy: uid,
        updatedByName,
        updatedAt: serverTimestamp()
      });
    } catch (e: any) {
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/planning_assignments/${assignmentId}`);
      }
      console.warn('Respond to planning slot notice:', e);
    }
  }, [blockIfGuest, currentUser, currentGroup?.id, planningAssignments, showNotification]);

  return {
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
  };
}
