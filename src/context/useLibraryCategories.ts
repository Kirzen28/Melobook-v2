import React, { useCallback, useMemo } from 'react';
import { OperationType, db, doc, logFirestoreError, serverTimestamp, updateDoc, writeBatch } from '../firebase';
import { Group, NotificationType, Song, SongCategoriesConfig } from '../types';
import { DEFAULT_CATEGORY_SUGGESTIONS, MAX_CUSTOM_CATEGORIES, MAX_HIDDEN_CATEGORIES, collectExcludedTagUsage, normalizeCategoryKey, renameTagInList, sanitizeCategoryList } from '../utils/categoryUtils';
import { getFirestoreWriteErrorMessage } from './appContextShared';

interface UseLibraryCategoriesDeps {
  blockIfGuest: () => boolean;
  currentGroup: Group | null;
  permissionsRef: React.MutableRefObject<any>;
  setAllGroups: React.Dispatch<React.SetStateAction<Group[]>>;
  setCurrentGroup: React.Dispatch<React.SetStateAction<Group | null>>;
  setSelectedSong: React.Dispatch<React.SetStateAction<Song | null>>;
  setSongs: React.Dispatch<React.SetStateAction<Song[]>>;
  showNotification: (notification: string | { title?: string; message?: string; type?: NotificationType; duration?: number }, type?: NotificationType, duration?: number) => void;
  songCategoriesConfig: SongCategoriesConfig;
  songs: Song[];
}

export function useLibraryCategories({
  blockIfGuest,
  currentGroup,
  permissionsRef,
  setAllGroups,
  setCurrentGroup,
  setSelectedSong,
  setSongs,
  showNotification,
  songCategoriesConfig,
  songs,
}: UseLibraryCategoriesDeps) {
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
      showNotification('Aucun espace actif sélectionné', 'error');
      return false;
    }
    if (!permissionsRef.current.canManageSongs) {
      showNotification("Vous n'avez pas les droits pour modifier les catégories de cet espace", 'error');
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
      const msg = getFirestoreWriteErrorMessage(error);
      if (msg) showNotification(msg, 'error', 5500);
      logFirestoreError(error, OperationType.UPDATE, `groups/${groupId}`);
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
      const msg = getFirestoreWriteErrorMessage(error);
      if (msg) showNotification(msg, 'error', 5500);
      logFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/songs`);
      return { updatedSongs: 0, ok: false };
    }
  }, [blockIfGuest, commitSongTagPatches, currentGroup?.id, libraryCustomCategories, libraryHiddenCategories, persistGroupCategories, showNotification, songs]);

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
      const msg = getFirestoreWriteErrorMessage(error);
      if (msg) showNotification(msg, 'error', 5500);
      logFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/songs`);
      return { updatedSongs: 0, ok: false };
    }
  }, [blockIfGuest, commitSongTagPatches, currentGroup?.id, libraryCustomCategories, libraryHiddenCategories, persistGroupCategories, showNotification, songs]);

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
      const msg = getFirestoreWriteErrorMessage(error);
      if (msg) showNotification(msg, 'error', 5500);
      logFirestoreError(error, OperationType.UPDATE, `groups/${currentGroup.id}/songs`);
      return { cleanedSongs: 0, removedOccurrences: 0 };
    }
  }, [blockIfGuest, commitSongTagPatches, currentGroup?.id, showNotification, songCategoriesConfig.excludedTags, songs]);

  return {
    libraryCustomCategories,
    libraryHiddenCategories,
    createLibraryCategory,
    renameLibraryCategory,
    deleteLibraryCategory,
    restoreDefaultLibraryCategories,
    cleanExcludedTagsFromSongs,
  };
}
