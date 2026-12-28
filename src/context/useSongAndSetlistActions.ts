import React, { useCallback, useState } from 'react';
import { OperationType, auth, db, deleteDoc, doc, logFirestoreError, serverTimestamp, setDoc, updateDoc } from '../firebase';
import { SongCategoriesConfig, NotificationType, Group, PlanningAssignment, Setlist, SetlistHistoryRecord, SetlistSongOverride, Song, UserProfile } from '../types';
import { filterExcludedCategoryTags } from '../utils/categoryUtils';
import { fetchYouTubeDuration, getYouTubeVideoId } from '../utils/chordUtils';
import { deleteSetlistFromIndexedDB, deleteSongFromIndexedDB } from '../utils/indexedDB';
import { detectSongLanguage } from '../utils/languageUtils';
import { getPersonalSongStorageKey, normalizePersonalKeyValue } from '../utils/personalMusicSettings';
import { buildLinkedRehearsalSyncPatch, findLinkedRehearsalAssignments, normalizePlanningEventType, removeSetlistFromDerouleMoments, resolvePrimarySetlistFromDeroule } from '../utils/planningUtils';
import { getFirestoreWriteErrorMessage, stripUndefined } from './appContextShared';
import { notifyLocalEntityMutation } from '../utils/localSyncBridge';
import {
  analyzeLinkedBpmMerge,
  collectLinkedGroupIds,
  extractValidBpmFromPatch,
  getValidSongBpm,
  type PendingLinkedBpmConflict,
} from '../utils/linkedBpmUtils';

interface UseSongAndSetlistActionsDeps {
  blockIfGuest: () => boolean;
  currentGroup: Group | null;
  currentUser: UserProfile | null;
  permissionsRef: React.MutableRefObject<any>;
  planningAssignments: PlanningAssignment[];
  recordSeenKeyVersion: (storageKey: string, timestamp: number) => void;
  resetPersonalModulationsForKeys: (storageKeys: string[]) => Promise<void>;
  selectedSetlist: Setlist | null;
  selectedSong: Song | null;
  setPlanningAssignments: React.Dispatch<React.SetStateAction<PlanningAssignment[]>>;
  setSelectedSetlist: React.Dispatch<React.SetStateAction<Setlist | null>>;
  setSelectedSong: React.Dispatch<React.SetStateAction<Song | null>>;
  setSetlistHistory: React.Dispatch<React.SetStateAction<SetlistHistoryRecord[]>>;
  setSetlists: React.Dispatch<React.SetStateAction<Setlist[]>>;
  setSongs: React.Dispatch<React.SetStateAction<Song[]>>;
  setlistHistory: SetlistHistoryRecord[];
  setlists: Setlist[];
  setlistsRef: React.MutableRefObject<Setlist[]>;
  showNotification: (notification: string | { title?: string; message?: string; type?: NotificationType; duration?: number }, type?: NotificationType, duration?: number) => void;
  songCategoriesConfig: SongCategoriesConfig;
  songs: Song[];
  songsRef: React.MutableRefObject<Song[]>;
}

export function useSongAndSetlistActions({
  blockIfGuest,
  currentGroup,
  currentUser,
  permissionsRef,
  planningAssignments,
  recordSeenKeyVersion,
  resetPersonalModulationsForKeys,
  selectedSetlist,
  selectedSong,
  setPlanningAssignments,
  setSelectedSetlist,
  setSelectedSong,
  setSetlistHistory,
  setSetlists,
  setSongs,
  setlistHistory,
  setlists,
  setlistsRef,
  showNotification,
  songCategoriesConfig,
  songs,
  songsRef,
}: UseSongAndSetlistActionsDeps) {
  // Song Actions (scopées dans /groups/{groupId}/songs)
  const createSong = useCallback(async (songData: Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>) => {
    if (blockIfGuest()) return '';
    const groupId = currentGroup?.id;
    if (!groupId) {
      showNotification('Aucun espace actif sélectionné', 'error');
      return '';
    }
    const newId = 'song_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const safeTitle = (typeof songData.title === 'string' ? songData.title : '').trim().slice(0, 240) || 'Nouveau Chant';
    const safeChordPro = (typeof songData.contentChordPro === 'string' ? songData.contentChordPro : '').slice(0, 100000);
    const resolvedLanguage = ((typeof songData.language === 'string' && songData.language.trim())
      ? songData.language
      : detectSongLanguage(safeTitle, safeChordPro || (typeof songData.content === 'string' ? songData.content : undefined))).slice(0, 40);

    const toFiniteInt = (val: unknown): number | undefined => {
      if (typeof val === 'number' && Number.isFinite(val)) return Math.round(val);
      if (typeof val === 'string' && val.trim() !== '') {
        const parsed = Number(val);
        if (Number.isFinite(parsed)) return Math.round(parsed);
      }
      return undefined;
    };
    const toSafeStr = (val: unknown, maxLen: number): string | undefined =>
      typeof val === 'string' ? val.slice(0, maxLen) : undefined;
    const toSafeStrList = (val: unknown, maxItems: number): string[] | undefined =>
      Array.isArray(val) ? val.filter((x): x is string => typeof x === 'string').slice(0, maxItems) : undefined;

    const resolvedBpm = toFiniteInt(songData.bpm) ?? toFiniteInt(songData.tempo);
    const resolvedTimeSig = toSafeStr(songData.timeSignature, 20);
    const resolvedYoutubeUrl = toSafeStr(songData.youtubeUrl, 1000);
    const hasValidYoutube = Boolean(resolvedYoutubeUrl && getYouTubeVideoId(resolvedYoutubeUrl));
    const explicitDuration = toSafeStr(songData.duration, 32);
    const cleanExplicitDuration = (explicitDuration && explicitDuration.trim().toLowerCase() !== 'auto')
      ? explicitDuration.trim()
      : undefined;
    const hasExplicitCustomDuration = Boolean(
      cleanExplicitDuration &&
      songData.durationMode !== 'auto'
    );
    const resolvedDurationMode: 'auto' | 'custom' = hasExplicitCustomDuration ? 'custom' : 'auto';
    const resolvedDuration = hasExplicitCustomDuration
      ? cleanExplicitDuration
      : (hasValidYoutube ? cleanExplicitDuration : undefined);

    const newSong: Song = stripUndefined({
      id: newId,
      groupId,
      title: safeTitle,
      artist: toSafeStr(songData.artist, 200),
      album: toSafeStr(songData.album, 200),
      key: toSafeStr(songData.key, 24),
      tempo: toFiniteInt(songData.tempo),
      bpm: toFiniteInt((songData as any).bpm),
      timeSignature: resolvedTimeSig,
      duration: resolvedDuration,
      durationMode: resolvedDurationMode,
      ccli: toSafeStr(songData.ccli, 64),
      copyright: toSafeStr(songData.copyright, 500),
      youtubeUrl: resolvedYoutubeUrl,
      audioUrl: toSafeStr(songData.audioUrl, 1000),
      spotifyUrl: toSafeStr(songData.spotifyUrl, 1000),
      contentChordPro: safeChordPro,
      content: toSafeStr(songData.content, 100000),
      folderId: songData.folderId === null ? null : toSafeStr(songData.folderId, 128),
      capo: toFiniteInt(songData.capo),
      tags: toSafeStrList(songData.tags, 50),
      language: resolvedLanguage,
      linkedSongIds: toSafeStrList(songData.linkedSongIds, 50),
      notes: toSafeStr(songData.notes, 5000),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    songsRef.current = [newSong, ...songsRef.current.filter(s => s.id !== newId)];
    setSongs(prev => {
      const filtered = prev.filter(s => s.id !== newId);
      return [newSong, ...filtered];
    });
    setSelectedSong(newSong);
    notifyLocalEntityMutation({
      entityType: 'song',
      action: 'upsert',
      id: newId,
      groupId,
      song: newSong,
      timestamp: Date.now()
    });

    showNotification('Enregistré');

    try {
      const docRef = doc(db, 'groups', groupId, 'songs', newId);
      await setDoc(docRef, stripUndefined({ ...newSong, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      if (resolvedDurationMode === 'auto' && resolvedYoutubeUrl && getYouTubeVideoId(resolvedYoutubeUrl)) {
        fetchYouTubeDuration(resolvedYoutubeUrl).then((ytDur) => {
          if (!ytDur?.formatted || ytDur.formatted === resolvedDuration) return;
          const nextUpdatedAt = new Date().toISOString();
          songsRef.current = songsRef.current.map(s => s.id === newId ? { ...s, duration: ytDur.formatted, durationMode: 'auto', updatedAt: nextUpdatedAt } : s);
          setSongs(prev => prev.map(s => s.id === newId ? { ...s, duration: ytDur.formatted, durationMode: 'auto', updatedAt: nextUpdatedAt } : s));
          setSelectedSong(prev => (prev && prev.id === newId) ? { ...prev, duration: ytDur.formatted, durationMode: 'auto', updatedAt: nextUpdatedAt } : prev);
          updateDoc(docRef, { duration: ytDur.formatted, durationMode: 'auto', updatedAt: serverTimestamp() }).catch(() => {});
        }).catch(() => {});
      }
    } catch (e) {
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      console.warn('Saved song locally (Firestore offline/error):', e);
    }

    return newId;
  }, [currentGroup?.id, showNotification]);

  const importSong = useCallback(async (songData: Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'>) => {
    const cleanedTags = filterExcludedCategoryTags(songData.tags, songCategoriesConfig.excludedTags);
    return await createSong({ ...songData, tags: cleanedTags });
  }, [createSong, songCategoriesConfig.excludedTags]);

  const updateSong = useCallback(async (id: string, songData: Partial<Song>): Promise<boolean> => {
    if (blockIfGuest()) return false;
    const existing = songsRef.current.find(s => s.id === id) || songs.find(s => s.id === id);
    const groupId = existing?.groupId || currentGroup?.id;
    if (!groupId) return false;

    const resolvedData: Partial<Song> = { ...songData };
    if ('language' in songData && (!songData.language || !songData.language.trim())) {
      const titleToUse = songData.title || existing?.title;
      const contentToUse = songData.contentChordPro || songData.content || existing?.contentChordPro || existing?.content;
      resolvedData.language = detectSongLanguage(titleToUse, contentToUse) || '';
    }

    const syncedBpm = extractValidBpmFromPatch(resolvedData);
    if (syncedBpm !== null) {
      resolvedData.bpm = syncedBpm;
      resolvedData.tempo = syncedBpm;
    }

    const linkedPeerIds = syncedBpm !== null
      ? collectLinkedGroupIds(songsRef.current, [id]).filter((peerId) => peerId !== id)
      : [];
    const peerIdsNeedingBpm = linkedPeerIds.filter((peerId) => {
      const peer = songsRef.current.find((s) => s.id === peerId);
      return peer ? getValidSongBpm(peer) !== syncedBpm : false;
    });

    const prevSongs = songsRef.current;
    const nextUpdatedAt = new Date().toISOString();
    const peerSet = new Set(peerIdsNeedingBpm);
    songsRef.current = prevSongs.map((s) => {
      if (s.id === id) return { ...s, ...resolvedData, updatedAt: nextUpdatedAt };
      if (syncedBpm !== null && peerSet.has(s.id)) {
        return { ...s, bpm: syncedBpm, tempo: syncedBpm, updatedAt: nextUpdatedAt };
      }
      return s;
    });
    setSongs(songsRef.current);
    setSelectedSong(prev => {
      if (!prev) return prev;
      if (prev.id === id) return { ...prev, ...resolvedData, updatedAt: nextUpdatedAt };
      if (syncedBpm !== null && peerSet.has(prev.id)) {
        return { ...prev, bpm: syncedBpm, tempo: syncedBpm, updatedAt: nextUpdatedAt };
      }
      return prev;
    });
    const updatedSongSnapshot = songsRef.current.find(s => s.id === id);
    if (updatedSongSnapshot) {
      notifyLocalEntityMutation({
        entityType: 'song',
        action: 'upsert',
        id,
        groupId,
        song: updatedSongSnapshot,
        timestamp: Date.parse(nextUpdatedAt) || Date.now()
      });
    }
    if (syncedBpm !== null) {
      for (const peerId of peerIdsNeedingBpm) {
        const peerSnap = songsRef.current.find((s) => s.id === peerId);
        if (peerSnap) {
          notifyLocalEntityMutation({
            entityType: 'song',
            action: 'upsert',
            id: peerId,
            groupId: peerSnap.groupId || groupId,
            song: peerSnap,
            timestamp: Date.parse(nextUpdatedAt) || Date.now()
          });
        }
      }
    }

    const syncPeersBpmToFirestore = async () => {
      if (syncedBpm === null || peerIdsNeedingBpm.length === 0) return;
      for (const peerId of peerIdsNeedingBpm) {
        const peer = prevSongs.find((s) => s.id === peerId);
        const peerGroupId = peer?.groupId || groupId;
        try {
          await updateDoc(doc(db, 'groups', peerGroupId, 'songs', peerId), {
            bpm: syncedBpm,
            tempo: syncedBpm,
            updatedAt: serverTimestamp()
          });
        } catch (peerErr) {
          console.warn('Synced linked song BPM locally:', peerId, peerErr);
        }
      }
    };

    const docRef = doc(db, 'groups', groupId, 'songs', id);
    const baseRepairFields: Partial<Song> = {
      id,
      groupId,
      ...(existing && !existing.title && !resolvedData.title ? { title: 'Nouveau Chant' } : {}),
      ...(existing && typeof existing.contentChordPro !== 'string' && typeof resolvedData.contentChordPro !== 'string'
        ? { contentChordPro: existing.content || '' }
        : {})
    };

    try {
      await updateDoc(docRef, stripUndefined({ ...resolvedData, ...baseRepairFields, updatedAt: serverTimestamp() }));
      await syncPeersBpmToFirestore();
      showNotification(
        peerIdsNeedingBpm.length > 0 && syncedBpm !== null
          ? `BPM ${syncedBpm} synchronisé (${peerIdsNeedingBpm.length + 1} versions)`
          : 'Enregistré'
      );
      return true;
    } catch (e: any) {
      if (e?.code === 'not-found' && existing) {
        try {
          await setDoc(docRef, stripUndefined({
            ...existing,
            ...resolvedData,
            id,
            groupId,
            title: resolvedData.title || existing.title || 'Nouveau Chant',
            contentChordPro: resolvedData.contentChordPro ?? existing.contentChordPro ?? existing.content ?? '',
            updatedAt: serverTimestamp()
          }), { merge: true });
          await syncPeersBpmToFirestore();
          showNotification(
            peerIdsNeedingBpm.length > 0 && syncedBpm !== null
              ? `BPM ${syncedBpm} synchronisé (${peerIdsNeedingBpm.length + 1} versions)`
              : 'Enregistré'
          );
          return true;
        } catch (fallbackErr: any) {
          if (fallbackErr?.code === 'unavailable') {
            showNotification('Enregistré');
            return true;
          }
          songsRef.current = prevSongs;
          setSongs(prevSongs);
          if (existing) {
            setSelectedSong(prev => (prev && prev.id === id) ? existing : prev);
          }
          const msg = getFirestoreWriteErrorMessage(fallbackErr) || "Erreur lors de l'enregistrement";
          showNotification(msg, 'error', 5500);
          logFirestoreError(fallbackErr, OperationType.UPDATE, `groups/${groupId}/songs/${id}`);
          return false;
        }
      }
      if (e?.code === 'unavailable') {
        showNotification('Enregistré');
        return true;
      }
      songsRef.current = prevSongs;
      setSongs(prevSongs);
      if (existing) {
        setSelectedSong(prev => (prev && prev.id === id) ? existing : prev);
      }
      const msg = getFirestoreWriteErrorMessage(e) || "Erreur lors de l'enregistrement";
      showNotification(msg, 'error', 5500);
      logFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/songs/${id}`);
      return false;
    }
  }, [songs, currentGroup?.id, showNotification]);

  const autoDetectSongLanguages = useCallback(async (songIds?: string[]): Promise<number> => {
    if (blockIfGuest()) return 0;
    const targetSongs = songIds && songIds.length > 0
      ? songs.filter(s => songIds.includes(s.id))
      : songs;

    const updates: { id: string; groupId: string; language: string }[] = [];
    for (const s of targetSongs) {
      const gid = s.groupId || currentGroup?.id;
      if (!gid) continue;
      const detected = detectSongLanguage(s.title, s.contentChordPro || s.content);
      if (detected && detected !== s.language) {
        updates.push({ id: s.id, groupId: gid, language: detected });
      }
    }

    if (updates.length === 0) return 0;

    setSongs(prev => prev.map(s => {
      const found = updates.find(u => u.id === s.id);
      return found ? { ...s, language: found.language, updatedAt: new Date().toISOString() } : s;
    }));

    if (selectedSong) {
      const found = updates.find(u => u.id === selectedSong.id);
      if (found) {
        setSelectedSong(prev => prev ? { ...prev, language: found.language } : null);
      }
    }

    showNotification('Enregistré');

    for (const u of updates) {
      try {
        const docRef = doc(db, 'groups', u.groupId, 'songs', u.id);
        await updateDoc(docRef, { language: u.language, updatedAt: serverTimestamp() });
      } catch (e) {
        const msg = getFirestoreWriteErrorMessage(e);
        if (msg) showNotification(msg, 'error', 5500);
        console.warn('Updated song language locally (Firestore offline/error):', e);
      }
    }

    return updates.length;
  }, [songs, currentGroup?.id, selectedSong, showNotification]);

  const deleteSong = useCallback(async (id: string) => {
    if (blockIfGuest()) return;
    const groupId = songsRef.current.find(s => s.id === id)?.groupId || songs.find(s => s.id === id)?.groupId || currentGroup?.id;

    try {
      const currentDeleted = new Set<string>(JSON.parse(localStorage.getItem('songbook_deleted_song_ids') || '[]'));
      currentDeleted.add(id);
      localStorage.setItem('songbook_deleted_song_ids', JSON.stringify(Array.from(currentDeleted)));
    } catch (e) {}

    songsRef.current = songsRef.current.filter(s => s.id !== id);
    setSongs(prev => prev.filter(s => s.id !== id));
    if (selectedSong?.id === id) {
      setSelectedSong(songsRef.current[0] || null);
    }

    const affectedSetlists = setlistsRef.current.filter(st => st.songIds.includes(id));
    const nextSetlists = setlistsRef.current.map(st =>
      st.songIds.includes(id)
        ? { ...st, songIds: st.songIds.filter(sId => sId !== id) }
        : st
    );
    setlistsRef.current = nextSetlists;
    setSetlists(nextSetlists);
    setSelectedSetlist(prev =>
      prev && prev.songIds.includes(id)
        ? { ...prev, songIds: prev.songIds.filter(sId => sId !== id) }
        : prev
    );

    showNotification({ title: 'Supprimé', type: 'info' });

    deleteSongFromIndexedDB(id).catch(e => console.warn('Suppression chant IndexedDB note:', e));
    if (groupId) {
      notifyLocalEntityMutation({
        entityType: 'song',
        action: 'delete',
        id,
        groupId,
        timestamp: Date.now()
      });
    }

    if (groupId) {
      try {
        await deleteDoc(doc(db, 'groups', groupId, 'songs', id));
      } catch (e) {
        const msg = getFirestoreWriteErrorMessage(e);
        if (msg) showNotification(msg, 'error', 5500);
        console.warn('Deleted song locally:', e);
      }

      for (const st of affectedSetlists) {
        const cleanedSongIds = st.songIds.filter(sId => sId !== id);
        try {
          await updateDoc(doc(db, 'groups', st.groupId || groupId, 'setlists', st.id), { songIds: cleanedSongIds });
        } catch (e) {
          const msg = getFirestoreWriteErrorMessage(e);
          if (msg) showNotification(msg, 'error', 5500);
          console.warn('Cleaned deleted song from setlist locally:', st.id, e);
        }
      }
    }
  }, [selectedSong?.id, songs, currentGroup?.id, showNotification]);

  const [pendingLinkedBpmConflict, setPendingLinkedBpmConflict] = useState<PendingLinkedBpmConflict | null>(null);

  const commitLinkSongs = useCallback(async (allMerged: string[], resolvedBpm: number | null) => {
    const mergedSet = new Set(allMerged);
    const nextUpdatedAt = new Date().toISOString();
    const bpmPatch = resolvedBpm !== null ? { bpm: resolvedBpm, tempo: resolvedBpm } : {};

    const nextSongs = songsRef.current.map((s) => {
      if (!mergedSet.has(s.id)) return s;
      return {
        ...s,
        linkedSongIds: allMerged.filter((id) => id !== s.id),
        ...bpmPatch,
        updatedAt: nextUpdatedAt
      };
    });
    songsRef.current = nextSongs;
    setSongs(nextSongs);

    setSelectedSong((prev) => {
      if (!prev || !mergedSet.has(prev.id)) return prev;
      return {
        ...prev,
        linkedSongIds: allMerged.filter((id) => id !== prev.id),
        ...bpmPatch,
        updatedAt: nextUpdatedAt
      };
    });

    const fallbackGroupId =
      allMerged.map((id) => nextSongs.find((s) => s.id === id)?.groupId).find(Boolean) ||
      currentGroup?.id;

    try {
      for (const sId of allMerged) {
        const songSnap = nextSongs.find((s) => s.id === sId);
        const targetGroupId = songSnap?.groupId || fallbackGroupId;
        if (!targetGroupId) continue;
        const linksForSong = allMerged.filter((id) => id !== sId);
        if (songSnap) {
          notifyLocalEntityMutation({
            entityType: 'song',
            action: 'upsert',
            id: sId,
            groupId: targetGroupId,
            song: songSnap,
            timestamp: Date.parse(nextUpdatedAt) || Date.now()
          });
        }
        await updateDoc(doc(db, 'groups', targetGroupId, 'songs', sId), {
          linkedSongIds: linksForSong,
          ...bpmPatch,
          updatedAt: serverTimestamp()
        });
      }
    } catch (e) {
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) {
        showNotification(msg, 'error', 5500);
        console.warn('Updated links locally:', e);
        return;
      }
      console.warn('Updated links locally:', e);
    }

    showNotification(
      resolvedBpm !== null
        ? `Chants liés · BPM ${resolvedBpm} appliqué`
        : 'Enregistré'
    );
  }, [currentGroup?.id, showNotification]);

  const linkSongs = useCallback(async (songId1: string, songId2: string): Promise<boolean> => {
    if (blockIfGuest()) return false;
    if (!songId1 || !songId2 || songId1 === songId2) return false;

    const currentSongs = songsRef.current;
    const song1 = currentSongs.find((s) => s.id === songId1);
    const song2 = currentSongs.find((s) => s.id === songId2);
    if (!song1 || !song2) return false;

    const allMerged = collectLinkedGroupIds(currentSongs, [songId1, songId2]);
    const resolution = analyzeLinkedBpmMerge(currentSongs, allMerged);

    if (resolution.status === 'conflict') {
      setPendingLinkedBpmConflict({
        songId1,
        songId2,
        mergedIds: allMerged,
        options: resolution.options
      });
      return false;
    }

    await commitLinkSongs(allMerged, resolution.status === 'auto' ? resolution.bpm : null);
    return true;
  }, [blockIfGuest, songsRef, commitLinkSongs]);

  const resolveLinkedBpmConflict = useCallback(async (selectedBpm: number) => {
    if (blockIfGuest()) return;
    if (!pendingLinkedBpmConflict) return;
    const clamped = Math.max(30, Math.min(260, Math.round(selectedBpm)));
    const { mergedIds } = pendingLinkedBpmConflict;
    setPendingLinkedBpmConflict(null);
    await commitLinkSongs(mergedIds, clamped);
  }, [blockIfGuest, pendingLinkedBpmConflict, commitLinkSongs]);

  const cancelLinkedBpmConflict = useCallback(() => {
    setPendingLinkedBpmConflict(null);
  }, []);

  const unlinkSongs = useCallback(async (songId1: string, songId2: string) => {
    if (blockIfGuest()) return;
    if (!songId1 || !songId2 || songId1 === songId2) return;

    setSongs(prev => {
      const song1 = prev.find(s => s.id === songId1);
      const peersOf1 = new Set<string>([songId1, ...(song1?.linkedSongIds || [])]);

      return prev.map(s => {
        if (peersOf1.has(s.id)) {
          const newLinks = (s.linkedSongIds || []).filter(id => id !== songId2);
          return { ...s, linkedSongIds: newLinks };
        }
        if (s.id === songId2) {
          const newLinks = (s.linkedSongIds || []).filter(id => !peersOf1.has(id));
          return { ...s, linkedSongIds: newLinks };
        }
        return s;
      });
    });

    setSelectedSong(prev => {
      if (!prev) return null;
      const song1 = songs.find(s => s.id === songId1);
      const peersOf1 = new Set<string>([songId1, ...(song1?.linkedSongIds || [])]);
      if (peersOf1.has(prev.id)) {
        return {
          ...prev,
          linkedSongIds: (prev.linkedSongIds || []).filter(id => id !== songId2)
        };
      }
      if (prev.id === songId2) {
        return {
          ...prev,
          linkedSongIds: (prev.linkedSongIds || []).filter(id => !peersOf1.has(id))
        };
      }
      return prev;
    });

    try {
      const song1 = songs.find(s => s.id === songId1);
      const song2 = songs.find(s => s.id === songId2);
      const groupId = song1?.groupId || song2?.groupId || currentGroup?.id;
      if (groupId) {
        const peersOf1 = new Set<string>([songId1, ...(song1?.linkedSongIds || [])]);

        if (song1) {
          const newLinks1 = (song1.linkedSongIds || []).filter(id => id !== songId2);
          await updateDoc(doc(db, 'groups', groupId, 'songs', songId1), { linkedSongIds: newLinks1, updatedAt: serverTimestamp() });
        }

        if (song2) {
          const newLinks2 = (song2.linkedSongIds || []).filter(id => !peersOf1.has(id));
          await updateDoc(doc(db, 'groups', groupId, 'songs', songId2), { linkedSongIds: newLinks2, updatedAt: serverTimestamp() });
        }

        for (const peerId of peersOf1) {
          if (peerId !== songId1 && peerId !== songId2) {
            const peer = songs.find(s => s.id === peerId);
            if (peer && (peer.linkedSongIds || []).includes(songId2)) {
              const peerLinks = (peer.linkedSongIds || []).filter(id => id !== songId2);
              await updateDoc(doc(db, 'groups', groupId, 'songs', peerId), { linkedSongIds: peerLinks, updatedAt: serverTimestamp() });
            }
          }
        }
      }
    } catch (e) {
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) {
        showNotification(msg, 'error', 5500);
        console.warn('Unlinked songs locally:', e);
        return;
      }
      console.warn('Unlinked songs locally:', e);
    }

    showNotification({ title: 'Dissocié', type: 'info' });
  }, [songs, currentGroup?.id, showNotification]);

  const createLanguageVersion = useCallback(async (sourceSongId: string, targetLanguage: string, customTitle?: string, customArtist?: string) => {
    if (blockIfGuest()) return '';
    const sourceSong = songs.find(s => s.id === sourceSongId);
    if (!sourceSong) throw new Error('Source song not found');

    const resolvedArtist = customArtist?.trim() || sourceSong.artist;
    const isDifferentArtist = Boolean(customArtist?.trim() && customArtist.trim().toLowerCase() !== (sourceSong.artist || '').toLowerCase());
    const defaultSuffix = isDifferentArtist ? customArtist!.trim() : targetLanguage;
    const newTitle = customTitle?.trim() || (isDifferentArtist ? sourceSong.title : `${sourceSong.title} - ${targetLanguage}`);
    const newSongData: Omit<Song, 'id' | 'groupId' | 'createdAt' | 'updatedAt'> = {
      title: newTitle,
      artist: resolvedArtist,
      key: sourceSong.key,
      tempo: sourceSong.tempo,
      timeSignature: sourceSong.timeSignature,
      duration: sourceSong.duration,
      durationMode: sourceSong.durationMode,
      capo: sourceSong.capo,
      tags: sourceSong.tags ? [...sourceSong.tags] : [],
      language: targetLanguage,
      linkedSongIds: [sourceSongId, ...(sourceSong.linkedSongIds || []).filter(id => id !== sourceSongId)],
      notes: sourceSong.notes ? `Version ${defaultSuffix}. ${sourceSong.notes}` : `Version ${defaultSuffix}`,
      contentChordPro: sourceSong.contentChordPro
    };

    const newId = await createSong(newSongData);

    await linkSongs(sourceSongId, newId);
    if (sourceSong.linkedSongIds && sourceSong.linkedSongIds.length > 0) {
      for (const linkedId of sourceSong.linkedSongIds) {
        await linkSongs(linkedId, newId);
      }
    }

    showNotification('Enregistré');

    return newId;
  }, [songs, createSong, linkSongs, showNotification]);

  // Setlist Actions (scopées dans /groups/{groupId}/setlists)
  const createSetlist = useCallback(async (setlistData: Omit<Setlist, 'id' | 'groupId' | 'createdAt'>) => {
    if (blockIfGuest()) return '';
    const groupId = currentGroup?.id;
    if (!groupId) {
      showNotification('Aucun espace actif sélectionné', 'error');
      return '';
    }
    const newId = 'setlist_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const newSetlist: Setlist = {
      ...setlistData,
      id: newId,
      groupId,
      createdAt: new Date().toISOString()
    };

    setlistsRef.current = [newSetlist, ...setlistsRef.current.filter(st => st.id !== newId)];
    setSetlists(prev => [newSetlist, ...prev]);
    setSelectedSetlist(newSetlist);
    notifyLocalEntityMutation({
      entityType: 'setlist',
      action: 'upsert',
      id: newId,
      groupId,
      setlist: newSetlist,
      timestamp: Date.now()
    });

    showNotification('Enregistré');

    try {
      await setDoc(doc(db, 'groups', groupId, 'setlists', newId), stripUndefined({ ...newSetlist, createdAt: serverTimestamp() }));
    } catch (e) {
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      console.warn('Saved setlist locally:', e);
    }

    return newId;
  }, [currentGroup?.id, showNotification]);

  const updateSetlist = useCallback(async (id: string, setlistData: Partial<Setlist>, options?: { silent?: boolean }) => {
    if (blockIfGuest()) return;
    const prevSetlistsSnapshot = setlistsRef.current;
    const prevSetlist = prevSetlistsSnapshot.find(st => st.id === id) || setlists.find(st => st.id === id);
    const prevAssignmentsSnapshot = planningAssignments;
    const groupId = prevSetlist?.groupId || currentGroup?.id;
    if (!groupId) return;

    const cleanSetlistData: Partial<Setlist> = { ...setlistData };
    if ('directorUid' in cleanSetlistData) {
      cleanSetlistData.directorUid = cleanSetlistData.directorUid
        ? String(cleanSetlistData.directorUid).trim().slice(0, 128)
        : null;
    }
    if ('directorName' in cleanSetlistData) {
      cleanSetlistData.directorName = cleanSetlistData.directorName
        ? String(cleanSetlistData.directorName).trim().slice(0, 120)
        : null;
    }

    const nextSetlists = prevSetlistsSnapshot.map(st => st.id === id ? { ...st, ...cleanSetlistData } : st);
    setlistsRef.current = nextSetlists;
    setSetlists(prev => prev.map(st => st.id === id ? { ...st, ...cleanSetlistData } : st));
    setSelectedSetlist(prev => prev?.id === id ? { ...prev, ...cleanSetlistData } : prev);
    const updatedSetlistSnapshot = nextSetlists.find(st => st.id === id);
    if (updatedSetlistSnapshot) {
      notifyLocalEntityMutation({
        entityType: 'setlist',
        action: 'upsert',
        id,
        groupId,
        setlist: { ...updatedSetlistSnapshot, updatedAt: new Date().toISOString() } as Setlist,
        timestamp: Date.now()
      });
    }

    // Sync setlist rename / date changes to linked Louange & Répétition planning assignments
    const renamedTitle = typeof setlistData.name === 'string' ? setlistData.name.trim().slice(0, 200) : undefined;
    const linkedLouangeIds = renamedTitle
      ? planningAssignments
          .filter(a => normalizePlanningEventType(a.eventType) !== 'repetition' && (a.setlistId === id || a.id === id))
          .map(a => a.id)
      : [];
    const childRehearsals = renamedTitle
      ? findLinkedRehearsalAssignments(planningAssignments, [id, ...linkedLouangeIds])
      : [];

    if (renamedTitle && (linkedLouangeIds.length > 0 || childRehearsals.length > 0)) {
      const louangeIdSet = new Set(linkedLouangeIds);
      const childIdSet = new Set(childRehearsals.map(c => c.id));
      const updatedBy = currentUser?.uid || null;
      const updatedByName = currentUser?.displayName ? currentUser.displayName.slice(0, 120) : null;

      setPlanningAssignments(prev =>
        prev.map(a => {
          if (louangeIdSet.has(a.id)) {
            const shouldRenameTitle = !prevSetlist?.name || a.title === prevSetlist.name;
            return {
              ...a,
              setlistName: renamedTitle,
              ...(shouldRenameTitle ? { title: renamedTitle } : {})
            };
          }
          if (childIdSet.has(a.id)) {
            const parent = prev.find(p => p.id === a.parentAssignmentId || (louangeIdSet.has(p.id) && p.setlistId === id));
            const nextParentTitle = parent
              ? (!prevSetlist?.name || parent.title === prevSetlist.name ? renamedTitle : parent.title)
              : renamedTitle;
            const patch = buildLinkedRehearsalSyncPatch({
              title: nextParentTitle,
              setlistId: id,
              setlistName: renamedTitle,
              slots: parent?.slots || a.slots
            });
            return { ...a, ...patch };
          }
          return a;
        })
      );

      for (const a of planningAssignments) {
        if (louangeIdSet.has(a.id)) {
          const shouldRenameTitle = !prevSetlist?.name || a.title === prevSetlist.name;
          updateDoc(doc(db, 'groups', groupId, 'planning_assignments', a.id), {
            setlistName: renamedTitle,
            ...(shouldRenameTitle ? { title: renamedTitle } : {}),
            updatedBy,
            updatedByName,
            updatedAt: serverTimestamp()
          }).catch((err: any) => {
            const msg = getFirestoreWriteErrorMessage(err);
            if (msg) showNotification(msg, 'error', 5500);
            if (err?.code === 'permission-denied') {
              logFirestoreError(err, OperationType.UPDATE, `groups/${groupId}/planning_assignments/${a.id}`);
            }
          });
        } else if (childIdSet.has(a.id)) {
          const parent = planningAssignments.find(p => p.id === a.parentAssignmentId || (louangeIdSet.has(p.id) && p.setlistId === id));
          const nextParentTitle = parent
            ? (!prevSetlist?.name || parent.title === prevSetlist.name ? renamedTitle : parent.title)
            : renamedTitle;
          const patch = buildLinkedRehearsalSyncPatch({
            title: nextParentTitle,
            setlistId: id,
            setlistName: renamedTitle,
            slots: parent?.slots || a.slots
          });
          updateDoc(doc(db, 'groups', groupId, 'planning_assignments', a.id), {
            ...patch,
            updatedBy,
            updatedByName,
            updatedAt: serverTimestamp()
          }).catch((err: any) => {
            const msg = getFirestoreWriteErrorMessage(err);
            if (msg) showNotification(msg, 'error', 5500);
            if (err?.code === 'permission-denied') {
              logFirestoreError(err, OperationType.UPDATE, `groups/${groupId}/planning_assignments/${a.id}`);
            }
          });
        }
      }
    }

    if (!options?.silent) {
      showNotification('Enregistré');
    }

    try {
      const docRef = doc(db, 'groups', groupId, 'setlists', id);
      await updateDoc(docRef, stripUndefined(cleanSetlistData));
    } catch (e: any) {
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) {
        // Keep optimistic edits only while offline/unavailable; revert on real server errors.
        setlistsRef.current = prevSetlistsSnapshot;
        setSetlists(prevSetlistsSnapshot);
        if (prevSetlist) {
          setSelectedSetlist(prev => (prev?.id === id ? prevSetlist : prev));
        }
        if (renamedTitle && (linkedLouangeIds.length > 0 || childRehearsals.length > 0)) {
          setPlanningAssignments(prevAssignmentsSnapshot);
        }
        showNotification(msg, 'error', 5500);
      }
      if (e?.code === 'permission-denied') {
        logFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/setlists/${id}`);
      } else {
        console.warn('Updated setlist locally:', e);
      }
    }
  }, [setlists, currentGroup?.id, planningAssignments, currentUser?.uid, currentUser?.displayName, showNotification]);

  const deleteSetlist = useCallback(async (id: string) => {
    if (blockIfGuest()) return;
    const groupId = setlists.find(st => st.id === id)?.groupId || currentGroup?.id;

    try {
      const currentDeleted = new Set<string>(JSON.parse(localStorage.getItem('songbook_deleted_setlist_ids') || '[]'));
      currentDeleted.add(id);
      localStorage.setItem('songbook_deleted_setlist_ids', JSON.stringify(Array.from(currentDeleted)));
    } catch (e) {}

    setlistsRef.current = setlistsRef.current.filter(st => st.id !== id);
    setSetlists(prev => prev.filter(st => st.id !== id));
    if (selectedSetlist?.id === id) {
      setSelectedSetlist(null);
    }

    const referencingAssignments = planningAssignments.filter(
      a => a.setlistId === id || (Array.isArray(a.moments) && a.moments.some(m => m.setlistId === id))
    );
    if (referencingAssignments.length > 0) {
      const refIds = new Set(referencingAssignments.map(a => a.id));
      const updatedBy = currentUser?.uid || null;
      const updatedByName = currentUser?.displayName ? currentUser.displayName.slice(0, 120) : null;
      const computeCleanAssignmentAfterSetlistDelete = (a: PlanningAssignment) => {
        const nextMoments = removeSetlistFromDerouleMoments(a.moments, { setlistId: id });
        const nextPrimary = a.setlistId === id
          ? resolvePrimarySetlistFromDeroule(nextMoments)
          : { setlistId: a.setlistId ?? null, setlistName: a.setlistName ?? null };
        return { nextMoments, nextPrimary };
      };

      setPlanningAssignments(prev =>
        prev.map(a => {
          if (!refIds.has(a.id)) return a;
          const { nextMoments, nextPrimary } = computeCleanAssignmentAfterSetlistDelete(a);
          return {
            ...a,
            setlistId: nextPrimary.setlistId,
            setlistName: nextPrimary.setlistName,
            moments: nextMoments
          };
        })
      );
      if (groupId) {
        for (const a of referencingAssignments) {
          const { nextMoments, nextPrimary } = computeCleanAssignmentAfterSetlistDelete(a);
          updateDoc(doc(db, 'groups', groupId, 'planning_assignments', a.id), {
            setlistId: nextPrimary.setlistId,
            setlistName: nextPrimary.setlistName,
            moments: nextMoments,
            updatedBy,
            updatedByName,
            updatedAt: serverTimestamp()
          }).catch(() => {});
        }
      }
    }

    showNotification({ title: 'Supprimé', type: 'info' });

    deleteSetlistFromIndexedDB(id).catch(e => console.warn('Suppression setlist IndexedDB note:', e));
    if (groupId) {
      notifyLocalEntityMutation({
        entityType: 'setlist',
        action: 'delete',
        id,
        groupId,
        timestamp: Date.now()
      });
    }

    if (groupId) {
      try {
        await deleteDoc(doc(db, 'groups', groupId, 'setlists', id));
      } catch (e) {
        const msg = getFirestoreWriteErrorMessage(e);
        if (msg) showNotification(msg, 'error', 5500);
        console.warn('Deleted setlist locally:', e);
      }
    }
  }, [setlists, currentGroup?.id, selectedSetlist?.id, planningAssignments, currentUser?.uid, currentUser?.displayName, showNotification]);

  const updateSetlistSongOverride = useCallback(async (setlistId: string, songId: string, override: Partial<SetlistSongOverride>) => {
    if (blockIfGuest()) return;
    const prevSetlistsSnapshot = setlistsRef.current;
    const latestSetlist = prevSetlistsSnapshot.find(st => st.id === setlistId) || setlists.find(st => st.id === setlistId);
    const groupId = latestSetlist?.groupId || currentGroup?.id;
    if (!groupId) return;

    const activeUid = currentUser?.uid || auth.currentUser?.uid || null;
    const isSetlistDirector = Boolean(activeUid && latestSetlist?.directorUid && latestSetlist.directorUid === activeUid);
    if (!permissionsRef.current.canManageSetlists && !isSetlistDirector) {
      showNotification({ title: 'Action réservée au responsable ou directeur de la setlist', type: 'error' });
      return;
    }

    const cleanOverride: Partial<SetlistSongOverride> = { ...override };
    if ('leadUid' in cleanOverride) {
      cleanOverride.leadUid = cleanOverride.leadUid ? String(cleanOverride.leadUid).trim().slice(0, 128) : null;
    }
    if ('leadName' in cleanOverride) {
      cleanOverride.leadName = cleanOverride.leadName ? String(cleanOverride.leadName).trim().slice(0, 120) : null;
    }

    const storageKey = getPersonalSongStorageKey(songId, setlistId);
    const isKeyOverrideChange = 'key' in cleanOverride;
    if (isKeyOverrideChange) {
      const normalizedKey = cleanOverride.key ? normalizePersonalKeyValue(cleanOverride.key) : null;
      cleanOverride.key = normalizedKey;
      const nowTs = Date.now();
      cleanOverride.keyUpdatedAt = nowTs;
      cleanOverride.keyUpdatedByUid = activeUid;
      cleanOverride.keyUpdatedByName = currentUser?.displayName || null;
      recordSeenKeyVersion(storageKey, nowTs);
    }

    const buildMergedOverrides = (currentOverrides: Record<string, SetlistSongOverride> = {}) => {
      const nextEntry: SetlistSongOverride = { ...(currentOverrides[songId] || {}), ...cleanOverride };
      if (nextEntry.leadUid === null) delete nextEntry.leadUid;
      if (nextEntry.leadName === null) delete nextEntry.leadName;
      if (nextEntry.key === null || nextEntry.key === '') delete nextEntry.key;
      if (isKeyOverrideChange) delete nextEntry.transposeOffset;
      if ('sectionRepeats' in cleanOverride && (!cleanOverride.sectionRepeats || Object.keys(cleanOverride.sectionRepeats).length === 0)) {
        delete nextEntry.sectionRepeats;
      }
      if ('sectionStructure' in cleanOverride) {
        if (cleanOverride.sectionStructure === null || cleanOverride.sectionStructure === undefined) {
          delete nextEntry.sectionStructure;
        } else if (Array.isArray(cleanOverride.sectionStructure)) {
          nextEntry.sectionStructure = cleanOverride.sectionStructure.slice(0, 64);
        }
      }
      const newOverrides = { ...currentOverrides };
      if (Object.keys(nextEntry).length === 0) {
        delete newOverrides[songId];
      } else {
        newOverrides[songId] = stripUndefined(nextEntry);
      }
      return newOverrides;
    };

    const updatedOverrides = buildMergedOverrides(latestSetlist?.songOverrides || {});
    setlistsRef.current = prevSetlistsSnapshot.map(st =>
      st.id === setlistId ? { ...st, songOverrides: updatedOverrides } : st
    );
    setSetlists(prev => prev.map(st =>
      st.id === setlistId ? { ...st, songOverrides: buildMergedOverrides(st.songOverrides || {}) } : st
    ));

    if (selectedSetlist?.id === setlistId) {
      setSelectedSetlist(prev => {
        if (!prev) return null;
        return {
          ...prev,
          songOverrides: buildMergedOverrides(prev.songOverrides || {})
        };
      });
    }

    if (isKeyOverrideChange) {
      void resetPersonalModulationsForKeys([storageKey]);
    }

    const updatedOverrideSetlist = setlistsRef.current.find(st => st.id === setlistId);
    if (updatedOverrideSetlist) {
      notifyLocalEntityMutation({
        entityType: 'setlist',
        action: 'upsert',
        id: setlistId,
        groupId,
        setlist: { ...updatedOverrideSetlist, updatedAt: new Date().toISOString() } as Setlist,
        timestamp: Date.now()
      });
    }

    showNotification('Enregistré');

    try {
      const docRef = doc(db, 'groups', groupId, 'setlists', setlistId);
      await updateDoc(docRef, { songOverrides: stripUndefined(updatedOverrides) });
    } catch (e: any) {
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        setlistsRef.current = prevSetlistsSnapshot;
        setSetlists(prevSetlistsSnapshot);
        if (selectedSetlist?.id === setlistId && latestSetlist) {
          setSelectedSetlist(latestSetlist);
        }
        logFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/setlists/${setlistId}`);
        return;
      }
      console.warn('Updated setlist song override locally:', e);
    }
  }, [setlists, currentGroup?.id, selectedSetlist?.id, currentUser?.uid, currentUser?.displayName, showNotification, recordSeenKeyVersion, resetPersonalModulationsForKeys]);

  const removeSetlistSongOverride = useCallback(async (setlistId: string, songId: string) => {
    if (blockIfGuest()) return;
    const prevSetlistsSnapshot = setlistsRef.current;
    const latestSetlist = prevSetlistsSnapshot.find(st => st.id === setlistId) || setlists.find(st => st.id === setlistId);
    const groupId = latestSetlist?.groupId || currentGroup?.id;
    if (!groupId) return;

    const activeUid = currentUser?.uid || auth.currentUser?.uid || null;
    const isSetlistDirector = Boolean(activeUid && latestSetlist?.directorUid && latestSetlist.directorUid === activeUid);
    if (!permissionsRef.current.canManageSetlists && !isSetlistDirector) {
      showNotification({ title: 'Action réservée au responsable ou directeur de la setlist', type: 'error' });
      return;
    }

    const hadKeyOverride = Boolean(latestSetlist?.songOverrides?.[songId]?.key);
    const storageKey = getPersonalSongStorageKey(songId, setlistId);
    if (hadKeyOverride) {
      recordSeenKeyVersion(storageKey, Date.now());
    }

    const updatedOverrides: Record<string, SetlistSongOverride> = { ...(latestSetlist?.songOverrides || {}) };
    delete updatedOverrides[songId];

    setlistsRef.current = prevSetlistsSnapshot.map(st =>
      st.id === setlistId ? { ...st, songOverrides: updatedOverrides } : st
    );

    setSetlists(prev => prev.map(st => {
      if (st.id !== setlistId) return st;
      const currentOverrides = { ...(st.songOverrides || {}) };
      delete currentOverrides[songId];
      return { ...st, songOverrides: currentOverrides };
    }));

    if (selectedSetlist?.id === setlistId) {
      setSelectedSetlist(prev => {
        if (!prev) return null;
        const currentOverrides = { ...(prev.songOverrides || {}) };
        delete currentOverrides[songId];
        return { ...prev, songOverrides: currentOverrides };
      });
    }

    if (hadKeyOverride) {
      void resetPersonalModulationsForKeys([storageKey]);
    }

    showNotification({ title: 'Réinitialisé', type: 'info' });

    try {
      const docRef = doc(db, 'groups', groupId, 'setlists', setlistId);
      await updateDoc(docRef, { songOverrides: stripUndefined(updatedOverrides) });
    } catch (e: any) {
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      if (e?.code === 'permission-denied') {
        setlistsRef.current = prevSetlistsSnapshot;
        setSetlists(prevSetlistsSnapshot);
        if (selectedSetlist?.id === setlistId && latestSetlist) {
          setSelectedSetlist(latestSetlist);
        }
        logFirestoreError(e, OperationType.UPDATE, `groups/${groupId}/setlists/${setlistId}`);
        return;
      }
      console.warn('Removed setlist song override locally:', e);
    }
  }, [setlists, currentGroup?.id, selectedSetlist?.id, currentUser?.uid, showNotification, recordSeenKeyVersion, resetPersonalModulationsForKeys]);

  // Setlist History Actions (scopées dans /groups/{groupId}/setlist_history)
  const recordSetlistHistory = useCallback(async (recordData: Omit<SetlistHistoryRecord, 'id' | 'groupId' | 'createdAt'>) => {
    if (blockIfGuest()) return '';
    const groupId = currentGroup?.id;
    if (!groupId) return '';
    const newId = 'history_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const newRecord: SetlistHistoryRecord = {
      ...recordData,
      id: newId,
      groupId,
      createdAt: new Date().toISOString()
    };

    setSetlistHistory(prev => [newRecord, ...prev]);

    try {
      await setDoc(doc(db, 'groups', groupId, 'setlist_history', newId), stripUndefined({ ...newRecord, createdAt: serverTimestamp() }));
    } catch (e) {
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      console.warn('Saved setlist history locally:', e);
    }

    return newId;
  }, [currentGroup?.id, showNotification]);

  const updateSetlistHistory = useCallback(async (id: string, recordData: Partial<SetlistHistoryRecord>) => {
    if (blockIfGuest()) return;
    const groupId = setlistHistory.find(h => h.id === id)?.groupId || currentGroup?.id;
    if (!groupId) return;

    setSetlistHistory(prev => prev.map(item => item.id === id ? { ...item, ...recordData } : item));

    try {
      const docRef = doc(db, 'groups', groupId, 'setlist_history', id);
      await updateDoc(docRef, stripUndefined(recordData));
    } catch (e) {
      const msg = getFirestoreWriteErrorMessage(e);
      if (msg) showNotification(msg, 'error', 5500);
      console.warn('Updated setlist history locally:', e);
    }
  }, [setlistHistory, currentGroup?.id, showNotification]);

  const deleteSetlistHistory = useCallback(async (id: string) => {
    if (blockIfGuest()) return;
    const groupId = setlistHistory.find(h => h.id === id)?.groupId || currentGroup?.id;

    try {
      const currentDeleted = new Set<string>(JSON.parse(localStorage.getItem('songbook_deleted_history_ids') || '[]'));
      currentDeleted.add(id);
      localStorage.setItem('songbook_deleted_history_ids', JSON.stringify(Array.from(currentDeleted)));
    } catch (e) {}

    setSetlistHistory(prev => prev.filter(item => item.id !== id));

    if (groupId) {
      try {
        await deleteDoc(doc(db, 'groups', groupId, 'setlist_history', id));
      } catch (e) {
        const msg = getFirestoreWriteErrorMessage(e);
        if (msg) showNotification(msg, 'error', 5500);
        console.warn('Deleted setlist history locally:', e);
      }
    }
  }, [setlistHistory, currentGroup?.id, showNotification]);

  return {
    createSong,
    importSong,
    updateSong,
    autoDetectSongLanguages,
    deleteSong,
    linkSongs,
    unlinkSongs,
    pendingLinkedBpmConflict,
    resolveLinkedBpmConflict,
    cancelLinkedBpmConflict,
    createLanguageVersion,
    createSetlist,
    updateSetlist,
    deleteSetlist,
    updateSetlistSongOverride,
    removeSetlistSongOverride,
    recordSetlistHistory,
    updateSetlistHistory,
    deleteSetlistHistory,
  };
}
