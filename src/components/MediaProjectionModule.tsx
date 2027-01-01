import React, { useState, useRef, useMemo, useEffect, useImperativeHandle, useCallback } from 'react';
import { authFetch } from '../utils/authFetch';
import {
  Video,
  Image as ImageIcon,
  Music,
  Upload,
  Link as LinkIcon,
  Square,
  Volume2,
  VolumeX,
  Repeat,
  Globe,
  Folder,
  MonitorPlay,
  X,
  FolderOpen,
  Search,
  HardDrive,
  ChevronRight,
  RefreshCw,
  Play,
  Loader2,
  LogOut,
  AlertCircle,
  FileText
} from 'lucide-react';
import { ACCEPT_MEDIA_FILES, isExternalFileDrag } from '../utils/mediaImportUtils';
import {
  MediaType,
  MediaSourceType,
  MediaPresentationState,
  getYouTubeEmbedUrl,
  extractYouTubeVideoId,
  inferMediaTypeFromUrl
} from '../utils/presentationUtils';
import { useApp } from '../context/AppContext';
import { AppSelect } from './AppSelect';
import {
  DriveMediaItem,
  DriveApiError,
  initDriveAuth,
  connectGoogleDrive,
  disconnectGoogleDrive,
  getDriveAccessToken,
  getDriveUserEmail,
  subscribeDriveAuthState,
  getDriveFolderMeta,
  listDriveFolderContents,
  cacheDriveMediaForProjection,
  fetchDriveImageBlobUrl,
  formatDriveFileSize
} from '../services/googleDriveService';

export interface MediaProjectionHandle {
  projectCurrent: () => Promise<void>;
  addCurrentToQueue: () => Promise<void>;
}

interface MediaProjectionModuleProps {
  activeMedia: MediaPresentationState | null;
  onProjectMedia: (media: MediaPresentationState) => void;
  onAddToQueue?: (media: MediaPresentationState) => void;
  onImportFilesToQueue?: (files: File[]) => void | Promise<void>;
  isImportingMedia?: boolean;
  importProgressLabel?: string | null;
  onStopMedia: () => void;
  onCanProjectChange?: (canProject: boolean) => void;
  className?: string;
}

const MEDIA_TYPE_LABELS: Record<MediaType, string> = {
  video: 'Vidéo',
  image: 'Image',
  audio: 'Audio',
  pdf: 'PDF'
};

const SOURCE_LABELS: Record<MediaSourceType, string> = {
  youtube: 'YouTube',
  url: 'URL directe',
  local: 'Fichier local',
  drive: 'Google Drive'
};

const renderTypeIcon = (type: MediaType, className = 'w-3.5 h-3.5') => {
  if (type === 'pdf') return <FileText className={`${className} text-rose-600 dark:text-rose-400 shrink-0`} />;
  if (type === 'image') return <ImageIcon className={`${className} text-blue-600 dark:text-blue-400 shrink-0`} />;
  if (type === 'audio') return <Music className={`${className} text-emerald-600 dark:text-emerald-400 shrink-0`} />;
  return <Video className={`${className} text-purple-600 dark:text-purple-400 shrink-0`} />;
};

const DriveThumbnail: React.FC<{ item: DriveMediaItem; accessToken: string | null }> = ({
  item,
  accessToken
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [thumbFailed, setThumbFailed] = useState(false);

  useEffect(() => {
    setBlobUrl(null);
    setThumbFailed(false);
  }, [item.id]);

  useEffect(() => {
    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [blobUrl]);

  const handleThumbError = async () => {
    if (blobUrl) {
      setThumbFailed(true);
      return;
    }
    if (item.kind === 'image' && accessToken && (!item.sizeBytes || item.sizeBytes <= 8 * 1024 * 1024)) {
      try {
        const nextUrl = await fetchDriveImageBlobUrl(item.id, accessToken);
        setBlobUrl(nextUrl);
        return;
      } catch {}
    }
    setThumbFailed(true);
  };

  const imgSrc = blobUrl || item.thumbnailLink;

  if (!imgSrc || thumbFailed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#EDF1F5] dark:bg-[#13131A] text-slate-500 dark:text-gray-500 gap-1">
        {renderTypeIcon(item.kind === 'video' ? 'video' : 'image', 'w-6 h-6')}
      </div>
    );
  }

  return (
    <img
      src={imgSrc}
      alt={item.name}
      referrerPolicy="no-referrer"
      onError={handleThumbError}
      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
      loading="lazy"
    />
  );
};

export const MediaProjectionModule = React.forwardRef<MediaProjectionHandle, MediaProjectionModuleProps>(({
  activeMedia,
  onProjectMedia,
  onAddToQueue,
  onImportFilesToQueue,
  isImportingMedia = false,
  importProgressLabel = null,
  onStopMedia,
  onCanProjectChange,
  className
}, ref) => {
  // Source active pour l'aperçu et la projection (détectée automatiquement selon la saisie)
  const [selectedSource, setSelectedSource] = useState<MediaSourceType>('youtube');

  // Champs de saisie
  const [youtubeInput, setYoutubeInput] = useState<string>('');
  const [urlInput, setUrlInput] = useState<string>('');
  const [isLoop, setIsLoop] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Surcharges manuelles ponctuelles (YouTube Audio vs Vidéo, ou URL sans extension)
  const [youtubeMode, setYoutubeMode] = useState<'video' | 'audio'>('video');
  const [urlTypeOverride, setUrlTypeOverride] = useState<'auto' | MediaType>('auto');
  const [previewLoadError, setPreviewLoadError] = useState<boolean>(false);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [isPanelFileDragOver, setIsPanelFileDragOver] = useState<boolean>(false);
  const panelDragDepthRef = useRef<number>(0);

  // Fichier local chargé
  const [localFileMedia, setLocalFileMedia] = useState<{
    file: File;
    url: string;
    remoteUrl?: string;
    isUploading?: boolean;
    type: MediaType;
    name: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const localUploadPromiseRef = useRef<Promise<string> | null>(null);

  // Nettoyage de l'ObjectURL précédent
  useEffect(() => {
    const currentUrl = localFileMedia?.url;
    return () => {
      if (currentUrl && currentUrl.startsWith('blob:')) {
        URL.revokeObjectURL(currentUrl);
      }
    };
  }, [localFileMedia?.url]);

  // Réinitialisation d'erreur d'aperçu dès que la source ou l'URL change
  useEffect(() => {
    setPreviewLoadError(false);
  }, [selectedSource, urlInput, youtubeInput, localFileMedia?.url, urlTypeOverride]);

  // Auto-détection du type de média selon la source active
  const urlDetection = useMemo(() => inferMediaTypeFromUrl(urlInput), [urlInput]);
  const youtubeVideoId = useMemo(() => extractYouTubeVideoId(youtubeInput), [youtubeInput]);
  const youtubeTitleCacheRef = useRef<Record<string, string>>({});
  const youtubeTitlePromisesRef = useRef<Map<string, Promise<string>>>(new Map());

  const resolveYouTubeTitle = (videoId: string): Promise<string> => {
    const cached = youtubeTitleCacheRef.current[videoId];
    if (cached) return Promise.resolve(cached);

    const pending = youtubeTitlePromisesRef.current.get(videoId);
    if (pending) return pending;

    const promise = (async () => {
      try {
        const res = await authFetch(`/api/youtube-title?videoId=${encodeURIComponent(videoId)}`);
        if (res.ok) {
          const data = await res.json();
          if (typeof data?.title === 'string' && data.title.trim()) {
            const clean = data.title.trim();
            youtubeTitleCacheRef.current[videoId] = clean;
            return clean;
          }
        }
      } catch {}

      try {
        const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
        const oembedRes = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`);
        if (oembedRes.ok) {
          const data = await oembedRes.json();
          if (typeof data?.title === 'string' && data.title.trim()) {
            const clean = data.title.trim();
            youtubeTitleCacheRef.current[videoId] = clean;
            return clean;
          }
        }
      } catch {}

      return `Vidéo YouTube (${videoId})`;
    })().finally(() => {
      youtubeTitlePromisesRef.current.delete(videoId);
    });

    youtubeTitlePromisesRef.current.set(videoId, promise);
    return promise;
  };

  useEffect(() => {
    if (youtubeVideoId) {
      resolveYouTubeTitle(youtubeVideoId);
    }
  }, [youtubeVideoId]);

  const { currentGroup, canManageGroups, setActiveTab } = useApp();

  // Google Drive state (token kept strictly in memory via googleDriveService)
  const configuredDriveFolderId = currentGroup?.googleDriveFolderId || null;
  const configuredDriveFolderLabel = currentGroup?.googleDriveFolderName || 'Dossier partagé';
  const [driveToken, setDriveToken] = useState<string | null>(() => getDriveAccessToken());
  const [driveUserEmail, setDriveUserEmail] = useState<string | null>(() => getDriveUserEmail());
  const [isConnectingDrive, setIsConnectingDrive] = useState<boolean>(false);
  const [driveAuthError, setDriveAuthError] = useState<string | null>(null);
  const [driveFolderStack, setDriveFolderStack] = useState<Array<{ id: string; name: string }>>([]);
  const [driveItems, setDriveItems] = useState<DriveMediaItem[]>([]);
  const [isLoadingDrive, setIsLoadingDrive] = useState<boolean>(false);
  const [driveLoadError, setDriveLoadError] = useState<string | null>(null);
  const [driveSearchInput, setDriveSearchInput] = useState<string>('');
  const [debouncedDriveSearch, setDebouncedDriveSearch] = useState<string>('');
  const [driveTypeFilter, setDriveTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [driveSelectedMedia, setDriveSelectedMedia] = useState<{
    item: DriveMediaItem;
    cachedUrl: string;
  } | null>(null);
  const [loadingDriveFileId, setLoadingDriveFileId] = useState<string | null>(null);
  const driveCachedUrlMapRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    const unsubInit = initDriveAuth(
      (user, token) => {
        setDriveToken(token);
        setDriveUserEmail(user.email || null);
      },
      () => {
        setDriveToken(getDriveAccessToken());
        setDriveUserEmail(getDriveUserEmail());
      }
    );
    const unsubMem = subscribeDriveAuthState(() => {
      setDriveToken(getDriveAccessToken());
      setDriveUserEmail(getDriveUserEmail());
    });
    return () => {
      unsubInit();
      unsubMem();
    };
  }, []);

  // Reset Drive breadcrumb and preview when library changes
  useEffect(() => {
    if (configuredDriveFolderId) {
      setDriveFolderStack([{ id: configuredDriveFolderId, name: configuredDriveFolderLabel }]);
    } else {
      setDriveFolderStack([]);
      setDriveItems([]);
    }
    setDriveSelectedMedia(null);
    setSelectedSource((prev) => (prev === 'drive' ? 'youtube' : prev));
    setDriveSearchInput('');
    setDebouncedDriveSearch('');
    setDriveLoadError(null);
  }, [configuredDriveFolderId, configuredDriveFolderLabel]);

  // Debounce Drive search query
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedDriveSearch(driveSearchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [driveSearchInput]);

  const currentDriveFolder = driveFolderStack[driveFolderStack.length - 1] || null;
  const shouldResolveRootName =
    driveFolderStack.length === 1 && driveFolderStack[0]?.name === 'Dossier partagé';

  const fetchDriveContents = useCallback(
    async (folderId: string, token: string, search: string, resolveRootName = false) => {
      setIsLoadingDrive(true);
      setDriveLoadError(null);
      try {
        // Resolve real folder name if root still uses generic fallback
        if (resolveRootName) {
          try {
            const meta = await getDriveFolderMeta(folderId, token);
            setDriveFolderStack((prev) =>
              prev.length === 1 && prev[0]?.id === meta.id ? [{ id: meta.id, name: meta.name }] : prev
            );
          } catch {}
        }
        const items = await listDriveFolderContents(folderId, token, search);
        setDriveItems(items);
      } catch (err: any) {
        if (err instanceof DriveApiError && err.status === 401) {
          setDriveToken(null);
        }
        setDriveLoadError(err?.message || 'Impossible de charger le dossier Google Drive.');
      } finally {
        setIsLoadingDrive(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!currentDriveFolder?.id || !driveToken) return;
    fetchDriveContents(currentDriveFolder.id, driveToken, debouncedDriveSearch, shouldResolveRootName);
  }, [currentDriveFolder?.id, driveToken, debouncedDriveSearch, fetchDriveContents]);

  const handleConnectGoogleDrive = async () => {
    setIsConnectingDrive(true);
    setDriveAuthError(null);
    setDriveLoadError(null);
    try {
      const res = await connectGoogleDrive();
      setDriveToken(res.accessToken);
      setDriveUserEmail(res.email);
    } catch (err: any) {
      setDriveAuthError(
        err?.code === 'auth/popup-closed-by-user'
          ? 'Connexion Google annulée.'
          : err?.message || 'Impossible de se connecter à Google Drive.'
      );
    } finally {
      setIsConnectingDrive(false);
    }
  };

  const handleDisconnectGoogleDrive = async () => {
    await disconnectGoogleDrive();
    setDriveToken(null);
    setDriveUserEmail(null);
    setDriveItems([]);
    setDriveLoadError(null);
  };

  const resolveDriveMediaCachedUrl = async (item: DriveMediaItem): Promise<string | null> => {
    if (!driveToken) return null;
    const existing = driveCachedUrlMapRef.current.get(item.id);
    if (existing) return existing;

    setLoadingDriveFileId(item.id);
    setDriveLoadError(null);
    try {
      const cachedUrl = await cacheDriveMediaForProjection(item, driveToken);
      driveCachedUrlMapRef.current.set(item.id, cachedUrl);
      return cachedUrl;
    } catch (err: any) {
      if (err instanceof DriveApiError && err.status === 401) {
        setDriveToken(null);
      }
      setDriveLoadError(err?.message || `Impossible de charger « ${item.name} ».`);
      return null;
    } finally {
      setLoadingDriveFileId(null);
    }
  };

  const handleSelectDriveItemForPreview = async (item: DriveMediaItem) => {
    if (item.kind === 'folder') {
      setDriveSearchInput('');
      setDebouncedDriveSearch('');
      setDriveFolderStack((prev) => [...prev, { id: item.id, name: item.name }]);
      return;
    }

    const cachedUrl = await resolveDriveMediaCachedUrl(item);
    if (!cachedUrl) return;
    setSelectedSource('drive');
    setDriveSelectedMedia({ item, cachedUrl });
  };

  const handleProjectDriveItemNow = async (item: DriveMediaItem, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (item.kind === 'folder') return;
    const cachedUrl = await resolveDriveMediaCachedUrl(item);
    if (!cachedUrl) return;
    setSelectedSource('drive');
    setDriveSelectedMedia({ item, cachedUrl });
    const mediaType: MediaType = item.kind === 'video' ? 'video' : 'image';
    onProjectMedia({
      isActive: true,
      type: mediaType,
      source: 'drive',
      url: cachedUrl,
      title: item.name.replace(/\.[^/.]+$/, '') || item.name,
      isLoop,
      isMuted: mediaType === 'video' ? isMuted : false
    });
  };

  const displayedDriveItems = useMemo(() => {
    const q = driveSearchInput.trim().toLowerCase();
    return driveItems.filter((item) => {
      if (item.kind !== 'folder') {
        if (driveTypeFilter === 'image' && item.kind !== 'image') return false;
        if (driveTypeFilter === 'video' && item.kind !== 'video') return false;
      }
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [driveItems, driveTypeFilter, driveSearchInput]);

  const effectiveMediaType: MediaType = useMemo(() => {
    if (selectedSource === 'youtube') {
      return youtubeMode;
    }
    if (selectedSource === 'local') {
      return localFileMedia?.type || 'video';
    }
    if (selectedSource === 'drive') {
      return driveSelectedMedia?.item.kind === 'video' ? 'video' : 'image';
    }
    return urlTypeOverride === 'auto' ? urlDetection.type : urlTypeOverride;
  }, [selectedSource, youtubeMode, localFileMedia?.type, driveSelectedMedia?.item.kind, urlTypeOverride, urlDetection.type]);

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('read failed')));
      reader.onerror = () => reject(reader.error || new Error('read failed'));
      reader.readAsDataURL(file);
    });

  const uploadLocalMediaForProjection = async (file: File, detectedType: MediaType, fallbackUrl: string): Promise<string> => {
    try {
      const res = await authFetch('/api/presentation-media', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/octet-stream'
        },
        body: file
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.url) {
          return data.url;
        }
      }
    } catch {}

    // Fallback cross-fenêtre pour images si le serveur est inaccessible
    if (detectedType === 'image' && file.size <= 4 * 1024 * 1024) {
      try {
        return await readFileAsDataUrl(file);
      } catch {}
    }
    return fallbackUrl;
  };

  // Chargement d'un fichier local (clic ou glisser-déposer)
  const loadLocalFile = (file: File | undefined) => {
    if (!file) return;
    let detectedType: MediaType = 'image';
    if (file.type.startsWith('video/')) detectedType = 'video';
    else if (file.type.startsWith('audio/')) detectedType = 'audio';
    else if (file.type.startsWith('image/')) detectedType = 'image';
    else {
      detectedType = inferMediaTypeFromUrl(file.name).type;
    }

    const objectUrl = URL.createObjectURL(file);
    setSelectedSource('local');
    setLocalFileMedia({
      file,
      url: objectUrl,
      isUploading: true,
      type: detectedType,
      name: file.name
    });

    const uploadPromise = uploadLocalMediaForProjection(file, detectedType, objectUrl).then((resolvedUrl) => {
      setLocalFileMedia((prev) =>
        prev && prev.url === objectUrl
          ? { ...prev, remoteUrl: resolvedUrl, isUploading: false }
          : prev
      );
      return resolvedUrl;
    });
    localUploadPromiseRef.current = uploadPromise;
  };

  const handleLocalFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const pickedFiles: File[] = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (pickedFiles.length === 0) return;

    if (onImportFilesToQueue) {
      void onImportFilesToQueue(pickedFiles);
      return;
    }
    loadLocalFile(pickedFiles[0]);
  };

  const handlePanelDragEnter = (e: React.DragEvent) => {
    if (!onImportFilesToQueue || !isExternalFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    panelDragDepthRef.current += 1;
    setIsPanelFileDragOver(true);
  };

  const handlePanelDragOver = (e: React.DragEvent) => {
    if (!onImportFilesToQueue || !isExternalFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isPanelFileDragOver) {
      setIsPanelFileDragOver(true);
    }
  };

  const handlePanelDragLeave = (e: React.DragEvent) => {
    if (!onImportFilesToQueue || !isExternalFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    panelDragDepthRef.current = Math.max(0, panelDragDepthRef.current - 1);
    if (panelDragDepthRef.current === 0) {
      setIsPanelFileDragOver(false);
    }
  };

  const handlePanelDrop = (e: React.DragEvent) => {
    if (!onImportFilesToQueue || !isExternalFileDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    panelDragDepthRef.current = 0;
    setIsPanelFileDragOver(false);
    setIsDraggingFile(false);
    const droppedFiles: File[] = Array.from(e.dataTransfer.files || []);
    if (droppedFiles.length > 0) {
      void onImportFilesToQueue(droppedFiles);
    }
  };

  // Projection selon la source active
  const canProject = useMemo(() => {
    if (selectedSource === 'youtube') return Boolean(youtubeVideoId);
    if (selectedSource === 'url') return Boolean(urlInput.trim());
    if (selectedSource === 'drive') return Boolean(driveSelectedMedia);
    return Boolean(localFileMedia);
  }, [selectedSource, youtubeVideoId, urlInput, driveSelectedMedia, localFileMedia]);

  const buildCurrentMediaState = async (isActive: boolean): Promise<MediaPresentationState | null> => {
    if (selectedSource === 'youtube') {
      if (!youtubeVideoId) return null;
      const embedUrl = getYouTubeEmbedUrl(youtubeInput, true, isLoop, isMuted);
      if (!embedUrl) return null;
      const resolvedTitle = await resolveYouTubeTitle(youtubeVideoId);
      return {
        isActive,
        type: youtubeMode,
        source: 'youtube',
        url: embedUrl,
        title: resolvedTitle,
        thumbnail: `https://img.youtube.com/vi/${youtubeVideoId}/hqdefault.jpg`,
        isLoop,
        isMuted: youtubeMode === 'video' ? isMuted : false
      };
    }

    if (selectedSource === 'url') {
      const trimmedUrl = urlInput.trim();
      if (!trimmedUrl) return null;
      const fallbackName = trimmedUrl.split(/[?#]/)[0].split('/').pop() || 'Média en ligne';
      return {
        isActive,
        type: effectiveMediaType,
        source: 'url',
        url: trimmedUrl,
        title: fallbackName,
        isLoop,
        isMuted: effectiveMediaType === 'video' ? isMuted : false
      };
    }

    if (selectedSource === 'drive' && driveSelectedMedia) {
      const mediaType: MediaType = driveSelectedMedia.item.kind === 'video' ? 'video' : 'image';
      return {
        isActive,
        type: mediaType,
        source: 'drive',
        url: driveSelectedMedia.cachedUrl,
        title: driveSelectedMedia.item.name.replace(/\.[^/.]+$/, '') || driveSelectedMedia.item.name,
        isLoop,
        isMuted: mediaType === 'video' ? isMuted : false
      };
    }

    if (selectedSource === 'local' && localFileMedia) {
      let projectionUrl = localFileMedia.remoteUrl;
      if (!projectionUrl && localUploadPromiseRef.current) {
        projectionUrl = await localUploadPromiseRef.current;
      }
      return {
        isActive,
        type: localFileMedia.type,
        source: 'local',
        url: projectionUrl || localFileMedia.url,
        title: localFileMedia.name.replace(/\.[^/.]+$/, '') || localFileMedia.name,
        isLoop,
        isMuted: localFileMedia.type === 'video' ? isMuted : false
      };
    }

    return null;
  };

  const handleProjectCurrent = async () => {
    const mediaState = await buildCurrentMediaState(true);
    if (mediaState) onProjectMedia(mediaState);
  };

  const handleAddCurrentToQueue = async () => {
    if (!onAddToQueue) return;
    const mediaState = await buildCurrentMediaState(false);
    if (mediaState) onAddToQueue(mediaState);
  };

  useEffect(() => {
    onCanProjectChange?.(canProject);
  }, [canProject, onCanProjectChange]);

  useImperativeHandle(ref, () => ({
    projectCurrent: handleProjectCurrent,
    addCurrentToQueue: handleAddCurrentToQueue
  }));

  return (
    <div
      onDragEnter={handlePanelDragEnter}
      onDragOver={handlePanelDragOver}
      onDragLeave={handlePanelDragLeave}
      onDrop={handlePanelDrop}
      className={
        className
          ? `relative flex flex-col gap-4 text-slate-800 dark:text-gray-200 ${className}`
          : 'relative bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#222226] rounded-2xl p-4 sm:p-5 shadow-md flex flex-col gap-4 text-slate-800 dark:text-gray-200'
      }
    >
      {isPanelFileDragOver && (
        <div className="pointer-events-none absolute inset-0 z-30 rounded-2xl border-2 border-dashed border-purple-500 bg-purple-500/10 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 p-6 text-center animate-in fade-in duration-100">
          <div className="w-12 h-12 rounded-2xl bg-purple-600/20 border border-purple-500/40 flex items-center justify-center text-purple-600 dark:text-purple-300 shadow-sm">
            <Upload className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-purple-900 dark:text-purple-100">
            Déposer pour ajouter directement à la file
          </p>
          <p className="text-xs text-purple-700 dark:text-purple-300">
            PDF, images, vidéos ou audio (multi-fichiers accepté)
          </p>
        </div>
      )}

      {isImportingMedia && (
        <div className="px-3.5 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-500/40 flex items-center gap-2.5 text-xs text-purple-800 dark:text-purple-200">
          <Loader2 className="w-4 h-4 animate-spin text-purple-600 dark:text-purple-400 shrink-0" />
          <span className="truncate font-medium">
            {importProgressLabel || 'Import des médias dans la file en cours…'}
          </span>
        </div>
      )}

      {/* 1. Bandeau compact de diffusion active */}
      {activeMedia?.isActive && (
        <div className="px-3.5 py-2.5 rounded-xl bg-[#EDF1F5] dark:bg-[#191524] border border-purple-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-purple-600/20 border border-purple-400/30 flex items-center justify-center shrink-0">
              {renderTypeIcon(activeMedia.type, 'w-4 h-4')}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-purple-700 dark:text-purple-200/90">
                <span className="font-semibold text-purple-700 dark:text-purple-300">En direct</span>
                <span aria-hidden="true" className="text-gray-500">·</span>
                <span>{MEDIA_TYPE_LABELS[activeMedia.type]}</span>
                <span aria-hidden="true" className="text-gray-500">·</span>
                <span className="text-slate-600 dark:text-gray-400">{SOURCE_LABELS[activeMedia.source]}</span>
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {activeMedia.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onStopMedia}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>Arrêter la diffusion</span>
          </button>
        </div>
      )}

      {/* 2. Régie côte à côte : 3 sources visibles à gauche | Aperçu 16:9 à droite */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Colonne gauche : YouTube, URL directe et Fichier local visibles ensemble */}
        <div className="lg:col-span-7 bg-slate-50 dark:bg-[#15151C] border border-slate-300 dark:border-[#242432] rounded-xl p-4 flex flex-col justify-between gap-3.5">
          <div className="space-y-2.5">
            {/* Lien YouTube */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                <span>Lien YouTube</span>
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  value={youtubeInput}
                  onFocus={() => {
                    if (youtubeInput.trim() || (!urlInput.trim() && !localFileMedia)) {
                      setSelectedSource('youtube');
                    }
                  }}
                  onChange={(e) => {
                    const next = e.target.value;
                    setYoutubeInput(next);
                    if (next.trim()) {
                      setSelectedSource('youtube');
                    } else if (urlInput.trim()) {
                      setSelectedSource('url');
                    } else if (localFileMedia) {
                      setSelectedSource('local');
                    }
                  }}
                  className={`w-full bg-[#1A1A24] border rounded-lg pl-3 pr-8 py-2 text-xs text-white focus:outline-none transition-colors ${
                    selectedSource === 'youtube' && youtubeInput.trim()
                      ? 'border-red-500/70'
                      : 'border-slate-300 dark:border-[#2F2F40] focus:border-red-500'
                  }`}
                />
                {youtubeInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setYoutubeInput('');
                      if (urlInput.trim()) setSelectedSource('url');
                      else if (localFileMedia) setSelectedSource('local');
                    }}
                    aria-label="Effacer le lien YouTube"
                    className="absolute right-2 p-1 text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* URL directe */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                <LinkIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>URL directe (vidéo, image ou audio)</span>
              </label>
              <div className="relative flex items-center">
                <input
                  type="url"
                  value={urlInput}
                  onFocus={() => {
                    if (urlInput.trim()) setSelectedSource('url');
                  }}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (extractYouTubeVideoId(next)) {
                      setYoutubeInput(next);
                      setUrlInput('');
                      setSelectedSource('youtube');
                      return;
                    }
                    setUrlInput(next);
                    setUrlTypeOverride('auto');
                    if (next.trim()) {
                      setSelectedSource('url');
                    } else if (youtubeInput.trim()) {
                      setSelectedSource('youtube');
                    } else if (localFileMedia) {
                      setSelectedSource('local');
                    }
                  }}
                  className={`w-full bg-[#1A1A24] border rounded-lg pl-3 pr-8 py-2 text-xs text-white focus:outline-none transition-colors font-mono ${
                    selectedSource === 'url' && urlInput.trim()
                      ? 'border-blue-500/70'
                      : 'border-slate-300 dark:border-[#2F2F40] focus:border-blue-500'
                  }`}
                />
                {urlInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setUrlInput('');
                      setUrlTypeOverride('auto');
                      if (youtubeInput.trim()) setSelectedSource('youtube');
                      else if (localFileMedia) setSelectedSource('local');
                    }}
                    aria-label="Effacer l'URL"
                    className="absolute right-2 p-1 text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Fichier local */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-gray-300 flex items-center gap-1.5">
                <Folder className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Fichier local (PDF, image, vidéo ou audio)</span>
              </label>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPT_MEDIA_FILES}
                onChange={handleLocalFileChange}
                className="hidden"
              />
              <div
                onDragOver={(e) => {
                  if (onImportFilesToQueue) return;
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={(e) => {
                  if (onImportFilesToQueue) return;
                  e.preventDefault();
                  setIsDraggingFile(false);
                }}
                onDrop={(e) => {
                  if (onImportFilesToQueue) return;
                  e.preventDefault();
                  setIsDraggingFile(false);
                  loadLocalFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => {
                  if (!onImportFilesToQueue && localFileMedia && selectedSource !== 'local') {
                    setSelectedSource('local');
                    return;
                  }
                  fileInputRef.current?.click();
                }}
                className={`border border-dashed rounded-xl px-3.5 py-2.5 flex items-center gap-3 cursor-pointer transition-colors ${
                  isDraggingFile || isPanelFileDragOver
                    ? 'border-purple-400 bg-purple-50 dark:bg-purple-950/25'
                    : selectedSource === 'local' && localFileMedia
                    ? 'border-emerald-500/70 bg-[#EDF1F5] dark:bg-[#18201E]'
                    : 'border-slate-300 dark:border-[#343446] hover:border-purple-500/60 bg-[#EDF1F5] dark:bg-[#181822] hover:bg-slate-200/70 dark:hover:bg-[#1C1C28]'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-800 dark:text-gray-200 truncate">
                    {localFileMedia
                      ? localFileMedia.name
                      : onImportFilesToQueue
                      ? 'Déposer PDF, images ou vidéos (ajout direct à la file)'
                      : 'Déposer un fichier'}
                  </p>
                </div>
                {localFileMedia && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLocalFileMedia(null);
                      if (youtubeInput.trim()) setSelectedSource('youtube');
                      else if (urlInput.trim()) setSelectedSource('url');
                    }}
                    aria-label="Retirer le fichier local"
                    className="p-1 text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Ligne d'auto-détection du type + options de lecture */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-gray-400">
                {selectedSource === 'youtube' && youtubeVideoId && (
                  <div className="flex items-center gap-1 bg-[#EDF1F5] dark:bg-[#181822] border border-slate-300 dark:border-[#282838] rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => setYoutubeMode('video')}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                        youtubeMode === 'video' ? 'bg-purple-600 text-white' : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Vidéo
                    </button>
                    <button
                      type="button"
                      onClick={() => setYoutubeMode('audio')}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                        youtubeMode === 'audio' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Audio seul
                    </button>
                  </div>
                )}

                {selectedSource === 'url' && urlInput.trim() && (
                  <AppSelect
                    value={urlTypeOverride}
                    onChange={(val) => setUrlTypeOverride(val as 'auto' | MediaType)}
                    ariaLabel="Forcer le type de média pour cette URL"
                    className="shrink-0"
                    menuMinWidth={160}
                    options={[
                      { value: 'auto', label: `Auto (${MEDIA_TYPE_LABELS[urlDetection.type]})` },
                      { value: 'video', label: 'Forcer : Vidéo' },
                      { value: 'image', label: 'Forcer : Image' },
                      { value: 'audio', label: 'Forcer : Audio' }
                    ]}
                    triggerClassName="bg-[#EDF1F5] dark:bg-[#181822] border border-slate-300 dark:border-[#2A2A3A] hover:border-slate-400 dark:hover:border-[#3A3A4A] text-slate-700 dark:text-gray-300 text-[11px] rounded-lg px-2 py-1 font-medium"
                  />
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsLoop(l => !l)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                    isLoop
                      ? 'bg-purple-600/20 border-purple-500/40 text-purple-700 dark:text-purple-200'
                      : 'bg-[#EDF1F5] dark:bg-[#181820] border-slate-300 dark:border-[#2A2A38] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200'
                  }`}
                  title="Répéter en boucle sur l'écran externe"
                >
                  <Repeat className="w-3 h-3" />
                  <span>Boucle</span>
                </button>

                {effectiveMediaType === 'video' && (
                  <button
                    type="button"
                    onClick={() => setIsMuted(m => !m)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                      isMuted
                        ? 'bg-amber-600/20 border-amber-500/40 text-amber-700 dark:text-amber-200'
                        : 'bg-[#EDF1F5] dark:bg-[#181820] border-slate-300 dark:border-[#2A2A38] text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-gray-200'
                    }`}
                    title="Couper le son de la vidéo"
                  >
                    {isMuted ? <VolumeX className="w-3 h-3 text-amber-600 dark:text-amber-400" /> : <Volume2 className="w-3 h-3" />}
                    <span>{isMuted ? 'Muet' : 'Son'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

        </div>

        {/* Colonne droite : Moniteur d'aperçu 16:9 */}
        <div className="lg:col-span-5 bg-white dark:bg-[#101016] border border-slate-300 dark:border-[#242432] rounded-xl overflow-hidden flex flex-col">
          <div className="px-3.5 py-2 border-b border-slate-200 dark:border-[#1E1E28] flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-700 dark:text-gray-300">Aperçu</span>
            <span className="text-slate-600 dark:text-gray-400">
              {MEDIA_TYPE_LABELS[effectiveMediaType]} · {SOURCE_LABELS[selectedSource]}
            </span>
          </div>

          <div className="aspect-video w-full bg-black/75 flex items-center justify-center p-2 flex-1 min-h-[180px]">
            {selectedSource === 'youtube' && youtubeVideoId ? (
              <iframe
                src={getYouTubeEmbedUrl(youtubeInput, false, isLoop, isMuted) || ''}
                title="Aperçu YouTube"
                className="w-full h-full rounded-lg"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : selectedSource === 'url' && urlInput.trim() ? (
              previewLoadError ? (
                <div className="text-center px-4 space-y-1.5">
                  <MonitorPlay className="w-7 h-7 text-slate-500 dark:text-gray-600 mx-auto" />
                  <p className="text-xs text-slate-600 dark:text-gray-400">Aperçu indisponible pour ce lien</p>
                </div>
              ) : effectiveMediaType === 'video' ? (
                <video
                  src={urlInput}
                  controls
                  onError={() => setPreviewLoadError(true)}
                  className="w-full h-full object-contain rounded-lg"
                />
              ) : effectiveMediaType === 'image' ? (
                <img
                  src={urlInput}
                  alt="Aperçu du média"
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewLoadError(true)}
                  className="w-full h-full object-contain rounded-lg"
                />
              ) : (
                <div className="w-full px-3 space-y-2 text-center">
                  <Music className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
                  <p className="text-xs text-slate-700 dark:text-gray-300 truncate">Piste audio</p>
                  <audio src={urlInput} controls className="w-full" />
                </div>
              )
            ) : selectedSource === 'drive' && driveSelectedMedia ? (
              driveSelectedMedia.item.kind === 'video' ? (
                <video
                  src={driveSelectedMedia.cachedUrl}
                  controls
                  className="w-full h-full object-contain rounded-lg"
                />
              ) : (
                <img
                  src={driveSelectedMedia.cachedUrl}
                  alt={driveSelectedMedia.item.name}
                  className="w-full h-full object-contain rounded-lg"
                />
              )
            ) : selectedSource === 'local' && localFileMedia ? (
              localFileMedia.type === 'video' ? (
                <video src={localFileMedia.url} controls className="w-full h-full object-contain rounded-lg" />
              ) : localFileMedia.type === 'image' ? (
                <img
                  src={localFileMedia.url}
                  alt={localFileMedia.name}
                  className="w-full h-full object-contain rounded-lg"
                />
              ) : (
                <div className="w-full px-3 space-y-2 text-center">
                  <Music className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
                  <p className="text-xs text-slate-700 dark:text-gray-300 truncate">{localFileMedia.name}</p>
                  <audio src={localFileMedia.url} controls className="w-full" />
                </div>
              )
            ) : (
              <div className="text-center px-4 space-y-1.5">
                <MonitorPlay className="w-8 h-8 text-slate-500 dark:text-gray-600 mx-auto" />
                <p className="text-xs text-gray-500">
                  Saisissez un lien, choisissez un fichier ou parcourez Google Drive
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. Bibliothèque Google Drive */}
      <div className="pt-4 border-t border-slate-200 dark:border-[#22222C] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 px-1 text-xs font-semibold text-slate-900 dark:text-white min-w-0">
            <HardDrive className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Google Drive</span>
            {configuredDriveFolderId && (
              <span className="text-[11px] text-slate-500 dark:text-gray-400 font-normal truncate max-w-[160px]">
                · {driveFolderStack[0]?.name || configuredDriveFolderLabel}
              </span>
            )}
          </div>

          {configuredDriveFolderId && driveToken && (
            <div className="flex items-center gap-2 text-xs">
              {driveUserEmail && (
                <span className="hidden sm:inline text-[11px] text-slate-600 dark:text-gray-400 truncate max-w-[170px]">
                  {driveUserEmail}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  if (currentDriveFolder?.id && driveToken) {
                    fetchDriveContents(currentDriveFolder.id, driveToken, debouncedDriveSearch);
                  }
                }}
                disabled={isLoadingDrive}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-gray-300 bg-[#EDF1F5] dark:bg-[#181820] hover:bg-slate-200/70 dark:hover:bg-[#20202C] border border-slate-300 dark:border-[#2C2C3C] cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                title="Actualiser le dossier Google Drive"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDrive ? 'animate-spin' : ''}`} />
                <span>Actualiser</span>
              </button>
              <button
                type="button"
                onClick={handleDisconnectGoogleDrive}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-gray-400 hover:text-rose-700 dark:hover:text-rose-300 bg-[#EDF1F5] dark:bg-[#181820] hover:bg-rose-50 dark:hover:bg-rose-950/30 border border-slate-300 dark:border-[#2C2C3C] cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                title="Déconnecter le compte Google Drive"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Déconnecter</span>
              </button>
            </div>
          )}
        </div>

        {!configuredDriveFolderId ? (
            <div className="px-4 py-6 rounded-xl bg-slate-50 dark:bg-[#14141C] border border-slate-200 dark:border-[#222230] text-center space-y-2.5">
              <HardDrive className="w-7 h-7 text-slate-400 dark:text-gray-500 mx-auto" />
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-800 dark:text-gray-200">
                  Aucun dossier Google Drive configuré pour cet espace
                </p>
                <p className="text-[11px] text-slate-600 dark:text-gray-400 max-w-md mx-auto">
                  Un administrateur de l’espace peut coller le lien d’un dossier Google Drive partagé dans l’onglet Espaces.
                </p>
              </div>
              {canManageGroups && (
                <button
                  type="button"
                  onClick={() => setActiveTab('groups')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Configurer dans Espaces</span>
                </button>
              )}
            </div>
          ) : !driveToken ? (
            <div className="px-4 py-6 rounded-xl bg-slate-50 dark:bg-[#14141C] border border-slate-200 dark:border-[#222230] flex flex-col items-center text-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400">
                <HardDrive className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-md">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Connectez-vous pour parcourir « {configuredDriveFolderLabel} »
                </p>
                <p className="text-[11px] text-slate-600 dark:text-gray-400">
                  L’accès en lecture seule nécessite votre autorisation Google Drive afin d’explorer les sous-dossiers, images et vidéos partagés.
                </p>
              </div>
              <button
                type="button"
                onClick={handleConnectGoogleDrive}
                disabled={isConnectingDrive}
                className="gsi-material-button inline-flex items-center gap-2.5 px-4 py-2 rounded-lg bg-white hover:bg-slate-50 text-[#1f1f1f] border border-[#747775] text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <span className="gsi-material-button-icon w-4 h-4 shrink-0">
                  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-full h-full block">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </span>
                <span className="gsi-material-button-contents">
                  {isConnectingDrive ? 'Connexion en cours...' : 'Sign in with Google'}
                </span>
              </button>
              {driveAuthError && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                  {driveAuthError}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Barre d'outils Drive : Fil d'Ariane + Recherche + Filtre type */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <nav
                  aria-label="Chemin du dossier Google Drive"
                  className="flex items-center gap-1 flex-wrap text-xs min-w-0"
                >
                  {driveFolderStack.map((folder, idx) => {
                    const isLast = idx === driveFolderStack.length - 1;
                    return (
                      <React.Fragment key={folder.id}>
                        {idx > 0 && (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-gray-500 shrink-0" />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (isLast) return;
                            setDriveSearchInput('');
                            setDebouncedDriveSearch('');
                            setDriveFolderStack((prev) => prev.slice(0, idx + 1));
                          }}
                          disabled={isLast}
                          className={`px-2 py-1 rounded-md transition-colors truncate max-w-[160px] flex items-center gap-1 ${
                            isLast
                              ? 'font-semibold text-slate-900 dark:text-white bg-slate-100 dark:bg-[#1B1B26] cursor-default'
                              : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1B1B26] cursor-pointer'
                          }`}
                          title={folder.name}
                        >
                          {idx === 0 && <FolderOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />}
                          <span className="truncate">{folder.name}</span>
                        </button>
                      </React.Fragment>
                    );
                  })}
                </nav>

                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-[#16161E] border border-slate-300 dark:border-[#262634] text-[11px]">
                    {(['all', 'image', 'video'] as const).map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => setDriveTypeFilter(kind)}
                        className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          driveTypeFilter === kind
                            ? 'bg-white dark:bg-[#232332] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {kind === 'all' ? 'Tous' : kind === 'image' ? 'Images' : 'Vidéos'}
                      </button>
                    ))}
                  </div>

                  <div className="relative flex items-center">
                    <Search className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={driveSearchInput}
                      onChange={(e) => setDriveSearchInput(e.target.value)}
                      placeholder="Rechercher une image ou vidéo..."
                      aria-label="Rechercher dans le dossier Google Drive"
                      className="bg-[#EDF1F5] dark:bg-[#181820] border border-slate-300 dark:border-[#2A2A38] rounded-lg pl-7 pr-7 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-blue-500 w-48 sm:w-56"
                    />
                    {driveSearchInput && (
                      <button
                        type="button"
                        onClick={() => setDriveSearchInput('')}
                        aria-label="Effacer la recherche Drive"
                        className="absolute right-2 p-0.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Erreur éventuelle */}
              {driveLoadError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/25 border border-rose-300 dark:border-rose-500/40 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="truncate">{driveLoadError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!driveToken) {
                        handleConnectGoogleDrive();
                      } else if (currentDriveFolder?.id) {
                        fetchDriveContents(currentDriveFolder.id, driveToken, debouncedDriveSearch);
                      }
                    }}
                    className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Réessayer
                  </button>
                </div>
              )}

              {/* Grille des sous-dossiers, images et vidéos */}
              {isLoadingDrive && driveItems.length === 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 dark:border-[#242432] bg-slate-100/70 dark:bg-[#14141C] overflow-hidden animate-pulse"
                    >
                      <div className="aspect-video w-full bg-slate-200 dark:bg-[#1D1D28]" />
                      <div className="p-2.5 space-y-1.5">
                        <div className="h-3 w-3/4 rounded bg-slate-200 dark:bg-[#242432]" />
                        <div className="h-2.5 w-1/2 rounded bg-slate-200 dark:bg-[#1E1E2A]" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : displayedDriveItems.length === 0 ? (
                <div className="px-4 py-6 rounded-xl bg-slate-50 dark:bg-[#14141C] border border-slate-200 dark:border-[#222230] text-center space-y-2">
                  <p className="text-xs text-slate-600 dark:text-gray-400">
                    {driveSearchInput.trim()
                      ? `Aucun dossier, image ou vidéo ne correspond à « ${driveSearchInput.trim()} » dans ce dossier.`
                      : 'Ce dossier ne contient aucun sous-dossier, image ou vidéo.'}
                  </p>
                  {driveSearchInput.trim() && (
                    <button
                      type="button"
                      onClick={() => setDriveSearchInput('')}
                      className="px-3 py-1 rounded-lg bg-[#EDF1F5] dark:bg-[#1E1E26] hover:bg-slate-200 dark:hover:bg-[#282834] text-xs font-medium text-slate-700 dark:text-gray-300 cursor-pointer"
                    >
                      Effacer la recherche
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">
                  {displayedDriveItems.map((item) => {
                    if (item.kind === 'folder') {
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectDriveItemForPreview(item)}
                          className="group text-left rounded-xl border border-slate-300 dark:border-[#262634] bg-slate-50 dark:bg-[#15151D] hover:bg-slate-200/70 dark:hover:bg-[#1C1C28] hover:border-blue-500/50 p-3 flex items-center gap-2.5 transition-colors cursor-pointer min-h-[60px]"
                          title={`Ouvrir le dossier « ${item.name} »`}
                        >
                          <div className="w-9 h-9 rounded-lg bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                            <FolderOpen className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-gray-400">
                              Sous-dossier
                            </div>
                          </div>
                        </button>
                      );
                    }

                    const isSelectedPreview =
                      selectedSource === 'drive' && driveSelectedMedia?.item.id === item.id;
                    const isFileLoading = loadingDriveFileId === item.id;
                    const cachedUrl = driveCachedUrlMapRef.current.get(item.id);
                    const isLiveItem = Boolean(
                      activeMedia?.isActive &&
                        activeMedia.source === 'drive' &&
                        cachedUrl &&
                        activeMedia.url === cachedUrl
                    );
                    const sizeLabel = formatDriveFileSize(item.sizeBytes);

                    return (
                      <div
                        key={item.id}
                        className={`group rounded-xl border overflow-hidden flex flex-col transition-colors ${
                          isLiveItem
                            ? 'border-purple-500 bg-purple-500/10 dark:bg-purple-950/25'
                            : isSelectedPreview
                            ? 'border-blue-500 bg-blue-500/10 dark:bg-blue-950/20'
                            : 'border-slate-300 dark:border-[#262634] bg-slate-50 dark:bg-[#15151D] hover:border-slate-400 dark:hover:border-[#3A3A4E]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectDriveItemForPreview(item)}
                          disabled={isFileLoading}
                          className="relative aspect-video w-full bg-black/20 overflow-hidden cursor-pointer text-left focus:outline-none"
                          title={`Prévisualiser « ${item.name} »`}
                        >
                          <DriveThumbnail item={item} accessToken={driveToken} />
                          {isFileLoading && (
                            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                              <Loader2 className="w-5 h-5 text-white animate-spin" />
                            </div>
                          )}
                        </button>

                        <div className="p-2.5 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleSelectDriveItemForPreview(item)}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                            title={item.name}
                          >
                            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-gray-400 flex items-center gap-1 truncate tabular-nums">
                              <span>{item.kind === 'video' ? 'Vidéo' : 'Image'}</span>
                              {sizeLabel && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{sizeLabel}</span>
                                </>
                              )}
                              {isLiveItem && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-purple-600 dark:text-purple-300 font-semibold">
                                    En direct
                                  </span>
                                </>
                              )}
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={(e) => handleProjectDriveItemNow(item, e)}
                            disabled={isFileLoading}
                            className="p-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                            title={`Projeter « ${item.name} »`}
                            aria-label={`Projeter ${item.name}`}
                          >
                            <Play className="w-3 h-3 fill-current" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
      </div>
    </div>
  );
});
