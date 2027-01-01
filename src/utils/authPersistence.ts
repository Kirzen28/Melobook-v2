import type { Group, UserProfile } from '../types';
import { safeStorageGet, safeStorageGetJson, safeStorageRemove, safeStorageSet, safeStorageSetJson } from './safeStorage';

const LAST_EMAIL_KEY = 'melobook_last_email';
const CACHED_SESSION_GROUPS_KEY = 'melobook_session_groups_v1';

export interface CachedSessionGroups {
  uid: string;
  currentGroupId?: string;
  groups: Group[];
  updatedAt: number;
}

export type SessionGroupResolution =
  | { source: 'remote'; groups: Group[] }
  | { source: 'cache'; groups: Group[]; preferredGroupId?: string; cachedUser?: UserProfile | null }
  | { source: 'offline-empty'; groups: [] }
  | { source: 'empty'; groups: [] };

export interface BrowserPasswordCredential {
  email: string;
  password: string;
}

interface PasswordCredentialConstructor {
  new (data: { id: string; password: string; name?: string }): Credential;
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  try {
    const storageApi = navigator.storage;
    if (!storageApi || typeof storageApi.persist !== 'function') return false;
    if (typeof storageApi.persisted === 'function') {
      const already = await storageApi.persisted();
      if (already) return true;
    }
    return await storageApi.persist();
  } catch {
    return false;
  }
}

export function saveLastSignedInEmail(email: string | null | undefined): void {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return;
  safeStorageSet(LAST_EMAIL_KEY, clean.slice(0, 254));
}

export function getLastSignedInEmail(): string {
  return (safeStorageGet(LAST_EMAIL_KEY) || '').trim().toLowerCase();
}

export function saveCachedSessionGroups(uid: string, groups: Group[], currentGroupId?: string): void {
  if (!uid || !Array.isArray(groups) || groups.length === 0) return;
  const payload: CachedSessionGroups = {
    uid,
    currentGroupId,
    groups,
    updatedAt: Date.now()
  };
  safeStorageSetJson(CACHED_SESSION_GROUPS_KEY, payload);
}

export function loadCachedSessionGroups(uid: string): CachedSessionGroups | null {
  if (!uid) return null;
  const parsed = safeStorageGetJson<CachedSessionGroups | null>(CACHED_SESSION_GROUPS_KEY, null);
  if (!parsed || parsed.uid !== uid || !Array.isArray(parsed.groups) || parsed.groups.length === 0) {
    return null;
  }
  return parsed;
}

export function clearCachedSessionGroups(): void {
  safeStorageRemove(CACHED_SESSION_GROUPS_KEY);
}

export function loadCachedUserProfile(uid: string): UserProfile | null {
  if (!uid) return null;
  const parsed = safeStorageGetJson<UserProfile | null>('songbook_user', null);
  if (!parsed || parsed.uid !== uid) return null;
  return parsed;
}

export function resolveGroupsAfterFetch(params: {
  uid: string;
  userGroups: Group[];
  fetchFailed: boolean;
  allQueriesFailed: boolean;
  fromCacheOnly: boolean;
  cachedSnapshot: CachedSessionGroups | null;
  cachedUser: UserProfile | null;
}): SessionGroupResolution {
  const { uid, userGroups, fetchFailed, allQueriesFailed, fromCacheOnly, cachedSnapshot, cachedUser } = params;
  if (userGroups.length > 0) {
    return { source: 'remote', groups: userGroups };
  }

  const hasValidCache = Boolean(
    cachedSnapshot &&
    cachedSnapshot.uid === uid &&
    Array.isArray(cachedSnapshot.groups) &&
    cachedSnapshot.groups.length > 0
  );

  // Only treat an empty list as "user truly has no groups" when the server actually answered cleanly
  if ((fetchFailed || fromCacheOnly) && hasValidCache && cachedSnapshot) {
    return {
      source: 'cache',
      groups: cachedSnapshot.groups,
      preferredGroupId: cachedSnapshot.currentGroupId,
      cachedUser: cachedUser && cachedUser.uid === uid ? cachedUser : null
    };
  }

  if (allQueriesFailed || (fetchFailed && !hasValidCache)) {
    return { source: 'offline-empty', groups: [] };
  }

  return { source: 'empty', groups: [] };
}

export async function storeBrowserPasswordCredential(
  email: string,
  password: string,
  name?: string
): Promise<void> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) return;
  try {
    const CredCtor = (window as unknown as { PasswordCredential?: PasswordCredentialConstructor }).PasswordCredential;
    if (!CredCtor || !navigator.credentials || typeof navigator.credentials.store !== 'function') return;
    const cred = new CredCtor({
      id: cleanEmail,
      password,
      ...(name ? { name: name.trim().slice(0, 80) } : {})
    });
    await navigator.credentials.store(cred);
  } catch {
    // Ignore unsupported browsers, insecure contexts, or user dismissal
  }
}

export async function getSilentBrowserPasswordCredential(): Promise<BrowserPasswordCredential | null> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;
  try {
    if (!navigator.credentials || typeof navigator.credentials.get !== 'function') return null;
    const cred = await navigator.credentials.get({
      password: true,
      mediation: 'silent'
    } as CredentialRequestOptions);
    if (!cred) return null;
    const passwordCred = cred as Credential & { password?: string };
    if (!passwordCred.id || !passwordCred.password) return null;
    return {
      email: passwordCred.id.trim().toLowerCase(),
      password: passwordCred.password
    };
  } catch {
    return null;
  }
}
