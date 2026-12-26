import { Setlist, Song } from '../types';

export interface LocalEntityMutationEvent {
  entityType: 'song' | 'setlist';
  action: 'upsert' | 'delete';
  id: string;
  groupId: string;
  song?: Song;
  setlist?: Setlist;
  timestamp: number;
  offlineSaved?: boolean;
}

export interface RemoteMergeBatch {
  upsertedSongs: Song[];
  deletedSongIds: string[];
  upsertedSetlists: Setlist[];
  deletedSetlistIds: string[];
}

type MutationListener = (event: LocalEntityMutationEvent) => void;
type RemoteMergeApplier = (batch: RemoteMergeBatch) => void;

let mutationListener: MutationListener | null = null;
let remoteMergeApplier: RemoteMergeApplier | null = null;
let isApplyingRemote = false;

export function registerLocalMutationListener(listener: MutationListener | null): void {
  mutationListener = listener;
}

export function registerRemoteMergeApplier(applier: RemoteMergeApplier | null): void {
  remoteMergeApplier = applier;
}

export function notifyLocalEntityMutation(event: LocalEntityMutationEvent): void {
  if (isApplyingRemote || !mutationListener) return;
  try {
    mutationListener(event);
  } catch {
    // Non-fatal
  }
}

export function applyRemoteMergeBatch(batch: RemoteMergeBatch): void {
  if (!remoteMergeApplier) return;
  isApplyingRemote = true;
  try {
    remoteMergeApplier(batch);
  } finally {
    isApplyingRemote = false;
  }
}
