import { Setlist, Song } from '../types';
import { PresentationState } from './presentationUtils';
import { safeStorageGet, safeStorageSet } from './safeStorage';

export type SyncRole = 'leader' | 'musician' | 'regie';
export type SyncEntityType = 'song' | 'setlist';
export type SyncOpAction = 'upsert' | 'delete';

export interface SyncTombstone {
  id: string;
  entityType: SyncEntityType;
  deletedAt: number;
  deviceId: string;
}

export interface SyncDeltaOp {
  opId: string;
  entityType: SyncEntityType;
  id: string;
  action: SyncOpAction;
  updatedAt: number;
  deviceId: string;
  rev: number;
  song?: Song;
  setlist?: Setlist;
  deletedAt?: number;
}

export interface SyncDigest {
  songs: Record<string, number>;
  setlists: Record<string, number>;
  tombstones: Record<string, number>;
}

export interface StageCuePayload {
  songId?: string;
  setlistId?: string | null;
  sectionIndex?: number;
  key?: string | null;
  scrollRatio?: number;
  isAutoScrolling?: boolean;
  updatedAt: number;
}

export interface LocalPeerInfo {
  peerId: string;
  name: string;
  role: SyncRole;
  connectedAt: number;
  latencyMs?: number;
}

export interface SyncConflict {
  id: string;
  entityType: 'song';
  entityId: string;
  title: string;
  localSong: Song;
  remoteSong: Song;
  detectedAt: number;
}

export type SyncEnvelope =
  | { msgId: string; roomId: string; senderId: string; ts: number; kind: 'peer:hello'; peer: LocalPeerInfo }
  | { msgId: string; roomId: string; senderId: string; ts: number; kind: 'peer:ping'; pingTs: number }
  | { msgId: string; roomId: string; senderId: string; ts: number; kind: 'peer:pong'; pingTs: number }
  | { msgId: string; roomId: string; senderId: string; ts: number; kind: 'stage:cue'; cue: StageCuePayload }
  | { msgId: string; roomId: string; senderId: string; ts: number; kind: 'projection:state'; state: PresentationState }
  | { msgId: string; roomId: string; senderId: string; ts: number; kind: 'data:digest'; digest: SyncDigest }
  | { msgId: string; roomId: string; senderId: string; ts: number; kind: 'data:delta'; ops: SyncDeltaOp[] }
  | { msgId: string; roomId: string; senderId: string; ts: number; kind: 'data:ack'; ackMsgId: string; applied: number };

export interface MelobookBundle {
  format: 'melobook-sync-bundle';
  version: 1;
  groupId: string;
  exportedAt: number;
  deviceId: string;
  scope: 'setlist' | 'recent' | 'all';
  ops: SyncDeltaOp[];
}

export interface CompactSignalingPayload {
  v: 1;
  t: 'o' | 'a';
  r: string; // roomId
  p: string; // peerId
  n: string; // short display name
  rl: SyncRole;
  s: string; // compacted SDP
}

const DEVICE_ID_STORAGE_KEY = 'melobook_local_sync_device_id';
const CONFLICT_WINDOW_MS = 5 * 60 * 1000;
const QR_FRAME_PREFIX = 'MB1';
const DEFAULT_QR_CHUNK_SIZE = 520;
const MAX_IMPORT_OPS = 1500;
const MAX_TEXT_LENGTH = 100_000;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function createShortId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server_node';
  try {
    const existing = safeStorageGet(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.length >= 4 && existing.length <= 64) return existing;
    const created = createShortId('dev');
    safeStorageSet(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return createShortId('dev');
  }
}

export function toEpochMs(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.round(value));
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return Math.max(0, Math.round(parsed));
  }
  if (value && typeof value === 'object') {
    const maybe = value as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof maybe.toMillis === 'function') {
      const ms = maybe.toMillis();
      if (Number.isFinite(ms)) return Math.max(0, Math.round(ms));
    }
    if (typeof maybe.seconds === 'number') {
      const nanos = typeof maybe.nanoseconds === 'number' ? maybe.nanoseconds : 0;
      return Math.max(0, Math.round(maybe.seconds * 1000 + nanos / 1_000_000));
    }
  }
  return 0;
}

export function fnv1aShort(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).padStart(4, '0').slice(-4);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function compressStringToBase64Url(raw: string): Promise<string> {
  const encoder = new TextEncoder();
  const input = encoder.encode(raw);
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      await writer.write(input);
      await writer.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      return 'z' + bytesToBase64Url(new Uint8Array(buf));
    } catch {
      // Fallback uncompressed below
    }
  }
  return 'u' + bytesToBase64Url(input);
}

export async function decompressBase64UrlToString(encoded: string): Promise<string> {
  if (!encoded || encoded.length < 2) throw new Error('Données compressées invalides');
  const mode = encoded[0];
  const bytes = base64UrlToBytes(encoded.slice(1));
  if (mode === 'z') {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Décompression non supportée sur ce navigateur');
    }
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    await writer.write(bytes as BufferSource);
    await writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new TextDecoder().decode(buf);
  }
  if (mode === 'u') {
    return new TextDecoder().decode(bytes);
  }
  throw new Error('Format de compression inconnu');
}

/**
 * Compacte un SDP WebRTC DataChannel pour tenir dans 1 QR code lisible hors-ligne.
 */
export function compactDataChannelSdp(sdp: string): string {
  const keepPrefixes = [
    'v=0',
    'o=',
    's=',
    't=',
    'a=group:',
    'a=ice-ufrag:',
    'a=ice-pwd:',
    'a=fingerprint:',
    'a=setup:',
    'm=application',
    'c=',
    'a=mid:',
    'a=sctp-port:',
    'a=max-message-size:',
    'a=candidate:'
  ];
  const lines = sdp
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && keepPrefixes.some((p) => l.startsWith(p)));

  // Keep only UDP host/srflx candidates (max 6) to avoid bloated QR codes
  const nonCandidates: string[] = [];
  const candidates: string[] = [];
  for (const line of lines) {
    if (line.startsWith('a=candidate:')) {
      const lower = line.toLowerCase();
      if (lower.includes(' udp ') && (lower.includes(' typ host') || lower.includes(' typ srflx'))) {
        candidates.push(line);
      }
    } else {
      nonCandidates.push(line);
    }
  }
  return [...nonCandidates, ...candidates.slice(0, 6)].join('\r\n') + '\r\n';
}

export async function encodeSignalingQr(payload: CompactSignalingPayload): Promise<string> {
  const compact: CompactSignalingPayload = {
    ...payload,
    n: (payload.n || 'Pair').slice(0, 24),
    s: compactDataChannelSdp(payload.s)
  };
  const encoded = await compressStringToBase64Url(JSON.stringify(compact));
  return `MBSIG1:${encoded}`;
}

export async function decodeSignalingQr(raw: string): Promise<CompactSignalingPayload> {
  const trimmed = (raw || '').trim();
  if (!trimmed.startsWith('MBSIG1:')) {
    throw new Error('QR code de session locale non reconnu');
  }
  const json = await decompressBase64UrlToString(trimmed.slice('MBSIG1:'.length));
  const parsed = JSON.parse(json) as Partial<CompactSignalingPayload>;
  if (
    parsed.v !== 1 ||
    (parsed.t !== 'o' && parsed.t !== 'a') ||
    typeof parsed.r !== 'string' ||
    typeof parsed.p !== 'string' ||
    typeof parsed.s !== 'string' ||
    !parsed.s.includes('m=application')
  ) {
    throw new Error('Offre ou réponse WebRTC invalide');
  }
  return {
    v: 1,
    t: parsed.t,
    r: parsed.r.slice(0, 48),
    p: parsed.p.slice(0, 64),
    n: (typeof parsed.n === 'string' ? parsed.n : 'Pair').slice(0, 24),
    rl: parsed.rl === 'leader' || parsed.rl === 'regie' ? parsed.rl : 'musician',
    s: parsed.s.endsWith('\r\n') ? parsed.s : parsed.s + '\r\n'
  };
}

export interface ParsedQrFrame {
  sessionId: string;
  index: number;
  total: number;
  checksum: string;
  chunk: string;
}

export async function encodeQrFrames(
  rawJson: string,
  sessionId = createShortId('qr').slice(0, 12),
  chunkSize = DEFAULT_QR_CHUNK_SIZE
): Promise<string[]> {
  const encoded = await compressStringToBase64Url(rawJson);
  const safeSize = Math.max(120, Math.min(900, Math.round(chunkSize)));
  const chunks: string[] = [];
  for (let i = 0; i < encoded.length; i += safeSize) {
    chunks.push(encoded.slice(i, i + safeSize));
  }
  const total = Math.max(1, chunks.length);
  return chunks.map((chunk, idx) => {
    const checksum = fnv1aShort(`${sessionId}|${idx + 1}/${total}|${chunk}`);
    return `${QR_FRAME_PREFIX}|${sessionId}|${idx + 1}/${total}|${checksum}|${chunk}`;
  });
}

export function parseQrFrame(raw: string): ParsedQrFrame | null {
  const trimmed = (raw || '').trim();
  const parts = trimmed.split('|');
  if (parts.length !== 5 || parts[0] !== QR_FRAME_PREFIX) return null;
  const [, sessionId, ratio, checksum, chunk] = parts;
  if (!sessionId || !ratio || !checksum || !chunk) return null;
  const [idxStr, totalStr] = ratio.split('/');
  const index = Number(idxStr);
  const total = Number(totalStr);
  if (!Number.isInteger(index) || !Number.isInteger(total) || total < 1 || index < 1 || index > total || total > 200) {
    return null;
  }
  if (fnv1aShort(`${sessionId}|${index}/${total}|${chunk}`) !== checksum) return null;
  return { sessionId, index, total, checksum, chunk };
}

export class QrFrameCollector {
  private sessionId: string | null = null;
  private total = 0;
  private frames = new Map<number, string>();

  reset(): void {
    this.sessionId = null;
    this.total = 0;
    this.frames.clear();
  }

  getProgress(): { sessionId: string | null; received: number; total: number; complete: boolean } {
    return {
      sessionId: this.sessionId,
      received: this.frames.size,
      total: this.total,
      complete: this.total > 0 && this.frames.size === this.total
    };
  }

  addFrame(raw: string): { accepted: boolean; complete: boolean; received: number; total: number; switchedSession: boolean } {
    const parsed = parseQrFrame(raw);
    if (!parsed) {
      return { accepted: false, complete: false, received: this.frames.size, total: this.total, switchedSession: false };
    }
    let switchedSession = false;
    if (this.sessionId && (this.sessionId !== parsed.sessionId || this.total !== parsed.total)) {
      this.reset();
      switchedSession = true;
    }
    this.sessionId = parsed.sessionId;
    this.total = parsed.total;
    this.frames.set(parsed.index, parsed.chunk);
    return {
      accepted: true,
      complete: this.frames.size === this.total,
      received: this.frames.size,
      total: this.total,
      switchedSession
    };
  }

  async assemble(): Promise<string> {
    if (this.total === 0 || this.frames.size !== this.total) {
      throw new Error('Capture QR incomplète');
    }
    let joined = '';
    for (let i = 1; i <= this.total; i++) {
      const part = this.frames.get(i);
      if (!part) throw new Error(`Trame manquante (${i}/${this.total})`);
      joined += part;
    }
    return decompressBase64UrlToString(joined);
  }
}

function stripForbiddenKeys<T>(input: T): T {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return input;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (!FORBIDDEN_KEYS.has(k) && v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

export function sanitizeIncomingSong(raw: unknown, fallbackGroupId: string): Song | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = stripForbiddenKeys(raw as Record<string, unknown>);
  if (typeof src.id !== 'string' || !src.id.trim() || src.id.length > 128) return null;
  const title = typeof src.title === 'string' ? src.title.trim().slice(0, 240) : '';
  if (!title) return null;

  const toOptStr = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);
  const toOptInt = (v: unknown) => {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    return Number.isFinite(n) ? Math.round(n) : undefined;
  };
  const toOptStrArr = (v: unknown, max: number) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((s) => s.slice(0, 120)).slice(0, max) : undefined;

  const updatedMs = toEpochMs(src.updatedAt) || Date.now();
  const createdMs = toEpochMs(src.createdAt) || updatedMs;

  return {
    id: src.id.trim(),
    groupId: fallbackGroupId,
    title,
    artist: toOptStr(src.artist, 200) || '',
    album: toOptStr(src.album, 200),
    key: toOptStr(src.key, 24) || '',
    tempo: toOptInt(src.tempo) ?? 0,
    bpm: toOptInt(src.bpm),
    timeSignature: toOptStr(src.timeSignature, 20),
    duration: toOptStr(src.duration, 32),
    durationMode: src.durationMode === 'custom' ? 'custom' : 'auto',
    ccli: toOptStr(src.ccli, 64),
    copyright: toOptStr(src.copyright, 500),
    contentChordPro: (typeof src.contentChordPro === 'string' ? src.contentChordPro : (typeof src.content === 'string' ? src.content : '')).slice(0, MAX_TEXT_LENGTH),
    content: toOptStr(src.content, MAX_TEXT_LENGTH),
    folderId: src.folderId === null ? null : toOptStr(src.folderId, 128),
    capo: toOptInt(src.capo),
    tags: toOptStrArr(src.tags, 50),
    language: toOptStr(src.language, 40),
    linkedSongIds: toOptStrArr(src.linkedSongIds, 50),
    notes: toOptStr(src.notes, 5000),
    youtubeUrl: toOptStr(src.youtubeUrl, 1000),
    audioUrl: toOptStr(src.audioUrl, 1000),
    spotifyUrl: toOptStr(src.spotifyUrl, 1000),
    createdAt: new Date(createdMs).toISOString(),
    updatedAt: new Date(updatedMs).toISOString()
  };
}

export function sanitizeIncomingSetlist(raw: unknown, fallbackGroupId: string): Setlist | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const src = stripForbiddenKeys(raw as Record<string, unknown>);
  if (typeof src.id !== 'string' || !src.id.trim() || src.id.length > 128) return null;
  const name = typeof src.name === 'string' ? src.name.trim().slice(0, 200) : '';
  if (!name) return null;

  const songIds = Array.isArray(src.songIds)
    ? src.songIds.filter((x): x is string => typeof x === 'string' && x.length <= 128).slice(0, 300)
    : [];

  let songOverrides: Setlist['songOverrides'] | undefined;
  if (src.songOverrides && typeof src.songOverrides === 'object' && !Array.isArray(src.songOverrides)) {
    songOverrides = {};
    for (const [songId, ov] of Object.entries(src.songOverrides as Record<string, unknown>).slice(0, 300)) {
      if (!FORBIDDEN_KEYS.has(songId) && ov && typeof ov === 'object' && !Array.isArray(ov)) {
        songOverrides[songId] = stripForbiddenKeys(ov as NonNullable<Setlist['songOverrides']>[string]);
      }
    }
  }

  let separators: Setlist['separators'] | undefined;
  if (src.separators && typeof src.separators === 'object' && !Array.isArray(src.separators)) {
    separators = {};
    for (const [sepId, sep] of Object.entries(src.separators as Record<string, unknown>).slice(0, 100)) {
      if (!FORBIDDEN_KEYS.has(sepId) && sep && typeof sep === 'object' && !Array.isArray(sep)) {
        const s = sep as Record<string, unknown>;
        const label = typeof s.label === 'string' ? s.label.trim().slice(0, 120) : '';
        const duration = typeof s.duration === 'string' ? s.duration.trim().slice(0, 32) : '';
        if (label) {
          separators[sepId] = duration ? { label, duration } : { label };
        }
      }
    }
  }

  const createdMs = toEpochMs(src.createdAt) || Date.now();
  const updatedMs = toEpochMs(src.updatedAt) || createdMs;

  return {
    id: src.id.trim(),
    groupId: fallbackGroupId,
    name,
    date: typeof src.date === 'string' ? src.date.slice(0, 40) : '',
    songIds,
    songOverrides,
    separators,
    notes: typeof src.notes === 'string' ? src.notes.slice(0, 5000) : undefined,
    targetDuration: typeof src.targetDuration === 'number' && Number.isFinite(src.targetDuration) ? Math.round(src.targetDuration) : undefined,
    directorUid: src.directorUid === null ? null : typeof src.directorUid === 'string' ? src.directorUid.slice(0, 128) : undefined,
    directorName: src.directorName === null ? null : typeof src.directorName === 'string' ? src.directorName.slice(0, 120) : undefined,
    createdAt: new Date(createdMs).toISOString(),
    updatedAt: new Date(updatedMs).toISOString()
  } as Setlist & { updatedAt?: string };
}

export function getSetlistUpdatedMs(setlist: Setlist): number {
  const s = setlist as Setlist & { updatedAt?: unknown };
  const fromUpdated = toEpochMs(s.updatedAt);
  if (fromUpdated > 0) return fromUpdated;
  return toEpochMs(setlist.createdAt);
}

export function buildSyncDigest(
  songs: Song[],
  setlists: Setlist[],
  tombstones: SyncTombstone[]
): SyncDigest {
  const songMap: Record<string, number> = {};
  for (const s of songs) {
    songMap[s.id] = toEpochMs(s.updatedAt) || toEpochMs(s.createdAt) || 0;
  }
  const setlistMap: Record<string, number> = {};
  for (const st of setlists) {
    setlistMap[st.id] = getSetlistUpdatedMs(st);
  }
  const tombMap: Record<string, number> = {};
  for (const t of tombstones) {
    tombMap[`${t.entityType}:${t.id}`] = t.deletedAt;
  }
  return { songs: songMap, setlists: setlistMap, tombstones: tombMap };
}

export function computeDeltaOps(
  songs: Song[],
  setlists: Setlist[],
  tombstones: SyncTombstone[],
  remoteDigest: SyncDigest,
  deviceId: string
): SyncDeltaOp[] {
  const ops: SyncDeltaOp[] = [];
  for (const song of songs) {
    const localTs = toEpochMs(song.updatedAt) || toEpochMs(song.createdAt) || 0;
    const remoteTs = remoteDigest.songs[song.id] ?? -1;
    const remoteDeleted = remoteDigest.tombstones[`song:${song.id}`] ?? -1;
    if (localTs > remoteTs && localTs > remoteDeleted) {
      ops.push({
        opId: createShortId('op'),
        entityType: 'song',
        id: song.id,
        action: 'upsert',
        updatedAt: localTs || Date.now(),
        deviceId,
        rev: localTs || Date.now(),
        song
      });
    }
  }
  for (const setlist of setlists) {
    const localTs = getSetlistUpdatedMs(setlist);
    const remoteTs = remoteDigest.setlists[setlist.id] ?? -1;
    const remoteDeleted = remoteDigest.tombstones[`setlist:${setlist.id}`] ?? -1;
    if (localTs > remoteTs && localTs > remoteDeleted) {
      ops.push({
        opId: createShortId('op'),
        entityType: 'setlist',
        id: setlist.id,
        action: 'upsert',
        updatedAt: localTs || Date.now(),
        deviceId,
        rev: localTs || Date.now(),
        setlist
      });
    }
  }
  for (const t of tombstones) {
    const key = `${t.entityType}:${t.id}`;
    const remoteDeleted = remoteDigest.tombstones[key] ?? -1;
    const remoteLive = t.entityType === 'song' ? (remoteDigest.songs[t.id] ?? -1) : (remoteDigest.setlists[t.id] ?? -1);
    if (t.deletedAt > remoteDeleted && t.deletedAt >= remoteLive) {
      ops.push({
        opId: createShortId('op'),
        entityType: t.entityType,
        id: t.id,
        action: 'delete',
        updatedAt: t.deletedAt,
        deviceId: t.deviceId,
        rev: t.deletedAt,
        deletedAt: t.deletedAt
      });
    }
  }
  return ops.slice(0, MAX_IMPORT_OPS);
}

export interface MergeDeltaResult {
  upsertedSongs: Song[];
  deletedSongIds: string[];
  upsertedSetlists: Setlist[];
  deletedSetlistIds: string[];
  newTombstones: SyncTombstone[];
  conflicts: SyncConflict[];
  appliedCount: number;
}

export function mergeDeltaOps(
  localSongs: Song[],
  localSetlists: Setlist[],
  localTombstones: SyncTombstone[],
  incomingOps: SyncDeltaOp[],
  localDeviceId: string,
  fallbackGroupId: string
): MergeDeltaResult {
  const songById = new Map(localSongs.map((s) => [s.id, s]));
  const setlistById = new Map(localSetlists.map((st) => [st.id, st]));
  const tombByKey = new Map(localTombstones.map((t) => [`${t.entityType}:${t.id}`, t]));

  const upsertedSongsMap = new Map<string, Song>();
  const deletedSongIdsSet = new Set<string>();
  const upsertedSetlistsMap = new Map<string, Setlist>();
  const deletedSetlistIdsSet = new Set<string>();
  const newTombstonesMap = new Map<string, SyncTombstone>();
  const conflicts: SyncConflict[] = [];
  let appliedCount = 0;

  for (const op of incomingOps.slice(0, MAX_IMPORT_OPS)) {
    if (!op || !op.id || (op.entityType !== 'song' && op.entityType !== 'setlist')) continue;
    const opTs = toEpochMs(op.updatedAt) || toEpochMs(op.deletedAt) || Date.now();
    const tombKey = `${op.entityType}:${op.id}`;
    const existingTomb = tombByKey.get(tombKey);

    if (op.action === 'delete') {
      const currentTs = op.entityType === 'song'
        ? (songById.get(op.id) ? toEpochMs(songById.get(op.id)!.updatedAt) || toEpochMs(songById.get(op.id)!.createdAt) : -1)
        : (setlistById.get(op.id) ? getSetlistUpdatedMs(setlistById.get(op.id)!) : -1);
      if (opTs >= currentTs && (!existingTomb || opTs > existingTomb.deletedAt)) {
        const tomb: SyncTombstone = {
          id: op.id,
          entityType: op.entityType,
          deletedAt: opTs,
          deviceId: op.deviceId || 'remote'
        };
        tombByKey.set(tombKey, tomb);
        newTombstonesMap.set(tombKey, tomb);
        if (op.entityType === 'song') {
          songById.delete(op.id);
          upsertedSongsMap.delete(op.id);
          deletedSongIdsSet.add(op.id);
        } else {
          setlistById.delete(op.id);
          upsertedSetlistsMap.delete(op.id);
          deletedSetlistIdsSet.add(op.id);
        }
        appliedCount++;
      }
      continue;
    }

    // upsert
    if (existingTomb && existingTomb.deletedAt > opTs) {
      continue;
    }

    if (op.entityType === 'song') {
      const safe = sanitizeIncomingSong(op.song, fallbackGroupId);
      if (!safe) continue;
      const local = songById.get(safe.id);
      if (!local) {
        songById.set(safe.id, safe);
        upsertedSongsMap.set(safe.id, safe);
        deletedSongIdsSet.delete(safe.id);
        appliedCount++;
        continue;
      }
      const localTs = toEpochMs(local.updatedAt) || toEpochMs(local.createdAt) || 0;
      const remoteTs = toEpochMs(safe.updatedAt) || opTs;
      const contentDiffers =
        local.contentChordPro !== safe.contentChordPro ||
        local.title !== safe.title ||
        local.key !== safe.key;

      const isConflict =
        contentDiffers &&
        Boolean(op.deviceId) &&
        op.deviceId !== localDeviceId &&
        Math.abs(localTs - remoteTs) <= CONFLICT_WINDOW_MS;

      if (isConflict) {
        conflicts.push({
          id: `conflict_${safe.id}_${remoteTs}`,
          entityType: 'song',
          entityId: safe.id,
          title: safe.title || local.title,
          localSong: local,
          remoteSong: safe,
          detectedAt: Date.now()
        });
        // Preserve local song intact until the user explicitly resolves the conflict
        continue;
      }

      const wins = remoteTs > localTs || (remoteTs === localTs && (op.deviceId || '') > localDeviceId);
      if (wins && contentDiffers) {
        songById.set(safe.id, safe);
        upsertedSongsMap.set(safe.id, safe);
        deletedSongIdsSet.delete(safe.id);
        appliedCount++;
      } else if (wins && JSON.stringify(local) !== JSON.stringify(safe)) {
        songById.set(safe.id, safe);
        upsertedSongsMap.set(safe.id, safe);
        appliedCount++;
      }
    } else {
      const safe = sanitizeIncomingSetlist(op.setlist, fallbackGroupId);
      if (!safe) continue;
      const local = setlistById.get(safe.id);
      if (!local) {
        setlistById.set(safe.id, safe);
        upsertedSetlistsMap.set(safe.id, safe);
        deletedSetlistIdsSet.delete(safe.id);
        appliedCount++;
        continue;
      }
      const localTs = getSetlistUpdatedMs(local);
      const remoteTs = getSetlistUpdatedMs(safe) || opTs;
      const wins = remoteTs > localTs || (remoteTs === localTs && (op.deviceId || '') > localDeviceId);
      if (wins && JSON.stringify(local) !== JSON.stringify(safe)) {
        setlistById.set(safe.id, safe);
        upsertedSetlistsMap.set(safe.id, safe);
        deletedSetlistIdsSet.delete(safe.id);
        appliedCount++;
      }
    }
  }

  return {
    upsertedSongs: Array.from(upsertedSongsMap.values()),
    deletedSongIds: Array.from(deletedSongIdsSet),
    upsertedSetlists: Array.from(upsertedSetlistsMap.values()),
    deletedSetlistIds: Array.from(deletedSetlistIdsSet),
    newTombstones: Array.from(newTombstonesMap.values()),
    conflicts,
    appliedCount
  };
}

export function buildMelobookBundle(
  groupId: string,
  deviceId: string,
  scope: 'setlist' | 'recent' | 'all',
  songs: Song[],
  setlists: Setlist[],
  tombstones: SyncTombstone[],
  activeSetlistId?: string | null
): MelobookBundle {
  const now = Date.now();
  const recentCutoff = now - 24 * 60 * 60 * 1000;
  let pickedSongs: Song[] = [];
  let pickedSetlists: Setlist[] = [];

  if (scope === 'setlist' && activeSetlistId) {
    const st = setlists.find((item) => item.id === activeSetlistId);
    if (st) {
      pickedSetlists = [st];
      const idSet = new Set(st.songIds || []);
      pickedSongs = songs.filter((s) => idSet.has(s.id));
    }
  } else if (scope === 'recent') {
    pickedSongs = songs.filter((s) => (toEpochMs(s.updatedAt) || toEpochMs(s.createdAt)) >= recentCutoff);
    pickedSetlists = setlists.filter((st) => getSetlistUpdatedMs(st) >= recentCutoff);
    if (pickedSongs.length === 0 && pickedSetlists.length === 0) {
      pickedSongs = songs.slice(0, 10);
      pickedSetlists = setlists.slice(0, 3);
    }
  } else {
    pickedSongs = songs;
    pickedSetlists = setlists;
  }

  const ops: SyncDeltaOp[] = [
    ...pickedSongs.map((song): SyncDeltaOp => {
      const ts = toEpochMs(song.updatedAt) || toEpochMs(song.createdAt) || now;
      return {
        opId: createShortId('op'),
        entityType: 'song',
        id: song.id,
        action: 'upsert',
        updatedAt: ts,
        deviceId,
        rev: ts,
        song
      };
    }),
    ...pickedSetlists.map((setlist): SyncDeltaOp => {
      const ts = getSetlistUpdatedMs(setlist) || now;
      return {
        opId: createShortId('op'),
        entityType: 'setlist',
        id: setlist.id,
        action: 'upsert',
        updatedAt: ts,
        deviceId,
        rev: ts,
        setlist
      };
    }),
    ...(scope === 'all'
      ? tombstones.slice(-200).map((t): SyncDeltaOp => ({
          opId: createShortId('op'),
          entityType: t.entityType,
          id: t.id,
          action: 'delete',
          updatedAt: t.deletedAt,
          deviceId: t.deviceId,
          rev: t.deletedAt,
          deletedAt: t.deletedAt
        }))
      : [])
  ];

  return {
    format: 'melobook-sync-bundle',
    version: 1,
    groupId,
    exportedAt: now,
    deviceId,
    scope,
    ops: ops.slice(0, MAX_IMPORT_OPS)
  };
}

export function parseMelobookBundle(rawJson: string): MelobookBundle {
  const parsed = JSON.parse(rawJson) as Partial<MelobookBundle>;
  if (
    !parsed ||
    parsed.format !== 'melobook-sync-bundle' ||
    parsed.version !== 1 ||
    !Array.isArray(parsed.ops)
  ) {
    throw new Error('Fichier ou QR de synchronisation Melobook invalide');
  }
  return {
    format: 'melobook-sync-bundle',
    version: 1,
    groupId: typeof parsed.groupId === 'string' ? parsed.groupId.slice(0, 128) : '',
    exportedAt: toEpochMs(parsed.exportedAt) || Date.now(),
    deviceId: typeof parsed.deviceId === 'string' ? parsed.deviceId.slice(0, 64) : 'remote',
    scope: parsed.scope === 'setlist' || parsed.scope === 'recent' ? parsed.scope : 'all',
    ops: parsed.ops.slice(0, MAX_IMPORT_OPS) as SyncDeltaOp[]
  };
}
