import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  db,
  OperationType,
  logFirestoreError
} from '../firebase';
import { getFirestoreWriteErrorMessage } from '../context/appContextShared';
import { RoadmapCategory, RoadmapComment, RoadmapFeature, RoadmapItem, RoadmapStatus } from '../types';
import {
  DEFAULT_ROADMAP_FEATURES,
  sanitizeRoadmapComment,
  sanitizeRoadmapFeatureName,
  sanitizeRoadmapInput,
  toDateSafe
} from '../utils/roadmapUtils';
import { formatMemberDisplayName } from '../utils/memberNameUtils';

const generateRoadmapId = (prefix: string): string =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export const subscribeRoadmapItems = (
  onUpdate: (items: RoadmapItem[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const path = 'roadmap_items';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: RoadmapItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ''),
          description: String(data.description || ''),
          category: data.category === 'bug' ? 'bug' : 'idea',
          status:
            data.status === 'planned' || data.status === 'in_progress' || data.status === 'live'
              ? data.status
              : 'idea_bug',
          featureId: typeof data.featureId === 'string' && data.featureId ? data.featureId : null,
          featureName: typeof data.featureName === 'string' && data.featureName ? data.featureName : null,
          images: Array.isArray(data.images) ? data.images : [],
          authorId: String(data.authorId || ''),
          authorName: formatMemberDisplayName(String(data.authorName || ''), 'Utilisateur'),
          likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
          commentsCount: typeof data.commentsCount === 'number' ? data.commentsCount : 0,
          lastCommentId: data.lastCommentId || null,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt
        };
      });
      onUpdate(items);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, path);
      if (onError) {
        onError(new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de charger la Roadmap.'));
      }
    }
  );
};

export const fetchLiveRoadmapItems = async (maxItems = 60): Promise<RoadmapItem[]> => {
  const path = 'roadmap_items';
  try {
    const q = query(collection(db, path), where('status', '==', 'live'), limit(maxItems));
    const snapshot = await getDocs(q);
    const items: RoadmapItem[] = snapshot.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || ''),
        description: String(data.description || ''),
        category: data.category === 'bug' ? 'bug' : 'idea',
        status: 'live',
        featureId: typeof data.featureId === 'string' && data.featureId ? data.featureId : null,
        featureName: typeof data.featureName === 'string' && data.featureName ? data.featureName : null,
        images: Array.isArray(data.images) ? data.images : [],
        authorId: String(data.authorId || ''),
        authorName: formatMemberDisplayName(String(data.authorName || ''), 'Utilisateur'),
        likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
        commentsCount: typeof data.commentsCount === 'number' ? data.commentsCount : 0,
        lastCommentId: data.lastCommentId || null,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt
      };
    });
    return items.sort((a, b) => {
      const aMs = (toDateSafe(a.updatedAt) || toDateSafe(a.createdAt))?.getTime() || 0;
      const bMs = (toDateSafe(b.updatedAt) || toDateSafe(b.createdAt))?.getTime() || 0;
      return bMs - aMs;
    });
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, path);
    throw new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de charger les nouveautés.');
  }
};

export const fetchRecentRoadmapItems = async (maxItems = 25): Promise<RoadmapItem[]> => {
  const path = 'roadmap_items';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(maxItems));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || ''),
        description: String(data.description || ''),
        category: data.category === 'bug' ? 'bug' : 'idea',
        status:
          data.status === 'planned' || data.status === 'in_progress' || data.status === 'live'
            ? data.status
            : 'idea_bug',
        featureId: typeof data.featureId === 'string' && data.featureId ? data.featureId : null,
        featureName: typeof data.featureName === 'string' && data.featureName ? data.featureName : null,
        images: Array.isArray(data.images) ? data.images : [],
        authorId: String(data.authorId || ''),
        authorName: formatMemberDisplayName(String(data.authorName || ''), 'Utilisateur'),
        likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
        commentsCount: typeof data.commentsCount === 'number' ? data.commentsCount : 0,
        lastCommentId: data.lastCommentId || null,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt
      };
    });
  } catch {
    return [];
  }
};

export const subscribeUserRoadmapLikes = (
  userId: string,
  onUpdate: (likedItemIds: Set<string>) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const q = query(collectionGroup(db, 'likes'), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const liked = new Set<string>();
      snapshot.docs.forEach((d) => {
        const parentItemId = d.ref.parent.parent?.id;
        if (parentItemId && d.ref.parent.parent?.parent?.id === 'roadmap_items') {
          liked.add(parentItemId);
        }
      });
      onUpdate(liked);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'roadmap_items/*/likes');
      if (onError) {
        onError(new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de charger vos votes.'));
      }
    }
  );
};

export const subscribeRoadmapComments = (
  itemId: string,
  onUpdate: (comments: RoadmapComment[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const path = `roadmap_items/${itemId}/comments`;
  const q = query(collection(db, 'roadmap_items', itemId, 'comments'), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: RoadmapComment[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          itemId: String(data.itemId || itemId),
          text: String(data.text || ''),
          authorId: String(data.authorId || ''),
          authorName: formatMemberDisplayName(String(data.authorName || ''), 'Utilisateur'),
          createdAt: data.createdAt
        };
      });
      onUpdate(list);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, path);
      if (onError) {
        onError(new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de charger les commentaires.'));
      }
    }
  );
};

export const createRoadmapItem = async (params: {
  title: string;
  description: string;
  category: RoadmapCategory;
  featureId?: string | null;
  featureName?: string | null;
  images: string[];
  author: { uid: string; displayName: string };
}): Promise<string> => {
  const clean = sanitizeRoadmapInput(params);
  const id = generateRoadmapId('rm');
  const path = `roadmap_items/${id}`;
  try {
    await setDoc(doc(db, 'roadmap_items', id), {
      id,
      title: clean.title,
      description: clean.description,
      category: clean.category,
      status: 'idea_bug',
      featureId: clean.featureId,
      featureName: clean.featureName,
      images: clean.images,
      authorId: params.author.uid,
      authorName: formatMemberDisplayName(params.author.displayName, 'Utilisateur'),
      likesCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    return id;
  } catch (error) {
    logFirestoreError(error, OperationType.CREATE, path);
    throw new Error(getFirestoreWriteErrorMessage(error) || "Impossible d'ajouter cette publication.");
  }
};

export const updateRoadmapItemContent = async (
  itemId: string,
  params: {
    title: string;
    description: string;
    category: RoadmapCategory;
    featureId?: string | null;
    featureName?: string | null;
    images: string[];
  }
): Promise<void> => {
  const clean = sanitizeRoadmapInput(params);
  const path = `roadmap_items/${itemId}`;
  try {
    await updateDoc(doc(db, 'roadmap_items', itemId), {
      title: clean.title,
      description: clean.description,
      category: clean.category,
      featureId: clean.featureId,
      featureName: clean.featureName,
      images: clean.images,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, path);
    throw new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de mettre à jour cette publication.');
  }
};

export const updateRoadmapItemStatus = async (
  itemId: string,
  status: RoadmapStatus
): Promise<void> => {
  const path = `roadmap_items/${itemId}`;
  try {
    await updateDoc(doc(db, 'roadmap_items', itemId), {
      status,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, path);
    throw new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de mettre à jour le statut.');
  }
};

export const deleteRoadmapItem = async (itemId: string): Promise<void> => {
  const path = `roadmap_items/${itemId}`;
  try {
    await deleteDoc(doc(db, 'roadmap_items', itemId));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, path);
    throw new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de supprimer cette publication.');
  }
};

export const toggleRoadmapLike = async (
  item: Pick<RoadmapItem, 'id' | 'likesCount'>,
  userId: string,
  currentlyLiked: boolean
): Promise<void> => {
  const path = `roadmap_items/${item.id}/likes/${userId}`;
  try {
    const batch = writeBatch(db);
    const itemRef = doc(db, 'roadmap_items', item.id);
    const likeRef = doc(db, 'roadmap_items', item.id, 'likes', userId);
    const nextCount = currentlyLiked ? Math.max(0, item.likesCount - 1) : item.likesCount + 1;

    if (currentlyLiked) {
      batch.delete(likeRef);
    } else {
      batch.set(likeRef, {
        userId,
        createdAt: serverTimestamp()
      });
    }

    batch.update(itemRef, {
      likesCount: nextCount,
      updatedAt: serverTimestamp()
    });

    await batch.commit();
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, path);
    throw new Error(getFirestoreWriteErrorMessage(error) || "Impossible d'enregistrer votre vote.");
  }
};

export const addRoadmapComment = async (
  item: Pick<RoadmapItem, 'id' | 'commentsCount'>,
  text: string,
  author: { uid: string; displayName: string }
): Promise<string> => {
  const cleanText = sanitizeRoadmapComment(text);
  const commentId = generateRoadmapId('cmt');
  const path = `roadmap_items/${item.id}/comments/${commentId}`;
  try {
    const batch = writeBatch(db);
    const itemRef = doc(db, 'roadmap_items', item.id);
    const commentRef = doc(db, 'roadmap_items', item.id, 'comments', commentId);

    batch.set(commentRef, {
      id: commentId,
      itemId: item.id,
      text: cleanText,
      authorId: author.uid,
      authorName: formatMemberDisplayName(author.displayName, 'Utilisateur'),
      createdAt: serverTimestamp()
    });

    batch.update(itemRef, {
      commentsCount: item.commentsCount + 1,
      lastCommentId: commentId,
      updatedAt: serverTimestamp()
    });

    await batch.commit();
    return commentId;
  } catch (error) {
    logFirestoreError(error, OperationType.CREATE, path);
    throw new Error(getFirestoreWriteErrorMessage(error) || "Impossible d'ajouter ce commentaire.");
  }
};

export const deleteRoadmapComment = async (
  item: Pick<RoadmapItem, 'id' | 'commentsCount'>,
  commentId: string
): Promise<void> => {
  const path = `roadmap_items/${item.id}/comments/${commentId}`;
  try {
    const batch = writeBatch(db);
    const itemRef = doc(db, 'roadmap_items', item.id);
    const commentRef = doc(db, 'roadmap_items', item.id, 'comments', commentId);

    batch.delete(commentRef);
    batch.update(itemRef, {
      commentsCount: Math.max(0, item.commentsCount - 1),
      lastCommentId: commentId,
      updatedAt: serverTimestamp()
    });

    await batch.commit();
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, path);
    throw new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de supprimer ce commentaire.');
  }
};

export const subscribeRoadmapFeatures = (
  onUpdate: (features: RoadmapFeature[]) => void,
  onError?: (err: Error) => void
): (() => void) => {
  const path = 'roadmap_features';
  const q = query(collection(db, path), orderBy('order', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const features: RoadmapFeature[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          order: typeof data.order === 'number' ? data.order : 0,
          authorId: String(data.authorId || ''),
          createdAt: data.createdAt,
          updatedAt: data.updatedAt
        };
      });
      onUpdate(features);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, path);
      if (onError) {
        onError(new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de charger les fonctionnalités.'));
      }
    }
  );
};

export const seedDefaultRoadmapFeatures = async (authorId: string): Promise<void> => {
  const path = 'roadmap_features';
  try {
    const batch = writeBatch(db);
    DEFAULT_ROADMAP_FEATURES.forEach((feat) => {
      batch.set(doc(db, path, feat.id), {
        id: feat.id,
        name: feat.name,
        order: feat.order,
        authorId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    });
    await batch.commit();
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, path);
    throw new Error(getFirestoreWriteErrorMessage(error) || "Impossible d'initialiser les fonctionnalités.");
  }
};

export const createRoadmapFeature = async (params: {
  name: string;
  order: number;
  authorId: string;
}): Promise<string> => {
  const cleanName = sanitizeRoadmapFeatureName(params.name);
  const id = generateRoadmapId('feat');
  const path = `roadmap_features/${id}`;
  try {
    await setDoc(doc(db, 'roadmap_features', id), {
      id,
      name: cleanName,
      order: Math.max(0, Math.min(10000, Math.round(params.order))),
      authorId: params.authorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    return id;
  } catch (error) {
    logFirestoreError(error, OperationType.CREATE, path);
    throw new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de créer cette fonctionnalité.');
  }
};

export const updateRoadmapFeature = async (
  featureId: string,
  params: { name: string; order?: number }
): Promise<void> => {
  const cleanName = sanitizeRoadmapFeatureName(params.name);
  const path = `roadmap_features/${featureId}`;
  const patch: Record<string, unknown> = {
    name: cleanName,
    updatedAt: serverTimestamp()
  };
  if (typeof params.order === 'number') {
    patch.order = Math.max(0, Math.min(10000, Math.round(params.order)));
  }
  try {
    await updateDoc(doc(db, 'roadmap_features', featureId), patch);
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, path);
    throw new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de mettre à jour cette fonctionnalité.');
  }
};

export const deleteRoadmapFeature = async (featureId: string): Promise<void> => {
  const path = `roadmap_features/${featureId}`;
  try {
    await deleteDoc(doc(db, 'roadmap_features', featureId));
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, path);
    throw new Error(getFirestoreWriteErrorMessage(error) || 'Impossible de supprimer cette fonctionnalité.');
  }
};
