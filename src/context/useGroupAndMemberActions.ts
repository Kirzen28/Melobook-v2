import React, { useCallback } from 'react';
import { OperationType, arrayUnion, auth, collection, db, deleteDoc, deleteField, doc, getDoc, getDocs, logFirestoreError, serverTimestamp, setDoc, updateDoc } from '../firebase';
import { AccessPermission, CustomPad, Group, MemberGroup, NotificationType, PlanningAssignment, PlanningAvailability, PlanningTeam, Setlist, SetlistHistoryRecord, Song, UserProfile, UserRole, VocalProfile } from '../types';
import { ALL_ACCESSES, accessesToLegacyRole, formatAccessSummary, legacyRoleToAccesses, normalizeAccessList, normalizeJoinableAccessList, resolveMemberAccesses } from '../utils/accessUtils';
import { formatFirstLastDisplayName, formatMemberDisplayName } from '../utils/memberNameUtils';
import { sanitizePhoneInput, validatePhoneInput } from '../utils/memberPhoneUtils';
import { MAX_MEMBER_REGIE_ROLES, sanitizeSkillList } from '../utils/memberSkillsUtils';
import { sanitizePlanningTeamMembers } from '../utils/planningUtils';
import { splitLegacyVocalRolesAndTessitura } from '../utils/vocalRangeUtils';
import { generateInviteCode, getFirestoreWriteErrorMessage, stripUndefined } from './appContextShared';
import { safeStorageRemove, safeStorageSet } from '../utils/safeStorage';
import { updateProfile } from 'firebase/auth';

interface UseGroupAndMemberActionsDeps {
  allGroups: Group[];
  allUsers: UserProfile[];
  blockIfGuest: () => boolean;
  currentGroup: Group | null;
  currentUser: UserProfile | null;
  isLibraryAdminForGroup: (group: Group | null | undefined) => boolean;
  isMemberOfLibrary: (group: Group, user: UserProfile | null) => boolean;
  isSuperAdmin: boolean;
  libraryMemberDocsRef: React.MutableRefObject<any[]>;
  memberGroups: MemberGroup[];
  planningTeams: PlanningTeam[];
  reconcileLibraryMembers: (snapDocs: UserProfile[], group: Group | null, user: UserProfile | null) => UserProfile[];
  setAllGroups: React.Dispatch<React.SetStateAction<Group[]>>;
  setAllUsers: React.Dispatch<React.SetStateAction<UserProfile[]>>;
  setCurrentGroup: React.Dispatch<React.SetStateAction<Group | null>>;
  setCurrentUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  setCustomPads: React.Dispatch<React.SetStateAction<CustomPad[]>>;
  setMemberGroups: React.Dispatch<React.SetStateAction<MemberGroup[]>>;
  setNeedsLibraryOnboarding: React.Dispatch<React.SetStateAction<boolean>>;
  setPendingJoinGroup: React.Dispatch<React.SetStateAction<any>>;
  setPlanningAssignments: React.Dispatch<React.SetStateAction<PlanningAssignment[]>>;
  setPlanningAvailabilities: React.Dispatch<React.SetStateAction<PlanningAvailability[]>>;
  setPlanningTeams: React.Dispatch<React.SetStateAction<PlanningTeam[]>>;
  setSelectedPlanningTargetId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedSetlist: React.Dispatch<React.SetStateAction<Setlist | null>>;
  setSelectedSong: React.Dispatch<React.SetStateAction<Song | null>>;
  setSetlistHistory: React.Dispatch<React.SetStateAction<SetlistHistoryRecord[]>>;
  setSetlists: React.Dispatch<React.SetStateAction<Setlist[]>>;
  setSongs: React.Dispatch<React.SetStateAction<Song[]>>;
  showNotification: (notification: string | { title?: string; message?: string; type?: NotificationType; duration?: number }, type?: NotificationType, duration?: number) => void;
}

export function useGroupAndMemberActions({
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
}: UseGroupAndMemberActionsDeps) {
  const createGroup = useCallback(async (name: string, description = '') => {
    if (blockIfGuest()) return '';
    const authUser = auth.currentUser;
    if (!authUser || !currentUser) {
      showNotification('Vous devez être connecté pour créer un espace', 'error');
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
      safeStorageSet('songbook_current_group_id', newId);
    }
    setCurrentUser(prev => prev ? { ...prev, currentGroupId: newId } : null);

    showNotification({
      title: 'Espace créé',
      message: `L'espace « ${cleanName} » est prêt (Identifiant : ${inviteCode}).`,
      type: 'success',
      duration: 4000
    });

    return newId;
  }, [currentUser, showNotification]);

  const updateGroup = useCallback(async (groupId: string, data: Partial<Pick<Group, 'name' | 'description' | 'inviteCode' | 'googleDriveFolderId' | 'googleDriveFolderUrl' | 'googleDriveFolderName' | 'defaultPlanningView'>>): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!isLibraryAdminForGroup(targetGroup)) {
      showNotification("Seul l'Administrateur de cet espace peut le modifier", 'error');
      return false;
    }

    const cleanedData: Partial<Pick<Group, 'name' | 'description' | 'inviteCode' | 'googleDriveFolderId' | 'googleDriveFolderUrl' | 'googleDriveFolderName' | 'defaultPlanningView'>> = { ...data };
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
    showNotification("Informations de l'espace mises à jour avec succès");
    return true;
  }, [allGroups, isLibraryAdminForGroup, currentGroup?.id, showNotification]);

  const deleteGroup = useCallback(async (
    groupId: string,
    options?: { deleteAssociatedData?: boolean; silent?: boolean }
  ): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!targetGroup || (targetGroup.ownerId !== currentUser?.uid && !isSuperAdmin)) {
      if (!options?.silent) {
        showNotification("Seul le propriétaire créateur ou l'Admin Suprême peut supprimer cet espace", 'error');
      }
      return false;
    }

    const targetName = targetGroup.name || 'cet espace';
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
      if (!options?.silent) {
        showNotification({
          title: 'Erreur de suppression',
          message: `Impossible de supprimer l'espace « ${targetName} ».`,
          type: 'error'
        });
      }
      return false;
    }

    if (typeof window !== 'undefined') {
      safeStorageRemove(`songbook_cached_songs_${groupId}`);
      safeStorageRemove(`songbook_cached_setlists_${groupId}`);
      safeStorageRemove(`songbook_cached_setlist_history_${groupId}`);
      safeStorageRemove(`songbook_cached_custom_pads_${groupId}`);
    }

    setAllGroups(prev => prev.filter(g => g.id !== groupId));

    if (currentGroup?.id === groupId) {
      const remaining = allGroups.filter(g => g.id !== groupId);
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
          safeStorageSet('songbook_current_group_id', nextGroup.id);
        }
        setCurrentUser(prev => prev ? { ...prev, currentGroupId: nextGroup.id } : null);
        setDoc(doc(db, 'users', currentUser.uid), { currentGroupId: nextGroup.id, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
      } else {
        if (typeof window !== 'undefined') {
          safeStorageRemove('songbook_current_group_id');
        }
        setDoc(doc(db, 'users', currentUser.uid), { currentGroupId: null, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
        setCurrentUser(null);
        setNeedsLibraryOnboarding(true);
      }
    }

    if (!options?.silent) {
      showNotification({
        title: 'Espace supprimé',
        message: `L'espace « ${targetName} » et sa base ont été supprimés.`,
        type: 'success'
      });
    }
    return true;
  }, [currentUser?.uid, isSuperAdmin, allGroups, currentGroup?.id, showNotification]);

  const setGroupMembers = useCallback(async (groupId: string, memberUids: string[]): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!isLibraryAdminForGroup(targetGroup)) {
      showNotification("Seul l'Administrateur de cet espace peut modifier les membres", 'error');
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

    showNotification("Membres de l'espace synchronisés avec succès");
    return true;
  }, [allGroups, allUsers, isLibraryAdminForGroup, currentGroup?.id, showNotification]);

  const assignMembersToGroup = useCallback(async (groupId: string, memberUids: string[]): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!targetGroup || !isLibraryAdminForGroup(targetGroup)) {
      showNotification("Seul l'Administrateur de cet espace peut assigner des membres", 'error');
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

    showNotification("Membres assignés avec succès à l'espace");
    return true;
  }, [allGroups, allUsers, isLibraryAdminForGroup, currentGroup?.id, showNotification]);

  const removeMemberFromGroup = useCallback(async (groupId: string, memberUid: string): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const targetGroup = allGroups.find(g => g.id === groupId);
    if (!targetGroup || !isLibraryAdminForGroup(targetGroup)) {
      showNotification("Seul l'Administrateur de cet espace peut retirer des membres", 'error');
      return false;
    }
    if (memberUid === targetGroup.ownerId) {
      showNotification("Impossible de retirer le propriétaire créateur de l'espace", 'warning');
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

    showNotification("Membre retiré de l'espace", 'info');
    return true;
  }, [allGroups, isLibraryAdminForGroup, currentGroup?.id, showNotification]);

  const joinGroup = useCallback(async (inviteCode: string, requestedAccesses?: AccessPermission[]): Promise<boolean> => {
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
        const isAlreadyMember = matchedGroup.ownerId === uid || Boolean(matchedGroup.members?.includes(uid));
        const safeRequestedAccesses = normalizeJoinableAccessList(requestedAccesses);
        const accessesInLib = isAlreadyMember
          ? resolveMemberAccesses(matchedGroup, uid, 'member', safeRequestedAccesses)
          : safeRequestedAccesses;
        const roleInLib: UserRole = accessesToLegacyRole(accessesInLib);

        if (!isAlreadyMember) {
          await updateDoc(doc(db, 'groups', matchedGroup.id), {
            members: arrayUnion(uid),
            [`memberAccesses.${uid}`]: safeRequestedAccesses,
            [`memberRoles.${uid}`]: roleInLib
          });
          matchedGroup = {
            ...matchedGroup,
            members: [...(matchedGroup.members || []), uid],
            memberAccesses: { ...(matchedGroup.memberAccesses || {}), [uid]: safeRequestedAccesses },
            memberRoles: { ...(matchedGroup.memberRoles || {}), [uid]: roleInLib }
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
        setPendingJoinGroup(null);
        setAllGroups(prev => {
          if (prev.find(g => g.id === finalGroup.id)) {
            return prev.map(g => g.id === finalGroup.id ? { ...g, ...finalGroup } : g);
          }
          return [...prev, finalGroup];
        });

        setCurrentGroup(finalGroup);
        if (typeof window !== 'undefined') {
          safeStorageSet('songbook_current_group_id', finalGroup.id);
        }
        setCurrentUser(prev => prev ? { ...prev, currentGroupId: finalGroup.id } : null);

        showNotification({
          title: `Espace « ${finalGroup.name} » actif`,
          message: 'Espace rejoint avec succès.',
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
      showNotification("Vous ne faites pas partie de cet espace", 'error');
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
      safeStorageSet('songbook_current_group_id', groupId);
    }
    if (currentUser) {
      setCurrentUser(prev => prev ? { ...prev, currentGroupId: groupId } : null);
      setDoc(doc(db, 'users', currentUser.uid), {
        currentGroupId: groupId,
        updatedAt: serverTimestamp()
      }, { merge: true }).catch(() => {});
    }
    showNotification({
      title: `Espace « ${g.name} » actif`,
      message: "Base de données de l'espace chargée.",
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
      const msg = getFirestoreWriteErrorMessage(error);
      if (msg) showNotification(msg, 'error', 5500);
      logFirestoreError(error, OperationType.GET, `groups/${groupId}/members`);
      return [];
    }
  }, [isSuperAdmin, allGroups, currentUser, reconcileLibraryMembers, showNotification]);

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
      const msg = getFirestoreWriteErrorMessage(err);
      if (msg) showNotification(msg, 'error', 5500);
      logFirestoreError(err, OperationType.UPDATE, `groups/${groupId}`);
    }
  }, [blockIfGuest, isSuperAdmin, allGroups, currentGroup?.id, showNotification]);

  const updateUserAccesses = useCallback(async (userId: string, newAccesses: AccessPermission[]) => {
    if (blockIfGuest()) return;
    const groupId = currentGroup?.id;
    if (!groupId || !isLibraryAdminForGroup(currentGroup)) {
      showNotification("Seul l'Administrateur de cet espace peut modifier les accès", 'error');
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
      showNotification("Seul l'Administrateur de cet espace peut modifier les accès", 'error');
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
      showNotification("Seul l'Administrateur de cet espace peut retirer des membres", 'error');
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
    showNotification("Membres retirés de l'espace", 'info');
    return true;
  }, [allGroups, isLibraryAdminForGroup, currentGroup?.id, planningTeams, memberGroups, showNotification]);

  const bulkDeleteUserAccounts = useCallback(async (userIds: string[]): Promise<boolean> => {
    if (blockIfGuest()) return false;
    if (!currentGroup?.id || !isLibraryAdminForGroup(currentGroup)) {
      showNotification("Seul l'Administrateur de cet espace peut retirer des membres", 'error');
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
      showNotification("Seul l'Administrateur de cet espace peut attribuer des accès", 'error');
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
        message: `Partagez l'identifiant « ${currentGroup.inviteCode} » pour que ${cleanEmail} rejoigne d'abord cet espace.`,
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
    const isRespOrAdmin = isLibraryAdmin || curAccesses.includes('membre');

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
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.UPDATE, `groups/${currentGroup.id}/members/${memberUid}`);
      } else if (!msg) {
        showNotification('Erreur lors de la sauvegarde de la fiche.', 'error');
      }
    }
  }, [blockIfGuest, currentGroup, currentUser, isSuperAdmin, allUsers, showNotification]);

  return {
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
  };
}
