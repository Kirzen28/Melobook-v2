import { initializeApp, getApps } from 'firebase/app';
import { authFetch } from '../utils/authFetch';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth as primaryAuth } from '../firebase';

const SCOPES = ['https://www.googleapis.com/auth/drive.readonly'];
const DRIVE_AUTH_APP_NAME = 'melobook-google-drive-auth';

const driveApp =
  getApps().find((a) => a.name === DRIVE_AUTH_APP_NAME) ||
  initializeApp(firebaseConfig, DRIVE_AUTH_APP_NAME);

const driveAuth = getAuth(driveApp);

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: 'select_account' });

// Strict in-memory token storage (never localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedDriveUserEmail: string | null = null;
const authListeners = new Set<() => void>();

function notifyListeners() {
  authListeners.forEach((cb) => {
    try {
      cb();
    } catch {}
  });
}

if (typeof window !== 'undefined') {
  onAuthStateChanged(primaryAuth, (user) => {
    if (!user) {
      cachedAccessToken = null;
      cachedDriveUserEmail = null;
      driveAuth.signOut().catch(() => {});
      notifyListeners();
    }
  });
}

export function subscribeDriveAuthState(listener: () => void): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

export function initDriveAuth(
  onAuthSuccess?: (user: FirebaseUser, token: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(driveAuth, (user: FirebaseUser | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) {
        cachedAccessToken = null;
        cachedDriveUserEmail = null;
      }
      onAuthFailure?.();
    }
  });
}

export async function connectGoogleDrive(): Promise<{
  user: FirebaseUser;
  accessToken: string;
  email: string | null;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(driveAuth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Impossible d'obtenir le jeton d'accès Google Drive.");
    }
    cachedAccessToken = credential.accessToken;
    cachedDriveUserEmail = result.user.email || null;
    notifyListeners();
    return {
      user: result.user,
      accessToken: cachedAccessToken,
      email: cachedDriveUserEmail
    };
  } finally {
    isSigningIn = false;
  }
}

export async function disconnectGoogleDrive(): Promise<void> {
  cachedAccessToken = null;
  cachedDriveUserEmail = null;
  try {
    await driveAuth.signOut();
  } catch {}
  notifyListeners();
}

export function clearDriveTokenInMemory(): void {
  cachedAccessToken = null;
  notifyListeners();
}

export function getDriveAccessToken(): string | null {
  return cachedAccessToken;
}

export function getDriveUserEmail(): string | null {
  return cachedDriveUserEmail || driveAuth.currentUser?.email || null;
}

/**
 * Extrait un identifiant de dossier Google Drive depuis une URL ou un ID brut.
 */
export function extractGoogleDriveFolderId(rawInput: string): string | null {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return null;

  // ID brut (alphanumérique, _ ou -, typiquement 15 à 64 caractères)
  if (/^[a-zA-Z0-9_-]{10,128}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    if (!host.endsWith('google.com')) return null;

    // Format: /drive/folders/<ID> ou /drive/u/0/folders/<ID>
    const folderMatch = url.pathname.match(/\/folders\/([a-zA-Z0-9_-]{10,128})/);
    if (folderMatch?.[1]) {
      return folderMatch[1];
    }

    // Format: /open?id=<ID> ou /folderview?id=<ID>
    const idParam = url.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{10,128}$/.test(idParam)) {
      return idParam;
    }
  } catch {
    return null;
  }

  return null;
}

export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';

export interface DriveMediaItem {
  id: string;
  name: string;
  mimeType: string;
  kind: 'folder' | 'image' | 'video';
  thumbnailLink?: string;
  iconLink?: string;
  sizeBytes?: number;
  modifiedTime?: string;
}

export class DriveApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export async function getDriveFolderMeta(
  folderId: string,
  accessToken: string
): Promise<{ id: string; name: string }> {
  const params = new URLSearchParams({
    fields: 'id,name,mimeType,trashed',
    supportsAllDrives: 'true'
  });

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );

  if (!res.ok) {
    if (res.status === 401) {
      clearDriveTokenInMemory();
      throw new DriveApiError('Session Google Drive expirée. Reconnectez-vous.', 401);
    }
    if (res.status === 403 || res.status === 404) {
      throw new DriveApiError(
        'Dossier Google Drive introuvable ou accès refusé pour ce compte Google.',
        res.status
      );
    }
    throw new DriveApiError(`Erreur Google Drive (${res.status})`, res.status);
  }

  const data = await res.json();
  if (data.trashed) {
    throw new DriveApiError('Ce dossier Google Drive est dans la corbeille.', 404);
  }
  if (data.mimeType && data.mimeType !== DRIVE_FOLDER_MIME) {
    throw new DriveApiError("Le lien fourni ne correspond pas à un dossier Google Drive.", 400);
  }

  return {
    id: data.id,
    name: data.name || 'Dossier Google Drive'
  };
}

export async function listDriveFolderContents(
  folderId: string,
  accessToken: string,
  searchQuery?: string
): Promise<DriveMediaItem[]> {
  const safeParent = escapeDriveQueryValue(folderId);
  const typeClause = `(mimeType = '${DRIVE_FOLDER_MIME}' or mimeType contains 'image/' or mimeType contains 'video/')`;
  const trimmedSearch = (searchQuery || '').trim();
  const nameClause = trimmedSearch
    ? ` and name contains '${escapeDriveQueryValue(trimmedSearch)}'`
    : '';

  const q = `'${safeParent}' in parents and trashed = false${nameClause} and ${typeClause}`;

  const params = new URLSearchParams({
    q,
    fields: 'files(id,name,mimeType,thumbnailLink,iconLink,size,modifiedTime),nextPageToken',
    orderBy: 'folder,name',
    pageSize: '200',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true'
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (!res.ok) {
    if (res.status === 401) {
      clearDriveTokenInMemory();
      throw new DriveApiError('Session Google Drive expirée. Reconnectez-vous.', 401);
    }
    if (res.status === 403 || res.status === 404) {
      throw new DriveApiError(
        'Accès refusé ou dossier introuvable. Vérifiez que ce compte Google a bien accès au dossier partagé.',
        res.status
      );
    }
    throw new DriveApiError(`Erreur de lecture Google Drive (${res.status})`, res.status);
  }

  const data = await res.json();
  const files: any[] = Array.isArray(data?.files) ? data.files : [];

  return files.map((f): DriveMediaItem => {
    const mime = String(f.mimeType || '');
    const kind: DriveMediaItem['kind'] =
      mime === DRIVE_FOLDER_MIME
        ? 'folder'
        : mime.startsWith('video/')
        ? 'video'
        : 'image';

    return {
      id: String(f.id),
      name: String(f.name || 'Sans nom'),
      mimeType: mime,
      kind,
      thumbnailLink: typeof f.thumbnailLink === 'string' ? f.thumbnailLink : undefined,
      iconLink: typeof f.iconLink === 'string' ? f.iconLink : undefined,
      sizeBytes: f.size ? Number(f.size) : undefined,
      modifiedTime: typeof f.modifiedTime === 'string' ? f.modifiedTime : undefined
    };
  });
}

export async function cacheDriveMediaForProjection(
  file: DriveMediaItem,
  accessToken: string
): Promise<string> {
  const res = await authFetch('/api/drive/cache-media', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Google-Access-Token': accessToken
    },
    body: JSON.stringify({
      fileId: file.id,
      mimeType: file.mimeType,
      fileName: file.name
    })
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    if (res.status === 401 && errBody?.code !== 'FIREBASE_AUTH_REQUIRED') {
      clearDriveTokenInMemory();
      throw new DriveApiError('Session Google Drive expirée. Reconnectez-vous.', 401);
    }
    throw new DriveApiError(
      errBody?.error || `Impossible de charger le média Drive (${res.status})`,
      res.status
    );
  }

  const data = await res.json();
  if (!data?.url) {
    throw new Error('URL média Drive invalide');
  }
  return data.url as string;
}

export async function fetchDriveImageBlobUrl(
  fileId: string,
  accessToken: string
): Promise<string> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );
  if (!res.ok) {
    throw new DriveApiError('Chargement vignette impossible', res.status);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export function formatDriveFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} o`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} Ko`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} Mo`;
  return `${(mb / 1024).toFixed(2)} Go`;
}
