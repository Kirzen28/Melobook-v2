import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { useApp } from './AppContext';
import { auth, db, deleteDoc, doc, serverTimestamp, setDoc } from '../firebase';
import { stripUndefined } from './appContextShared';
import { Setlist, Song } from '../types';
import {
  buildMelobookBundle,
  buildSyncDigest,
  computeDeltaOps,
  createShortId,
  encodeQrFrames,
  getOrCreateDeviceId,
  LocalPeerInfo,
  MelobookBundle,
  mergeDeltaOps,
  parseMelobookBundle,
  StageCuePayload,
  SyncConflict,
  SyncDeltaOp,
  SyncEnvelope,
  SyncRole,
  SyncTombstone
} from '../utils/localSyncProtocol';
import { LocalWebRtcHub, WebRtcConnectionState } from '../utils/webrtcLocalTransport';
import {
  applyRemoteMergeBatch,
  LocalEntityMutationEvent,
  registerLocalMutationListener
} from '../utils/localSyncBridge';
import {
  deleteSetlistFromIndexedDB,
  deleteSongFromIndexedDB,
  enqueueOfflineSyncOp,
  getOfflineSyncQueue,
  getSyncTombstones,
  removeOfflineSyncOp,
  saveSetlistToIndexedDB,
  saveSongToIndexedDB,
  saveSyncTombstones
} from '../utils/indexedDB';
import {
  applyRemotePresentationState,
  registerPresentationRelayHook
} from '../utils/presentationUtils';
import { useWakeLock } from '../hooks/useWakeLock';
import { safeStorageGet, safeStorageSet } from '../utils/safeStorage';

type StageCueListener = (cue: StageCuePayload) => void;

export interface LocalSyncContextValue {
  isPanelOpen: boolean;
  setIsPanelOpen: (open: boolean) => void;
  initialPanelTab: 'live' | 'qr' | 'file';
  openSyncPanel: (tab?: 'live' | 'qr' | 'file') => void;
  deviceId: string;
  deviceName: string;
  setDeviceName: (name: string) => void;
  role: SyncRole;
  setRole: (role: SyncRole) => void;
  followLeader: boolean;
  setFollowLeader: (follow: boolean) => void;
  connectionState: WebRtcConnectionState;
  statusMessage: string;
  roomId: string;
  peers: LocalPeerInfo[];
  offerQrData: string;
  answerQrData: string;
  conflicts: SyncConflict[];
  pendingQueueCount: number;
  lastLocalSyncAt: number | null;
  createRoomOffer: () => Promise<void>;
  acceptRoomOffer: (rawOfferQr: string) => Promise<void>;
  finalizeRoomWithAnswer: (rawAnswerQr: string) => Promise<void>;
  disconnectRoom: () => void;
  triggerDigestExchange: () => void;
  emitStageCue: (cue: StageCuePayload) => void;
  subscribeStageCue: (listener: StageCueListener) => () => void;
  resolveConflict: (conflictId: string, action: 'keep_local' | 'use_remote' | 'duplicate') => Promise<void>;
  flushOfflineQueueNow: () => Promise<number>;
  buildBundle: (scope: 'setlist' | 'recent' | 'all', setlistId?: string | null) => MelobookBundle;
  generateQrFrames: (scope: 'setlist' | 'recent' | 'all', setlistId?: string | null) => Promise<string[]>;
  importBundleJson: (rawJson: string) => Promise<{ applied: number; conflicts: number }>;
  shareOrDownloadBundle: (scope: 'setlist' | 'recent' | 'all', setlistId?: string | null) => Promise<'shared' | 'downloaded'>;
}

const LocalSyncContext = createContext<LocalSyncContextValue | null>(null);

const DEVICE_NAME_KEY = 'melobook_local_sync_device_name';
const ROLE_KEY = 'melobook_local_sync_role';

function getDefaultDeviceName(displayName?: string | null): string {
  if (displayName && displayName.trim()) return displayName.trim().slice(0, 24);
  if (typeof navigator !== 'undefined') {
    const ua = navigator.userAgent;
    if (/iPad/i.test(ua)) return 'iPad';
    if (/iPhone/i.test(ua)) return 'iPhone';
    if (/Android/i.test(ua)) return 'Android';
    if (/Mac/i.test(ua)) return 'Mac';
    if (/Win/i.test(ua)) return 'PC';
  }
  return 'Appareil';
}

export const LocalSyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentGroup,
    currentUser,
    isGuest,
    isOnline,
    songs,
    setlists,
    selectedSetlist,
    showNotification,
    createSong
  } = useApp();

  const deviceId = useMemo(() => getOrCreateDeviceId(), []);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [initialPanelTab, setInitialPanelTab] = useState<'live' | 'qr' | 'file'>('live');
  const [deviceName, setDeviceNameState] = useState<string>(() => {
    try {
      const saved = safeStorageGet(DEVICE_NAME_KEY);
      if (saved) return saved.slice(0, 24);
    } catch {}
    return getDefaultDeviceName(currentUser?.displayName);
  });
  const [role, setRoleState] = useState<SyncRole>(() => {
    try {
      const saved = safeStorageGet(ROLE_KEY);
      if (saved === 'leader' || saved === 'musician' || saved === 'regie') return saved;
    } catch {}
    return 'musician';
  });
  const [followLeader, setFollowLeader] = useState(true);
  const [connectionState, setConnectionState] = useState<WebRtcConnectionState>('idle');
  const [statusMessage, setStatusMessage] = useState('Prêt pour la synchronisation locale');
  const [roomId, setRoomId] = useState('');
  const [peers, setPeers] = useState<LocalPeerInfo[]>([]);
  const [offerQrData, setOfferQrData] = useState('');
  const [answerQrData, setAnswerQrData] = useState('');
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [pendingQueueCount, setPendingQueueCount] = useState(0);
  const [lastLocalSyncAt, setLastLocalSyncAt] = useState<number | null>(null);

  const songsRef = useRef<Song[]>(songs);
  const setlistsRef = useRef<Setlist[]>(setlists);
  const groupIdRef = useRef<string>(currentGroup?.id || 'default-group');
  const roleRef = useRef<SyncRole>(role);
  const followLeaderRef = useRef<boolean>(followLeader);
  const isOnlineRef = useRef<boolean>(isOnline);
  const isGuestRef = useRef<boolean>(isGuest);
  const tombstonesRef = useRef<SyncTombstone[]>([]);
  const seenMsgIdsRef = useRef<string[]>([]);
  const seenMsgSetRef = useRef<Set<string>>(new Set());
  const stageListenersRef = useRef<Set<StageCueListener>>(new Set());
  const hubRef = useRef<LocalWebRtcHub | null>(null);
  const isFlushingRef = useRef(false);

  songsRef.current = songs;
  setlistsRef.current = setlists;
  groupIdRef.current = currentGroup?.id || 'default-group';
  roleRef.current = role;
  followLeaderRef.current = followLeader;
  isOnlineRef.current = isOnline;
  isGuestRef.current = isGuest;

  // Keep screen awake during active local P2P session (especially critical on iOS Safari)
  useWakeLock(connectionState === 'connected' || peers.length > 0);

  const openSyncPanel = useCallback((tab: 'live' | 'qr' | 'file' = 'live') => {
    setInitialPanelTab(tab);
    setIsPanelOpen(true);
  }, []);

  const setDeviceName = useCallback((name: string) => {
    const safe = (name || '').trim().slice(0, 24) || 'Appareil';
    setDeviceNameState(safe);
    try {
      safeStorageSet(DEVICE_NAME_KEY, safe);
    } catch {}
    hubRef.current?.setLocalProfile(safe, roleRef.current);
  }, []);

  const setRole = useCallback((nextRole: SyncRole) => {
    setRoleState(nextRole);
    try {
      safeStorageSet(ROLE_KEY, nextRole);
    } catch {}
    hubRef.current?.setLocalProfile(deviceName, nextRole);
  }, [deviceName]);

  const markMsgSeen = useCallback((msgId: string): boolean => {
    if (!msgId) return false;
    if (seenMsgSetRef.current.has(msgId)) return true;
    seenMsgSetRef.current.add(msgId);
    seenMsgIdsRef.current.push(msgId);
    if (seenMsgIdsRef.current.length > 400) {
      const oldest = seenMsgIdsRef.current.shift();
      if (oldest) seenMsgSetRef.current.delete(oldest);
    }
    return false;
  }, []);

  // Load tombstones & queue count when group changes
  const refreshQueueCount = useCallback(async () => {
    try {
      const q = await getOfflineSyncQueue(groupIdRef.current);
      setPendingQueueCount(q.length);
    } catch {
      setPendingQueueCount(0);
    }
  }, []);

  useEffect(() => {
    const gid = currentGroup?.id || 'default-group';
    getSyncTombstones(gid).then((list) => {
      tombstonesRef.current = list;
    }).catch(() => {});
    refreshQueueCount();
  }, [currentGroup?.id, refreshQueueCount]);

  // Apply incoming delta operations cleanly into IndexedDB, offline queue (if offline), and AppContext state
  const applyDeltaOps = useCallback(async (
    ops: SyncDeltaOp[],
    queueForFirestore: boolean
  ): Promise<{ applied: number; conflicts: number }> => {
    if (!Array.isArray(ops) || ops.length === 0) return { applied: 0, conflicts: 0 };
    const gid = groupIdRef.current;

    const merged = mergeDeltaOps(
      songsRef.current,
      setlistsRef.current,
      tombstonesRef.current,
      ops,
      deviceId,
      gid
    );

    if (merged.newTombstones.length > 0) {
      const byKey = new Map(tombstonesRef.current.map((t) => [`${t.entityType}:${t.id}`, t]));
      for (const nt of merged.newTombstones) {
        byKey.set(`${nt.entityType}:${nt.id}`, nt);
      }
      tombstonesRef.current = Array.from(byKey.values()).slice(-500);
      saveSyncTombstones(gid, tombstonesRef.current).catch(() => {});
    }

    if (merged.appliedCount > 0) {
      applyRemoteMergeBatch({
        upsertedSongs: merged.upsertedSongs,
        deletedSongIds: merged.deletedSongIds,
        upsertedSetlists: merged.upsertedSetlists,
        deletedSetlistIds: merged.deletedSetlistIds
      });

      // Persist immediately in IndexedDB
      await Promise.all([
        ...merged.upsertedSongs.map((s) => saveSongToIndexedDB(s).catch(() => {})),
        ...merged.deletedSongIds.map((id) => deleteSongFromIndexedDB(id).catch(() => {})),
        ...merged.upsertedSetlists.map((st) => saveSetlistToIndexedDB(st).catch(() => {})),
        ...merged.deletedSetlistIds.map((id) => deleteSetlistFromIndexedDB(id).catch(() => {}))
      ]);

      // Queue for Firestore push when online (or right now if already online)
      if (queueForFirestore && !isGuestRef.current) {
        for (const s of merged.upsertedSongs) {
          await enqueueOfflineSyncOp({
            id: `song:${s.id}`,
            entityType: 'song',
            entityId: s.id,
            groupId: gid,
            action: 'upsert',
            timestamp: Date.now(),
            deviceId,
            payload: s
          }).catch(() => {});
        }
        for (const id of merged.deletedSongIds) {
          await enqueueOfflineSyncOp({
            id: `song:${id}`,
            entityType: 'song',
            entityId: id,
            groupId: gid,
            action: 'delete',
            timestamp: Date.now(),
            deviceId
          }).catch(() => {});
        }
        for (const st of merged.upsertedSetlists) {
          await enqueueOfflineSyncOp({
            id: `setlist:${st.id}`,
            entityType: 'setlist',
            entityId: st.id,
            groupId: gid,
            action: 'upsert',
            timestamp: Date.now(),
            deviceId,
            payload: st
          }).catch(() => {});
        }
        for (const id of merged.deletedSetlistIds) {
          await enqueueOfflineSyncOp({
            id: `setlist:${id}`,
            entityType: 'setlist',
            entityId: id,
            groupId: gid,
            action: 'delete',
            timestamp: Date.now(),
            deviceId
          }).catch(() => {});
        }
        await refreshQueueCount();
      }
      setLastLocalSyncAt(Date.now());
    }

    if (merged.conflicts.length > 0) {
      setConflicts((prev) => {
        const existingIds = new Set(prev.map((c) => c.id));
        const additions = merged.conflicts.filter((c) => !existingIds.has(c.id));
        return [...additions, ...prev].slice(0, 20);
      });
    }

    return { applied: merged.appliedCount, conflicts: merged.conflicts.length };
  }, [deviceId, refreshQueueCount]);

  // Flush offline queue to Firestore once back online
  const flushOfflineQueueNow = useCallback(async (): Promise<number> => {
    if (isFlushingRef.current || !isOnlineRef.current || isGuestRef.current || !auth.currentUser) {
      return 0;
    }
    const gid = groupIdRef.current;
    if (!gid || gid === 'default-group') return 0;

    isFlushingRef.current = true;
    let flushed = 0;
    try {
      const queue = await getOfflineSyncQueue(gid);
      if (queue.length === 0) return 0;

      for (const entry of queue) {
        const collectionName = entry.entityType === 'song' ? 'songs' : 'setlists';
        const ref = doc(db, 'groups', gid, collectionName, entry.entityId);
        try {
          if (entry.action === 'delete') {
            await deleteDoc(ref);
          } else if (entry.payload) {
            await setDoc(ref, stripUndefined({
              ...entry.payload,
              groupId: gid,
              updatedAt: serverTimestamp()
            }), { merge: true });
          }
          await removeOfflineSyncOp(entry.id);
          flushed++;
        } catch (err: unknown) {
          const code = (err as { code?: string })?.code;
          if (code === 'unavailable') {
            // Still offline, stop flushing for now
            break;
          }
          // Skip permanently rejected entries so queue doesn't jam
          console.warn('[LocalSync] Impossible d’envoyer une entrée en attente:', entry.id, err);
        }
      }
      await refreshQueueCount();
      if (flushed > 0) {
        showNotification({
          title: 'Synchronisation cloud terminée',
          message: `${flushed} modification(s) locale(s) envoyée(s) vers le serveur.`,
          type: 'success'
        });
      }
    } finally {
      isFlushingRef.current = false;
    }
    return flushed;
  }, [refreshQueueCount, showNotification]);

  useEffect(() => {
    if (isOnline && !isGuest && currentUser && pendingQueueCount > 0) {
      const timer = window.setTimeout(() => {
        flushOfflineQueueNow().catch(() => {});
      }, 1800);
      return () => window.clearTimeout(timer);
    }
  }, [isOnline, isGuest, currentUser, pendingQueueCount, flushOfflineQueueNow]);

  // Send digest to a peer or all peers
  const sendDigest = useCallback((targetPeerId?: string) => {
    const hub = hubRef.current;
    if (!hub) return;
    const digest = buildSyncDigest(songsRef.current, setlistsRef.current, tombstonesRef.current);
    const envelope: SyncEnvelope = {
      msgId: createShortId('dig'),
      roomId: hub.getRoomId(),
      senderId: deviceId,
      ts: Date.now(),
      kind: 'data:digest',
      digest
    };
    if (targetPeerId) hub.sendToPeer(targetPeerId, envelope, 'data');
    else hub.broadcast(envelope, 'data');
  }, [deviceId]);

  const handleEnvelope = useCallback((envelope: SyncEnvelope, fromPeerId: string) => {
    if (markMsgSeen(envelope.msgId)) return;
    const hub = hubRef.current;

    if (envelope.kind === 'peer:hello') {
      // Automatically exchange digest once peer identifies itself
      sendDigest(fromPeerId);
      return;
    }

    if (envelope.kind === 'data:digest') {
      const ops = computeDeltaOps(
        songsRef.current,
        setlistsRef.current,
        tombstonesRef.current,
        envelope.digest,
        deviceId
      );
      if (ops.length > 0 && hub) {
        hub.sendToPeer(
          fromPeerId,
          {
            msgId: createShortId('del'),
            roomId: hub.getRoomId(),
            senderId: deviceId,
            ts: Date.now(),
            kind: 'data:delta',
            ops
          },
          'data'
        );
      }
      return;
    }

    if (envelope.kind === 'data:delta') {
      applyDeltaOps(envelope.ops, true).then((res) => {
        if (res.applied > 0) {
          showNotification({
            title: 'Sync locale',
            message: `${res.applied} modification(s) reçue(s)${res.conflicts > 0 ? ` · ${res.conflicts} conflit(s)` : ''}`,
            type: res.conflicts > 0 ? 'warning' : 'info'
          });
        }
        if (hub) {
          hub.sendToPeer(
            fromPeerId,
            {
              msgId: createShortId('ack'),
              roomId: hub.getRoomId(),
              senderId: deviceId,
              ts: Date.now(),
              kind: 'data:ack',
              ackMsgId: envelope.msgId,
              applied: res.applied
            },
            'data'
          );
        }
      }).catch(() => {});
      return;
    }

    if (envelope.kind === 'stage:cue') {
      if (!followLeaderRef.current) return;
      for (const listener of stageListenersRef.current) {
        try {
          listener(envelope.cue);
        } catch {}
      }
      return;
    }

    if (envelope.kind === 'projection:state') {
      applyRemotePresentationState(envelope.state);
    }
  }, [applyDeltaOps, deviceId, markMsgSeen, sendDigest, showNotification]);

  // Initialize WebRTC Hub once
  useEffect(() => {
    const hub = new LocalWebRtcHub(
      { peerId: deviceId, name: deviceName, role, connectedAt: Date.now() },
      {
        onEnvelope: handleEnvelope,
        onPeersChange: (nextPeers) => {
          setPeers(nextPeers);
          if (nextPeers.length > 0 && hubRef.current) {
            setRoomId(hubRef.current.getRoomId());
          }
        },
        onStateChange: (nextState, msg) => {
          setConnectionState(nextState);
          if (msg) setStatusMessage(msg);
          if (nextState === 'connected') {
            setAnswerQrData('');
            setOfferQrData('');
          }
        }
      }
    );
    hubRef.current = hub;
    return () => {
      hub.dispose();
      hubRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceId]);

  // Keep hub callbacks fresh without recreating connections
  useEffect(() => {
    if (hubRef.current) {
      hubRef.current.setLocalProfile(deviceName, role);
    }
  }, [deviceName, role]);

  // Relay local presentation updates to connected peers (without echoing remote ones)
  useEffect(() => {
    registerPresentationRelayHook((state) => {
      const hub = hubRef.current;
      if (!hub || hub.getConnectedPeers().length === 0) return;
      hub.broadcast(
        {
          msgId: createShortId('proj'),
          roomId: hub.getRoomId(),
          senderId: deviceId,
          ts: Date.now(),
          kind: 'projection:state',
          state
        },
        'live'
      );
    });
    return () => registerPresentationRelayHook(null);
  }, [deviceId]);

  // Relay local song/setlist edits to connected peers and IndexedDB offline queue
  useEffect(() => {
    const onMutation = (ev: LocalEntityMutationEvent) => {
      const gid = ev.groupId || groupIdRef.current;
      if (ev.action === 'delete') {
        const tomb: SyncTombstone = {
          id: ev.id,
          entityType: ev.entityType,
          deletedAt: ev.timestamp,
          deviceId
        };
        tombstonesRef.current = [
          ...tombstonesRef.current.filter((t) => !(t.entityType === ev.entityType && t.id === ev.id)),
          tomb
        ].slice(-500);
        saveSyncTombstones(gid, tombstonesRef.current).catch(() => {});
      } else if (ev.entityType === 'song' && ev.song) {
        saveSongToIndexedDB(ev.song).catch(() => {});
      } else if (ev.entityType === 'setlist' && ev.setlist) {
        saveSetlistToIndexedDB(ev.setlist).catch(() => {});
      }

      if (!isOnlineRef.current && !isGuestRef.current) {
        enqueueOfflineSyncOp({
          id: `${ev.entityType}:${ev.id}`,
          entityType: ev.entityType,
          entityId: ev.id,
          groupId: gid,
          action: ev.action,
          timestamp: ev.timestamp,
          deviceId,
          payload: ev.entityType === 'song' ? ev.song : ev.setlist
        }).then(() => refreshQueueCount()).catch(() => {});
      }

      const hub = hubRef.current;
      if (hub && hub.getConnectedPeers().length > 0) {
        const op: SyncDeltaOp = {
          opId: createShortId('op'),
          entityType: ev.entityType,
          id: ev.id,
          action: ev.action,
          updatedAt: ev.timestamp,
          deviceId,
          rev: ev.timestamp,
          ...(ev.action === 'upsert' && ev.entityType === 'song' ? { song: ev.song } : {}),
          ...(ev.action === 'upsert' && ev.entityType === 'setlist' ? { setlist: ev.setlist } : {}),
          ...(ev.action === 'delete' ? { deletedAt: ev.timestamp } : {})
        };
        hub.broadcast(
          {
            msgId: createShortId('del'),
            roomId: hub.getRoomId(),
            senderId: deviceId,
            ts: Date.now(),
            kind: 'data:delta',
            ops: [op]
          },
          'data'
        );
      }
    };

    registerLocalMutationListener(onMutation);
    return () => registerLocalMutationListener(null);
  }, [deviceId, refreshQueueCount]);

  const createRoomOffer = useCallback(async () => {
    const hub = hubRef.current;
    if (!hub) return;
    setRole('leader');
    hub.setLocalProfile(deviceName, 'leader');
    const qr = await hub.createOfferQr();
    setRoomId(hub.getRoomId());
    setOfferQrData(qr);
    setAnswerQrData('');
  }, [deviceName, setRole]);

  const acceptRoomOffer = useCallback(async (rawOfferQr: string) => {
    const hub = hubRef.current;
    if (!hub) return;
    const answerQr = await hub.acceptOfferAndCreateAnswerQr(rawOfferQr);
    setRoomId(hub.getRoomId());
    setAnswerQrData(answerQr);
    setOfferQrData('');
  }, []);

  const finalizeRoomWithAnswer = useCallback(async (rawAnswerQr: string) => {
    const hub = hubRef.current;
    if (!hub) return;
    await hub.finalizeWithAnswerQr(rawAnswerQr);
  }, []);

  const disconnectRoom = useCallback(() => {
    hubRef.current?.disconnectAll();
    setOfferQrData('');
    setAnswerQrData('');
    setRoomId('');
    setPeers([]);
  }, []);

  const triggerDigestExchange = useCallback(() => {
    sendDigest();
    showNotification({ title: 'Sync locale', message: 'Comparaison des chants et setlists lancée.', type: 'info' });
  }, [sendDigest, showNotification]);

  const emitStageCue = useCallback((cue: StageCuePayload) => {
    const hub = hubRef.current;
    if (!hub || hub.getConnectedPeers().length === 0) return;
    if (roleRef.current !== 'leader') return;
    hub.broadcast(
      {
        msgId: createShortId('cue'),
        roomId: hub.getRoomId(),
        senderId: deviceId,
        ts: Date.now(),
        kind: 'stage:cue',
        cue
      },
      'live'
    );
  }, [deviceId]);

  const subscribeStageCue = useCallback((listener: StageCueListener) => {
    stageListenersRef.current.add(listener);
    return () => {
      stageListenersRef.current.delete(listener);
    };
  }, []);

  const resolveConflict = useCallback(async (
    conflictId: string,
    action: 'keep_local' | 'use_remote' | 'duplicate'
  ) => {
    const conflict = conflicts.find((c) => c.id === conflictId);
    if (!conflict) return;
    const now = new Date().toISOString();

    if (action === 'use_remote') {
      const updated = { ...conflict.remoteSong, updatedAt: now };
      await applyDeltaOps([{
        opId: createShortId('op'),
        entityType: 'song',
        id: updated.id,
        action: 'upsert',
        updatedAt: Date.now(),
        deviceId,
        rev: Date.now(),
        song: updated
      }], true);
      showNotification({ title: 'Version distante appliquée', type: 'info' });
    } else if (action === 'keep_local') {
      const updated = { ...conflict.localSong, updatedAt: now };
      await applyDeltaOps([{
        opId: createShortId('op'),
        entityType: 'song',
        id: updated.id,
        action: 'upsert',
        updatedAt: Date.now(),
        deviceId,
        rev: Date.now(),
        song: updated
      }], true);
      showNotification({ title: 'Version locale conservée', type: 'info' });
    } else {
      await createSong({
        title: `${conflict.remoteSong.title} (Copie locale)`,
        artist: conflict.remoteSong.artist || '',
        key: conflict.remoteSong.key || '',
        tempo: conflict.remoteSong.tempo || 0,
        contentChordPro: conflict.remoteSong.contentChordPro || '',
        tags: conflict.remoteSong.tags,
        language: conflict.remoteSong.language,
        notes: conflict.remoteSong.notes
      });
      showNotification({ title: 'Copie créée', type: 'success' });
    }

    setConflicts((prev) => prev.filter((c) => c.id !== conflictId));
  }, [applyDeltaOps, conflicts, createSong, deviceId, showNotification]);

  const buildBundle = useCallback((scope: 'setlist' | 'recent' | 'all', setlistId?: string | null) => {
    const targetSetlistId = setlistId ?? selectedSetlist?.id ?? setlistsRef.current[0]?.id ?? null;
    return buildMelobookBundle(
      groupIdRef.current,
      deviceId,
      scope,
      songsRef.current,
      setlistsRef.current,
      tombstonesRef.current,
      targetSetlistId
    );
  }, [deviceId, selectedSetlist?.id]);

  const generateQrFrames = useCallback(async (scope: 'setlist' | 'recent' | 'all', setlistId?: string | null) => {
    const bundle = buildBundle(scope, setlistId);
    return encodeQrFrames(JSON.stringify(bundle));
  }, [buildBundle]);

  const importBundleJson = useCallback(async (rawJson: string) => {
    const bundle = parseMelobookBundle(rawJson);
    const result = await applyDeltaOps(bundle.ops, true);
    showNotification({
      title: 'Import local terminé',
      message: result.applied > 0
        ? `${result.applied} élément(s) fusionné(s)${result.conflicts > 0 ? ` · ${result.conflicts} conflit(s)` : ''}.`
        : 'Aucune nouvelle modification à appliquer.',
      type: result.conflicts > 0 ? 'warning' : 'success'
    });
    return result;
  }, [applyDeltaOps, showNotification]);

  const shareOrDownloadBundle = useCallback(async (
    scope: 'setlist' | 'recent' | 'all',
    setlistId?: string | null
  ): Promise<'shared' | 'downloaded'> => {
    const bundle = buildBundle(scope, setlistId);
    const json = JSON.stringify(bundle);
    const dateTag = new Date().toISOString().slice(0, 10);
    const fileName = `melobook-sync-${scope}-${dateTag}.melobook`;
    const blob = new Blob([json], { type: 'application/json' });
    const file = new File([blob], fileName, { type: 'application/json' });

    if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && typeof navigator.share === 'function') {
      try {
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'Synchronisation Melobook',
            text: `Paquet hors-ligne (${bundle.ops.length} éléments)`
          });
          return 'shared';
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return 'shared';
        }
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  }, [buildBundle]);

  const value = useMemo<LocalSyncContextValue>(() => ({
    isPanelOpen,
    setIsPanelOpen,
    initialPanelTab,
    openSyncPanel,
    deviceId,
    deviceName,
    setDeviceName,
    role,
    setRole,
    followLeader,
    setFollowLeader,
    connectionState,
    statusMessage,
    roomId,
    peers,
    offerQrData,
    answerQrData,
    conflicts,
    pendingQueueCount,
    lastLocalSyncAt,
    createRoomOffer,
    acceptRoomOffer,
    finalizeRoomWithAnswer,
    disconnectRoom,
    triggerDigestExchange,
    emitStageCue,
    subscribeStageCue,
    resolveConflict,
    flushOfflineQueueNow,
    buildBundle,
    generateQrFrames,
    importBundleJson,
    shareOrDownloadBundle
  }), [
    isPanelOpen,
    initialPanelTab,
    openSyncPanel,
    deviceId,
    deviceName,
    setDeviceName,
    role,
    setRole,
    followLeader,
    connectionState,
    statusMessage,
    roomId,
    peers,
    offerQrData,
    answerQrData,
    conflicts,
    pendingQueueCount,
    lastLocalSyncAt,
    createRoomOffer,
    acceptRoomOffer,
    finalizeRoomWithAnswer,
    disconnectRoom,
    triggerDigestExchange,
    emitStageCue,
    subscribeStageCue,
    resolveConflict,
    flushOfflineQueueNow,
    buildBundle,
    generateQrFrames,
    importBundleJson,
    shareOrDownloadBundle
  ]);

  return (
    <LocalSyncContext.Provider value={value}>
      {children}
    </LocalSyncContext.Provider>
  );
};

export function useLocalSync(): LocalSyncContextValue {
  const ctx = useContext(LocalSyncContext);
  if (!ctx) throw new Error('useLocalSync doit être utilisé dans LocalSyncProvider');
  return ctx;
}
