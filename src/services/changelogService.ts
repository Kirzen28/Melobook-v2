import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  db,
  OperationType,
  logFirestoreError
} from '../firebase';
import { getFirestoreWriteErrorMessage } from '../context/appContextShared';
import { ChangelogEntry } from '../types';
import { buildChangelogEntryId, sanitizeChangelogInput } from '../utils/changelogUtils';

const COLLECTION_PATH = 'changelog_entries';

export const subscribeChangelogEntries = (
  onUpdate: (entries: ChangelogEntry[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const q = query(collection(db, COLLECTION_PATH), orderBy('releaseDate', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: ChangelogEntry[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          version: String(data.version || ''),
          releaseDate: String(data.releaseDate || ''),
          title: String(data.title || ''),
          summary: typeof data.summary === 'string' && data.summary.trim() ? data.summary : undefined,
          features: Array.isArray(data.features) ? data.features.map(String) : [],
          improvements: Array.isArray(data.improvements) ? data.improvements.map(String) : [],
          fixes: Array.isArray(data.fixes) ? data.fixes.map(String) : [],
          authorId: typeof data.authorId === 'string' ? data.authorId : undefined,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
          isSeed: false
        };
      });
      onUpdate(list);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, COLLECTION_PATH);
      if (onError) {
        onError(new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de charger le changelog.'));
      }
    }
  );
};

export interface ChangelogFormInput {
  version: string;
  releaseDate: string;
  title: string;
  summary?: string;
  features: string[] | string;
  improvements: string[] | string;
  fixes: string[] | string;
}

export const saveChangelogEntry = async (
  input: ChangelogFormInput,
  authorId: string,
  existingEntry?: ChangelogEntry | null
): Promise<string> => {
  const clean = sanitizeChangelogInput(input);

  if (existingEntry && !existingEntry.isSeed) {
    const ref = doc(db, COLLECTION_PATH, existingEntry.id);
    try {
      await updateDoc(ref, {
        version: clean.version,
        releaseDate: clean.releaseDate,
        title: clean.title,
        summary: clean.summary ?? null,
        features: clean.features,
        improvements: clean.improvements,
        fixes: clean.fixes,
        updatedAt: serverTimestamp()
      });
      return existingEntry.id;
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, `${COLLECTION_PATH}/${existingEntry.id}`);
      throw new Error(getFirestoreWriteErrorMessage(error) || "Impossible de mettre à jour cette version.");
    }
  }

  const id = existingEntry?.isSeed ? existingEntry.id : buildChangelogEntryId(clean.version);
  const ref = doc(db, COLLECTION_PATH, id);
  try {
    await setDoc(ref, {
      id,
      version: clean.version,
      releaseDate: clean.releaseDate,
      title: clean.title,
      ...(clean.summary ? { summary: clean.summary } : {}),
      features: clean.features,
      improvements: clean.improvements,
      fixes: clean.fixes,
      authorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    return id;
  } catch (error) {
    logFirestoreError(error, OperationType.CREATE, `${COLLECTION_PATH}/${id}`);
    throw new Error(getFirestoreWriteErrorMessage(error) || "Impossible de publier cette version.");
  }
};

export const deleteChangelogEntry = async (id: string): Promise<void> => {
  const path = `${COLLECTION_PATH}/${id}`;
  try {
    await deleteDoc(doc(db, COLLECTION_PATH, id));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, path);
    throw new Error(getFirestoreWriteErrorMessage(error) || "Impossible de supprimer cette version.");
  }
};
