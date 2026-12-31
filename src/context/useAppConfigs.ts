import { OperationType, auth, collection, db, deleteField, doc, getDoc, getDocs, logFirestoreError, serverTimestamp, setDoc, updateDoc, writeBatch } from '../firebase';
import { authFetch } from '../utils/authFetch';
import { AppBrandingConfig, AppNotification, Group, MemberSkillsConfig, MemberSkillsMutation, NavigationMenuConfig, NotificationType, OpenGraphConfig, PlanningEventTypesConfig, SongCategoriesConfig, UserProfile } from '../types';
import { resolveMemberAccesses } from '../utils/accessUtils';
import { DEFAULT_APP_BRANDING, applyAppBrandingToDocument, readCachedBrandingConfig, sanitizeBrandingConfig } from '../utils/brandingUtils';
import { DEFAULT_SONG_CATEGORIES_CONFIG, loadCachedSongCategoriesConfig, sanitizeSongCategoriesConfig, saveCachedSongCategoriesConfig } from '../utils/categoryUtils';
import { DEFAULT_MEMBER_SKILLS_CONFIG, MAX_DEFAULT_REGIE_ROLES, MAX_MEMBER_REGIE_ROLES, applySkillMutationsToList, applySkillsMutationToProfile, readCachedMemberSkillsConfig, sanitizeMemberSkillsConfig, sanitizeSkillList, writeCachedMemberSkillsConfig } from '../utils/memberSkillsUtils';
import { DEFAULT_NAVIGATION_MENU_CONFIG, readCachedNavigationMenuConfig, sanitizeNavigationMenuConfig, writeCachedNavigationMenuConfig } from '../utils/navigationMenuUtils';
import { DEFAULT_OPEN_GRAPH_CONFIG, applyOpenGraphToDocument, sanitizeOpenGraphConfig } from '../utils/openGraphUtils';
import { DEFAULT_PLANNING_EVENT_TYPES_CONFIG, readCachedPlanningEventTypesConfig, sanitizePlanningEventTypesConfig, writeCachedPlanningEventTypesConfig } from '../utils/planningUtils';
import { sanitizeVocalProfile } from '../utils/vocalRangeUtils';
import { getFirestoreWriteErrorMessage } from './appContextShared';
import React, { useCallback, useEffect, useState } from 'react';

interface UseAppConfigsDeps {
  currentUser: UserProfile | null;
  currentGroup: Group | null;
  isSuperAdmin: boolean;
  blockIfGuest: () => boolean;
  setAllGroups: React.Dispatch<React.SetStateAction<Group[]>>;
  setAllUsers: React.Dispatch<React.SetStateAction<UserProfile[]>>;
  setCurrentGroup: React.Dispatch<React.SetStateAction<Group | null>>;
  showNotification: (notification: string | { title?: string; message?: string; type?: NotificationType; duration?: number }, type?: NotificationType, duration?: number) => void;
}

export function useAppConfigs({
  currentUser,
  currentGroup,
  isSuperAdmin,
  blockIfGuest,
  setAllGroups,
  setAllUsers,
  setCurrentGroup,
  showNotification,
}: UseAppConfigsDeps) {
  // Configuration globale de l'app (Logo, couleurs, police) - lecture universelle, écriture Admin Suprême
  const [appBranding, setAppBranding] = useState<AppBrandingConfig>(() => readCachedBrandingConfig());

  useEffect(() => {
    applyAppBrandingToDocument(appBranding);
  }, [appBranding]);

  useEffect(() => {
    let cancelled = false;
    getDoc(doc(db, 'app_config', 'branding')).then((snap) => {
      if (cancelled) return;
      if (snap.exists()) {
        setAppBranding(sanitizeBrandingConfig({ id: 'branding', ...snap.data() }));
      } else {
        setAppBranding(DEFAULT_APP_BRANDING);
      }
    }).catch((err) => {
      if (err?.code !== 'unavailable' && err?.code !== 'permission-denied') {
        console.warn('App branding sync note:', err.message);
      }
    });
    return () => { cancelled = true; };
  }, []);

  const saveAppBranding = useCallback(async (nextConfig: AppBrandingConfig): Promise<void> => {
    const authUid = auth.currentUser?.uid;
    if (!isSuperAdmin || !authUid) {
      showNotification("Seul l'Admin Suprême peut modifier la configuration globale de l'application", 'error');
      throw new Error('Unauthorized');
    }
    const prevBranding = appBranding;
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
      const msg = getFirestoreWriteErrorMessage(error);
      if (msg) {
        setAppBranding(prevBranding);
        applyAppBrandingToDocument(prevBranding);
        showNotification(msg, 'error', 5500);
      }
      logFirestoreError(error, OperationType.WRITE, 'app_config/branding');
    }
  }, [appBranding, isSuperAdmin, showNotification]);

  const resetAppBranding = useCallback(async (): Promise<void> => {
    await saveAppBranding(DEFAULT_APP_BRANDING);
  }, [saveAppBranding]);

  // Configuration globale Open Graph (métadonnées & image de partage) - lecture universelle, écriture Admin Suprême
  const [openGraphConfig, setOpenGraphConfig] = useState<OpenGraphConfig>(DEFAULT_OPEN_GRAPH_CONFIG);

  useEffect(() => {
    applyOpenGraphToDocument(openGraphConfig);
  }, [openGraphConfig]);

  useEffect(() => {
    let cancelled = false;
    getDoc(doc(db, 'app_config', 'open_graph')).then((snap) => {
      if (cancelled) return;
      if (snap.exists()) {
        setOpenGraphConfig(sanitizeOpenGraphConfig({ id: 'open_graph', ...snap.data() }));
      } else {
        setOpenGraphConfig(DEFAULT_OPEN_GRAPH_CONFIG);
      }
    }).catch((err) => {
      if (err?.code !== 'unavailable' && err?.code !== 'permission-denied') {
        console.warn('Open Graph sync note:', err.message);
      }
    });
    return () => { cancelled = true; };
  }, []);

  const saveOpenGraphConfig = useCallback(async (nextConfig: OpenGraphConfig): Promise<void> => {
    const authUid = auth.currentUser?.uid;
    if (!isSuperAdmin || !authUid) {
      showNotification("Seul l'Admin Suprême peut modifier la configuration Open Graph", 'error');
      throw new Error('Unauthorized');
    }
    const prevOg = openGraphConfig;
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
      authFetch('/api/open-graph/refresh', { method: 'POST' }).catch(() => {});
      showNotification({
        title: 'Protocole Open Graph mis à jour',
        message: 'Les métadonnées et la vignette de partage social ont été enregistrées.',
        type: 'success'
      });
    } catch (error) {
      const msg = getFirestoreWriteErrorMessage(error);
      if (msg) {
        setOpenGraphConfig(prevOg);
        applyOpenGraphToDocument(prevOg);
        showNotification(msg, 'error', 5500);
      }
      logFirestoreError(error, OperationType.WRITE, 'app_config/open_graph');
    }
  }, [isSuperAdmin, openGraphConfig, showNotification]);

  const resetOpenGraphConfig = useCallback(async (): Promise<void> => {
    await saveOpenGraphConfig({
      ...DEFAULT_OPEN_GRAPH_CONFIG,
      imageVersion: Date.now()
    });
  }, [saveOpenGraphConfig]);

  // Configuration globale des instruments et voix par défaut (lecture universelle, écriture Admin Suprême)
  const [memberSkillsConfig, setMemberSkillsConfig] = useState<MemberSkillsConfig>(() => readCachedMemberSkillsConfig());

  useEffect(() => {
    let cancelled = false;
    getDoc(doc(db, 'app_config', 'member_skills')).then((snap) => {
      if (cancelled) return;
      if (snap.exists()) {
        const clean = sanitizeMemberSkillsConfig({ id: 'member_skills', ...snap.data() });
        setMemberSkillsConfig(clean);
        writeCachedMemberSkillsConfig(clean);
      } else {
        setMemberSkillsConfig(DEFAULT_MEMBER_SKILLS_CONFIG);
      }
    }).catch((err) => {
      if (err?.code !== 'unavailable' && err?.code !== 'permission-denied') {
        console.warn('Member skills sync note:', err.message);
      }
    });
    return () => { cancelled = true; };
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
    const prevSkills = memberSkillsConfig;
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
      const msg = getFirestoreWriteErrorMessage(error);
      if (msg) {
        setMemberSkillsConfig(prevSkills);
        writeCachedMemberSkillsConfig(prevSkills);
        showNotification(msg, 'error', 5500);
        logFirestoreError(error, OperationType.WRITE, 'app_config/member_skills');
        return 0;
      }
      logFirestoreError(error, OperationType.WRITE, 'app_config/member_skills');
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
  }, [isSuperAdmin, memberSkillsConfig, currentGroup?.regieRoles, showNotification]);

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
      showNotification('Seuls les administrateurs de cet espace peuvent modifier les rôles Régie.', 'error');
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
      const msg = getFirestoreWriteErrorMessage(error);
      if (msg) {
        showNotification(msg, 'error', 5500);
        logFirestoreError(error, OperationType.UPDATE, `groups/${currentGroup.id}`);
        return 0;
      }
      logFirestoreError(error, OperationType.UPDATE, `groups/${currentGroup.id}`);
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
        ? 'Cet espace utilise désormais le référentiel standard.'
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
    let cancelled = false;
    getDoc(doc(db, 'app_config', 'event_types')).then((snap) => {
      if (cancelled) return;
      if (snap.exists()) {
        const clean = sanitizePlanningEventTypesConfig({ id: 'event_types', ...snap.data() });
        setPlanningEventTypesConfig(clean);
        writeCachedPlanningEventTypesConfig(clean);
      } else {
        setPlanningEventTypesConfig(DEFAULT_PLANNING_EVENT_TYPES_CONFIG);
      }
    }).catch((err) => {
      if (err?.code !== 'unavailable' && err?.code !== 'permission-denied') {
        console.warn('Planning event types sync note:', err.message);
      }
    });
    return () => { cancelled = true; };
  }, []);

  const savePlanningEventTypesConfig = useCallback(async (nextEventTypes: string[]): Promise<void> => {
    const authUid = auth.currentUser?.uid;
    if (!isSuperAdmin || !authUid) {
      showNotification("Seul l'Admin Suprême peut modifier les types d'événements", 'error');
      throw new Error('Unauthorized');
    }
    const prevEventTypes = planningEventTypesConfig;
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
      const msg = getFirestoreWriteErrorMessage(error);
      if (msg) {
        setPlanningEventTypesConfig(prevEventTypes);
        writeCachedPlanningEventTypesConfig(prevEventTypes);
        showNotification(msg, 'error', 5500);
        logFirestoreError(error, OperationType.WRITE, 'app_config/event_types');
        return;
      }
      logFirestoreError(error, OperationType.WRITE, 'app_config/event_types');
    }

    showNotification({
      title: 'Types d’événements enregistrés',
      message: 'La liste globale des types d’événements a été mise à jour.',
      type: 'success'
    });
  }, [isSuperAdmin, planningEventTypesConfig, showNotification]);

  const resetPlanningEventTypesConfig = useCallback(async (): Promise<void> => {
    await savePlanningEventTypesConfig(DEFAULT_PLANNING_EVENT_TYPES_CONFIG.eventTypes);
  }, [savePlanningEventTypesConfig]);

  // Configuration globale de l'ordre des menus (lecture universelle, écriture Admin Suprême)
  const [navigationMenuConfig, setNavigationMenuConfig] = useState<NavigationMenuConfig>(
    () => readCachedNavigationMenuConfig()
  );

  useEffect(() => {
    let cancelled = false;
    getDoc(doc(db, 'app_config', 'navigation_menu')).then((snap) => {
      if (cancelled) return;
      if (snap.exists()) {
        const clean = sanitizeNavigationMenuConfig({ id: 'navigation_menu', ...snap.data() });
        setNavigationMenuConfig(clean);
        writeCachedNavigationMenuConfig(clean);
      } else {
        setNavigationMenuConfig(DEFAULT_NAVIGATION_MENU_CONFIG);
      }
    }).catch((err) => {
      if (err?.code !== 'unavailable' && err?.code !== 'permission-denied') {
        console.warn('Navigation menu sync note:', err.message);
      }
    });
    return () => { cancelled = true; };
  }, []);

  const saveNavigationMenuConfig = useCallback(async (nextConfig: NavigationMenuConfig): Promise<void> => {
    const authUid = auth.currentUser?.uid;
    if (!isSuperAdmin || !authUid) {
      showNotification("Seul l'Admin Suprême peut modifier l'organisation globale des menus", 'error');
      throw new Error('Unauthorized');
    }
    const prevNav = navigationMenuConfig;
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
      const msg = getFirestoreWriteErrorMessage(error);
      if (msg) {
        setNavigationMenuConfig(prevNav);
        writeCachedNavigationMenuConfig(prevNav);
        showNotification(msg, 'error', 5500);
      }
      logFirestoreError(error, OperationType.WRITE, 'app_config/navigation_menu');
    }
  }, [isSuperAdmin, navigationMenuConfig, showNotification]);

  const resetNavigationMenuConfig = useCallback(async (): Promise<void> => {
    await saveNavigationMenuConfig(DEFAULT_NAVIGATION_MENU_CONFIG);
  }, [saveNavigationMenuConfig]);

  // Configuration globale des catégories de chants exclues (lecture universelle, écriture Admin Suprême)
  const [songCategoriesConfig, setSongCategoriesConfig] = useState<SongCategoriesConfig>(
    () => loadCachedSongCategoriesConfig()
  );

  useEffect(() => {
    let cancelled = false;
    getDoc(doc(db, 'app_config', 'song_categories')).then((snap) => {
      if (cancelled) return;
      if (snap.exists()) {
        const clean = sanitizeSongCategoriesConfig({ id: 'song_categories', ...snap.data() });
        setSongCategoriesConfig(clean);
        saveCachedSongCategoriesConfig(clean);
      } else {
        setSongCategoriesConfig(DEFAULT_SONG_CATEGORIES_CONFIG);
      }
    }).catch((err) => {
      if (err?.code !== 'unavailable' && err?.code !== 'permission-denied') {
        console.warn('Song categories config sync note:', err.message);
      }
    });
    return () => { cancelled = true; };
  }, []);

  const saveSongCategoriesConfig = useCallback(async (nextExcludedTags: string[]): Promise<void> => {
    const authUid = auth.currentUser?.uid;
    if (!isSuperAdmin || !authUid) {
      showNotification("Seul l'Admin Suprême peut modifier la liste globale d'exclusion", 'error');
      throw new Error('Unauthorized');
    }
    const prevCategories = songCategoriesConfig;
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
      const msg = getFirestoreWriteErrorMessage(error);
      if (msg) {
        setSongCategoriesConfig(prevCategories);
        saveCachedSongCategoriesConfig(prevCategories);
        showNotification(msg, 'error', 5500);
      }
      logFirestoreError(error, OperationType.WRITE, 'app_config/song_categories');
    }
  }, [isSuperAdmin, showNotification, songCategoriesConfig]);

  const resetSongCategoriesConfig = useCallback(async (): Promise<void> => {
    await saveSongCategoriesConfig(DEFAULT_SONG_CATEGORIES_CONFIG.excludedTags);
  }, [saveSongCategoriesConfig]);

  return {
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
  };
}
